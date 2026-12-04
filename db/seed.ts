import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { createPool } from "./client";

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");

type Setor = { id: string; nome: string; grupo: string };
type Empresa = { cnpj: string; razaoSocial: string; uf: string; setorId: string; porte: string };
type Operacao = {
  ano: number; mes: number; cnpj: string; uf: string; setorId: string;
  paisParceiro: string; fluxo: string; valorUsdFob: number; pesoKg: number;
};
type Relacao = { origemSetorId: string; destinoSetorId: string; intensidade: number };

const read = <T>(file: string): T => JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), "utf8"));

// "99.000.010/0001-95" -> "99000010000195"
const soDigitos = (cnpj: string) => cnpj.replace(/\D/g, "");

// Divide uma lista grande em pedaços (lotes) menores.
function* lotes<T>(items: T[], tamanho: number) {
  for (let i = 0; i < items.length; i += tamanho) yield items.slice(i, i + tamanho);
}

/**
 * Carrega os 4 JSONs no banco. É IDEMPOTENTE: pode rodar quantas vezes quiser.
 *
 * Técnica: "upsert" = INSERT ... ON CONFLICT DO UPDATE.
 *   - Linha nova      -> insere.
 *   - Linha que já existe (mesma chave primária) -> atualiza em vez de duplicar.
 *
 * Técnica de velocidade: em vez de 34 mil INSERTs, mandamos colunas inteiras
 * como arrays e o Postgres "desenrola" com unnest(). Dezenas de viagens ao
 * banco em vez de dezenas de milhares.
 */
export async function seed(pool: Pool) {
  const setores = read<Setor[]>("setores.json");
  const empresas = read<Empresa[]>("empresas.json");
  const operacoes = read<Operacao[]>("comercio_exterior.json");
  const cadeia = read<Relacao[]>("cadeia.json");

  const client = await pool.connect();
  try {
    await client.query("BEGIN"); // tudo ou nada

    // Ordem importa: quem é "apontado" por FK precisa existir antes.
    // setor -> empresa -> comercio_exterior / cadeia
    await client.query(
      `INSERT INTO setor (id, nome, grupo)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[])
       ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, grupo = EXCLUDED.grupo`,
      [setores.map((s) => s.id), setores.map((s) => s.nome), setores.map((s) => s.grupo)],
    );

    await client.query(
      `INSERT INTO empresa (cnpj, razao_social, uf, setor_id, porte)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])
       ON CONFLICT (cnpj) DO UPDATE SET
         razao_social = EXCLUDED.razao_social, uf = EXCLUDED.uf,
         setor_id = EXCLUDED.setor_id, porte = EXCLUDED.porte`,
      [
        empresas.map((e) => soDigitos(e.cnpj)), empresas.map((e) => e.razaoSocial),
        empresas.map((e) => e.uf), empresas.map((e) => e.setorId), empresas.map((e) => e.porte),
      ],
    );

    for (const lote of lotes(operacoes, 5000)) {
      await client.query(
        `INSERT INTO comercio_exterior
           (ano, mes, cnpj, uf, setor_id, pais_parceiro, fluxo, valor_usd_fob, peso_kg)
         SELECT * FROM unnest(
           $1::smallint[], $2::smallint[], $3::text[], $4::text[], $5::text[],
           $6::text[], $7::text[], $8::numeric[], $9::integer[])
         ON CONFLICT (ano, mes, cnpj, pais_parceiro, fluxo) DO UPDATE SET
           uf = EXCLUDED.uf, setor_id = EXCLUDED.setor_id,
           valor_usd_fob = EXCLUDED.valor_usd_fob, peso_kg = EXCLUDED.peso_kg`,
        [
          lote.map((o) => o.ano), lote.map((o) => o.mes), lote.map((o) => soDigitos(o.cnpj)),
          lote.map((o) => o.uf), lote.map((o) => o.setorId), lote.map((o) => o.paisParceiro),
          lote.map((o) => o.fluxo),
          // Enviado como texto ("59185.43") e convertido para numeric no banco,
          // para o valor nunca passar por imprecisão de ponto flutuante.
          lote.map((o) => String(o.valorUsdFob)),
          lote.map((o) => o.pesoKg),
        ],
      );
    }

    await client.query(
      `INSERT INTO cadeia (origem_setor_id, destino_setor_id, intensidade)
       SELECT * FROM unnest($1::text[], $2::text[], $3::numeric[])
       ON CONFLICT (origem_setor_id, destino_setor_id) DO UPDATE SET intensidade = EXCLUDED.intensidade`,
      [cadeia.map((r) => r.origemSetorId), cadeia.map((r) => r.destinoSetorId), cadeia.map((r) => String(r.intensidade))],
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function contagens(pool: Pool) {
  const { rows } = await pool.query(`
    SELECT (SELECT count(*) FROM setor)::int             AS setor,
           (SELECT count(*) FROM empresa)::int           AS empresa,
           (SELECT count(*) FROM comercio_exterior)::int AS comercio_exterior,
           (SELECT count(*) FROM cadeia)::int            AS cadeia`);
  return rows[0] as Record<string, number>;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const pool = createPool();
  seed(pool)
    .then(() => contagens(pool))
    .then((c) => console.log("Carga concluída. Linhas no banco:", c))
    .catch((e) => { console.error("Erro na carga:", e.message); process.exitCode = 1; })
    .finally(() => pool.end());
}
