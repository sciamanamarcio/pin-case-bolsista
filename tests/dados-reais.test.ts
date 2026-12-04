import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { contagens, seed } from "../db/seed";
import { getVisaoGeral } from "../src/lib/queries/visao-geral";
import { getCadeia } from "../src/lib/queries/cadeia";
import { listarEmpresas } from "../src/lib/queries/empresas";
import { limparTudo, params, testPool } from "./helpers";

// Aqui usamos os 4 JSONs de verdade. Os números esperados foram calculados
// separadamente em Python (sem SQL) — se SQL e Python concordam, está certo.
let pool: Pool;
beforeAll(async () => { pool = testPool(); await limparTudo(pool); await seed(pool); });
afterAll(async () => { await pool.end(); });

describe("Carga dos JSONs", () => {
  it("carrega as quantidades do enunciado e é idempotente (2ª carga não duplica)", async () => {
    const esperado = { setor: 25, empresa: 400, comercio_exterior: 34059, cadeia: 80 };
    expect(await contagens(pool)).toEqual(esperado);
    await seed(pool);
    expect(await contagens(pool)).toEqual(esperado);
  });

  it("a soma de todo o comércio exterior bate com o total dos JSONs", async () => {
    const { rows } = await pool.query("SELECT SUM(valor_usd_fob)::text AS total FROM comercio_exterior");
    expect(rows[0].total).toBe("3563091899.05");
  });
});

describe("Visão geral com dados reais", () => {
  it("PR, exportação, 2023–2025: variação nula (anterior 2020–2022 sai da cobertura)", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR", anoInicio: 2023, anoFim: 2025 }));
    expect(r.kpis.valorTotalUsd).toBeCloseTo(466174516.86, 2);
    expect(r.kpis.quantidadeEmpresas).toBe(84);
    expect(r.kpis.variacaoPeriodoAnteriorPct).toBeNull();
    expect(r.serieMensal).toHaveLength(36);
    expect(r.serieMensal.reduce((s, m) => s + m.valorUsd, 0)).toBeCloseTo(r.kpis.valorTotalUsd, 2);
  });

  it("PR, exportação, 2024–2025 contra 2022–2023: +18,35%", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR", anoInicio: 2024, anoFim: 2025 }));
    expect(r.kpis.valorTotalUsd).toBeCloseTo(323015047.68, 2);
    expect(r.kpis.variacaoPeriodoAnteriorPct).toBeCloseTo((323015047.68 / 272940219.31 - 1) * 100, 6);
  });

  it("top 10: 10 itens, participação sobre o total de TODOS os setores (soma < 100%)", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR", anoInicio: 2023, anoFim: 2025 }));
    expect(r.topSetores).toHaveLength(10);
    expect(r.topSetores[0]).toMatchObject({ setorId: "S14", nome: "Bebidas" });
    expect(r.topSetores[0].valorUsd).toBeCloseTo(50415416.79, 2);
    expect(r.topSetores[0].participacaoPct).toBeCloseTo(10.81, 2);
    expect(r.topSetores[1]).toMatchObject({ setorId: "S03", nome: "Siderurgia" });
    const soma = r.topSetores.reduce((s, x) => s + x.participacaoPct, 0);
    expect(soma).toBeCloseTo(67.27, 2);
    // ordenado do maior para o menor
    const valores = r.topSetores.map((s) => s.valorUsd);
    expect(valores).toEqual([...valores].sort((a, b) => b - a));
  });

  it("todas as UFs, todo o período: série com 60 meses e total consistente", async () => {
    const r = await getVisaoGeral(pool, params({ anoInicio: 2021, anoFim: 2025 }));
    expect(r.serieMensal).toHaveLength(60);
    expect(r.kpis.variacaoPeriodoAnteriorPct).toBeNull();
    expect(r.serieMensal.reduce((s, m) => s + m.valorUsd, 0)).toBeCloseTo(r.kpis.valorTotalUsd, 2);
  });
});

describe("Cadeia e empresas com dados reais", () => {
  it("empresa do exemplo do enunciado (S07): 7 fornecedores, 6 compradores, S03 nos dois lados", async () => {
    const r = await getCadeia(pool, "99000010000195");
    expect(r.empresa).toEqual({ cnpj: "99.000.010/0001-95", razaoSocial: "Empresa Fictícia 010 Ltda.", setorId: "S07" });
    expect(r.nos.filter((n) => n.nivel === -1)).toHaveLength(7);
    expect(r.nos.filter((n) => n.nivel === 1)).toHaveLength(6);
    expect(r.arestas).toHaveLength(13);
    expect(r.arestas).toContainEqual({ origem: "S03", destino: "S07", intensidade: 0.62 });
    expect(r.arestas).toContainEqual({ origem: "S07", destino: "S03", intensidade: 0.18 });
    // S24 (Software e TI) não tem empresas na base: aparece com 0
    expect(r.nos.find((n) => n.setorId === "S24")).toMatchObject({ nivel: 1, quantidadeEmpresas: 0 });
  });

  it("lista de empresas traz as 400 (inclusive as 73 sem operações)", async () => {
    expect(await listarEmpresas(pool)).toHaveLength(400);
    const { rows } = await pool.query(
      "SELECT count(*)::int AS n FROM empresa e WHERE NOT EXISTS (SELECT 1 FROM comercio_exterior c WHERE c.cnpj = e.cnpj)",
    );
    expect(rows[0].n).toBe(73);
  });
});
