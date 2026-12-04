import type { Pool } from "pg";
import { formatarCnpj } from "../cnpj";
import { NotFoundError } from "../errors";

export type CadeiaNo = { setorId: string; nome: string; nivel: number; quantidadeEmpresas: number };
export type CadeiaAresta = { origem: string; destino: string; intensidade: number };
export type Cadeia = {
  empresa: { cnpj: string; razaoSocial: string; setorId: string };
  nos: CadeiaNo[];
  arestas: CadeiaAresta[];
};

/**
 * Cadeia de 1 nível: quem FORNECE para o setor da empresa (nivel -1, montante)
 * e para quem o setor da empresa FORNECE (nivel +1, jusante).
 *
 * Atenção: um mesmo setor pode aparecer nos dois lados (ex.: S03 fornece para
 * S07 e S07 fornece para S03). Ele vira DOIS nós, um com nivel -1 e outro
 * com nivel +1. Para saber de qual nó uma aresta fala:
 *   - aresta cujo `destino` é o setor da empresa -> o `origem` é o nó de nivel -1
 *   - aresta cuja  `origem`  é o setor da empresa -> o `destino` é o nó de nivel +1
 */
export async function getCadeia(pool: Pool, cnpj: string): Promise<Cadeia> {
  const empresaRes = await pool.query(
    `SELECT e.cnpj, e.razao_social, e.setor_id, s.nome AS setor_nome,
            (SELECT count(*) FROM empresa x WHERE x.setor_id = e.setor_id)::int AS qtd
     FROM empresa e
     JOIN setor s ON s.id = e.setor_id
     WHERE e.cnpj = $1`,
    [cnpj],
  );
  if (empresaRes.rowCount === 0) throw new NotFoundError(`Empresa com CNPJ ${formatarCnpj(cnpj)} não encontrada.`);
  const emp = empresaRes.rows[0];

  // Duas buscas coladas por UNION ALL: uma para cada lado da cadeia.
  // O count(*) em subconsulta dá 0 (e não "sumiço") para setores sem empresas.
  const relRes = await pool.query(
    `SELECT -1 AS nivel, c.origem_setor_id AS setor_id, s.nome, c.intensidade,
            (SELECT count(*) FROM empresa x WHERE x.setor_id = s.id)::int AS qtd
     FROM cadeia c JOIN setor s ON s.id = c.origem_setor_id
     WHERE c.destino_setor_id = $1
     UNION ALL
     SELECT 1 AS nivel, c.destino_setor_id AS setor_id, s.nome, c.intensidade,
            (SELECT count(*) FROM empresa x WHERE x.setor_id = s.id)::int AS qtd
     FROM cadeia c JOIN setor s ON s.id = c.destino_setor_id
     WHERE c.origem_setor_id = $1
     ORDER BY nivel, intensidade DESC, setor_id`,
    [emp.setor_id],
  );

  const nos: CadeiaNo[] = [
    { setorId: emp.setor_id, nome: emp.setor_nome, nivel: 0, quantidadeEmpresas: emp.qtd },
    ...relRes.rows.map((r) => ({ setorId: r.setor_id, nome: r.nome, nivel: r.nivel, quantidadeEmpresas: r.qtd })),
  ];
  const arestas: CadeiaAresta[] = relRes.rows.map((r) =>
    r.nivel === -1
      ? { origem: r.setor_id, destino: emp.setor_id, intensidade: Number(r.intensidade) }
      : { origem: emp.setor_id, destino: r.setor_id, intensidade: Number(r.intensidade) },
  );

  return {
    empresa: { cnpj: formatarCnpj(emp.cnpj), razaoSocial: emp.razao_social, setorId: emp.setor_id },
    nos,
    arestas,
  };
}
