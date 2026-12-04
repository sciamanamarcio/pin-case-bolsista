import "dotenv/config";
import type { Pool } from "pg";
import { createPool } from "../db/client";
import type { VisaoGeralParams } from "../src/lib/validation";

export const TEST_URL = process.env.TEST_DATABASE_URL ?? "postgresql://pin:pin@localhost:5432/pin_test";

/** Pool do banco de TESTE. Recusa qualquer banco cujo nome não termine em _test (segurança). */
export function testPool(): Pool {
  if (!/_test$/.test(new URL(TEST_URL).pathname.slice(1))) {
    throw new Error("TEST_DATABASE_URL deve apontar para um banco terminado em _test (os testes apagam dados!).");
  }
  return createPool(TEST_URL);
}

export async function limparTudo(pool: Pool) {
  // Todas as tabelas numa só instrução: o Postgres aceita porque as FKs ficam todas dentro do grupo.
  await pool.query("TRUNCATE comercio_exterior, cadeia, empresa, setor");
}

/** Monta parâmetros válidos e deixa sobrescrever só o que o teste quer mudar. */
export function params(o: Partial<VisaoGeralParams> = {}): VisaoGeralParams {
  return { uf: null, anoInicio: 2023, anoFim: 2024, fluxo: "exportacao", setorId: null, ...o };
}

/**
 * MINI-BASE de teste: pequena o bastante para calcular o resultado esperado de cabeça.
 *
 *  Empresas:  A (PR, S01)   B (PR, S02)   C (SC, S01)   D (SC, S03, nunca exportou/importou)
 *  Cadeia:    S01→S02 0.50 | S03→S01 0.80 | S01→S03 0.30 | S01→S04 0.20     (S01↔S03 nos dois sentidos!)
 *  Cobertura: 2021 a 2024
 */
export async function carregarFixture(pool: Pool) {
  await limparTudo(pool);
  await pool.query(`
    INSERT INTO setor (id, nome, grupo) VALUES
      ('S01','Alfa','G1'), ('S02','Beta','G1'), ('S03','Gama','G2'), ('S04','Delta','G2');

    INSERT INTO empresa (cnpj, razao_social, uf, setor_id, porte) VALUES
      ('11111111000111','Empresa A','PR','S01','Médio'),
      ('22222222000122','Empresa B','PR','S02','Pequeno'),
      ('33333333000133','Empresa C','SC','S01','Grande'),
      ('44444444000144','Empresa D','SC','S03','Médio');

    INSERT INTO comercio_exterior (ano, mes, cnpj, uf, setor_id, pais_parceiro, fluxo, valor_usd_fob, peso_kg) VALUES
      (2021,  1, '11111111000111','PR','S01','Peru','exportacao',  100, 1),
      (2022,  1, '11111111000111','PR','S01','Peru','exportacao',  200, 1),
      (2023,  1, '11111111000111','PR','S01','Peru','exportacao',  300, 1),
      (2023,  3, '11111111000111','PR','S01','Peru','exportacao',   50, 1),
      (2024,  2, '11111111000111','PR','S01','Peru','exportacao',  400, 1),
      (2022,  6, '22222222000122','PR','S02','Peru','exportacao',  100, 1),
      (2023,  1, '22222222000122','PR','S02','Peru','exportacao',  100, 1),
      (2024,  2, '22222222000122','PR','S02','Peru','exportacao',  600, 1),
      (2023,  5, '22222222000122','PR','S02','Peru','importacao',   70, 1),
      (2023,  1, '33333333000133','SC','S01','Peru','exportacao', 1000, 1),
      (2024, 12, '33333333000133','SC','S01','Peru','exportacao',  500, 1);

    INSERT INTO cadeia (origem_setor_id, destino_setor_id, intensidade) VALUES
      ('S01','S02',0.50), ('S03','S01',0.80), ('S01','S03',0.30), ('S01','S04',0.20);
  `);
}
