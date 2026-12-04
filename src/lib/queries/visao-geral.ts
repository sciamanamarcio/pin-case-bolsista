import type { Pool } from "pg";
import { ValidationError } from "../errors";
import type { VisaoGeralParams } from "../validation";

export type VisaoGeral = {
  kpis: {
    valorTotalUsd: number;
    variacaoPeriodoAnteriorPct: number | null;
    quantidadeEmpresas: number;
  };
  serieMensal: { periodo: string; valorUsd: number }[];
  topSetores: { setorId: string; nome: string; valorUsd: number; participacaoPct: number }[];
};

// O driver `pg` devolve NUMERIC como texto ("1234.50") para não perder precisão.
// Convertemos para número só na borda, depois de o banco já ter somado tudo.
const num = (v: string | number | null): number => (v === null ? 0 : Number(v));

/** Primeiro e último ano que existem na base (hoje: 2021 e 2025). Lido do banco, não fixo no código. */
export async function getCobertura(pool: Pool): Promise<{ anoMin: number; anoMax: number }> {
  const { rows } = await pool.query(
    "SELECT min(ano)::int AS ano_min, max(ano)::int AS ano_max FROM comercio_exterior",
  );
  if (rows[0].ano_min === null) throw new Error("A tabela comercio_exterior está vazia. Rode npm run db:setup.");
  return { anoMin: rows[0].ano_min, anoMax: rows[0].ano_max };
}

/** Validações que dependem do banco (UF/setor existem? anos dentro da cobertura?). */
async function validarContraBanco(pool: Pool, p: VisaoGeralParams, cob: { anoMin: number; anoMax: number }) {
  if (p.anoInicio < cob.anoMin || p.anoFim > cob.anoMax) {
    throw new ValidationError(
      `Período fora da cobertura da base (${cob.anoMin} a ${cob.anoMax}): recebido ${p.anoInicio} a ${p.anoFim}.`,
    );
  }
  if (p.uf !== null) {
    const { rowCount } = await pool.query("SELECT 1 FROM empresa WHERE uf = $1 LIMIT 1", [p.uf]);
    if (!rowCount) throw new ValidationError(`UF '${p.uf}' não existe na base.`);
  }
  if (p.setorId !== null) {
    const { rowCount } = await pool.query("SELECT 1 FROM setor WHERE id = $1", [p.setorId]);
    if (!rowCount) throw new ValidationError(`Setor '${p.setorId}' não existe na base.`);
  }
}

export async function getVisaoGeral(pool: Pool, p: VisaoGeralParams): Promise<VisaoGeral> {
  const cob = await getCobertura(pool);
  await validarContraBanco(pool, p, cob);

  // Período anterior = mesma duração, imediatamente antes.
  // Ex.: 2024–2025 (2 anos) -> anterior é 2022–2023.
  const duracao = p.anoFim - p.anoInicio + 1;
  const anteriorInicio = p.anoInicio - duracao;
  const anteriorFim = p.anoInicio - 1;
  // Se o período anterior começa antes do primeiro ano da base, ele está
  // (total ou parcialmente) fora da cobertura -> não dá para comparar.
  const anteriorCoberto = anteriorInicio >= cob.anoMin;

  // As 3 consultas são independentes, então rodam ao mesmo tempo.
  const [kpiRes, serieRes, topRes] = await Promise.all([
    // ---------- 1) KPIs ----------
    // Uma única passada na tabela. FILTER (WHERE ...) faz cada agregação
    // olhar só as linhas do seu período: atual e anterior, na mesma consulta.
    pool.query(
      `SELECT
         COALESCE(SUM(valor_usd_fob) FILTER (WHERE ano BETWEEN $3::int AND $4::int), 0) AS atual,
         COALESCE(SUM(valor_usd_fob) FILTER (WHERE ano BETWEEN $5::int AND $6::int), 0) AS anterior,
         (COUNT(DISTINCT cnpj) FILTER (WHERE ano BETWEEN $3::int AND $4::int))::int     AS empresas
       FROM comercio_exterior
       WHERE fluxo = $1
         AND ($2::text IS NULL OR uf = $2)
         AND ano BETWEEN $5::int AND $4::int`,
      [p.fluxo, p.uf, p.anoInicio, p.anoFim, anteriorInicio, anteriorFim],
    ),

    // ---------- 2) Série mensal (SEM buracos) ----------
    // generate_series cria TODOS os meses do intervalo (mesmo os sem operação).
    // Depois fazemos LEFT JOIN com os totais reais: mês sem dados fica com NULL,
    // e o COALESCE transforma em 0.
    // Aqui (e só aqui) entra o filtro opcional de setor: é o "filtro cruzado".
    pool.query(
      `WITH meses AS (
         SELECT EXTRACT(YEAR  FROM d)::int AS ano,
                EXTRACT(MONTH FROM d)::int AS mes
         FROM generate_series(make_date($2::int, 1, 1), make_date($3::int, 12, 1), interval '1 month') AS d
       ),
       totais AS (
         SELECT ano, mes, SUM(valor_usd_fob) AS valor
         FROM comercio_exterior
         WHERE fluxo = $1
           AND ano BETWEEN $2::int AND $3::int
           AND ($4::text IS NULL OR uf = $4)
           AND ($5::text IS NULL OR setor_id = $5)
         GROUP BY ano, mes
       )
       SELECT meses.ano || '-' || lpad(meses.mes::text, 2, '0') AS periodo,
              COALESCE(totais.valor, 0)                          AS valor
       FROM meses
       LEFT JOIN totais USING (ano, mes)
       ORDER BY meses.ano, meses.mes`,
      [p.fluxo, p.anoInicio, p.anoFim, p.uf, p.setorId],
    ),

    // ---------- 3) Top 10 setores ----------
    // SUM(...) OVER () é uma "window function": calcula o total GERAL de todos
    // os setores sem colapsar as linhas. Como ela é avaliada ANTES do LIMIT 10,
    // a participação é sobre o total de TODOS os setores, não só do top 10.
    // Este ranking NÃO usa o filtro de setor (o clique no gráfico só afeta a série).
    pool.query(
      `SELECT s.id   AS setor_id,
              s.nome AS nome,
              t.valor AS valor,
              CASE WHEN SUM(t.valor) OVER () > 0
                   THEN t.valor / SUM(t.valor) OVER () * 100
                   ELSE 0 END AS participacao
       FROM (
         SELECT setor_id, SUM(valor_usd_fob) AS valor
         FROM comercio_exterior
         WHERE fluxo = $1
           AND ano BETWEEN $2::int AND $3::int
           AND ($4::text IS NULL OR uf = $4)
         GROUP BY setor_id
       ) AS t
       JOIN setor s ON s.id = t.setor_id
       ORDER BY t.valor DESC, s.id          -- s.id desempata valores iguais
       LIMIT 10`,
      [p.fluxo, p.anoInicio, p.anoFim, p.uf],
    ),
  ]);

  const atual = num(kpiRes.rows[0].atual);
  const anterior = num(kpiRes.rows[0].anterior);

  // Variação nula se: período anterior fora da cobertura OU total anterior zero.
  const variacao = anteriorCoberto && anterior > 0 ? (atual / anterior - 1) * 100 : null;

  return {
    kpis: {
      valorTotalUsd: atual,
      variacaoPeriodoAnteriorPct: variacao,
      quantidadeEmpresas: kpiRes.rows[0].empresas,
    },
    serieMensal: serieRes.rows.map((r) => ({ periodo: r.periodo, valorUsd: num(r.valor) })),
    topSetores: topRes.rows.map((r) => ({
      setorId: r.setor_id,
      nome: r.nome,
      valorUsd: num(r.valor),
      participacaoPct: num(r.participacao),
    })),
  };
}
