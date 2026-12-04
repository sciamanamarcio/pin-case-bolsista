import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { getVisaoGeral } from "../src/lib/queries/visao-geral";
import { ValidationError } from "../src/lib/errors";
import { carregarFixture, params, testPool } from "./helpers";

// Valores esperados calculados À MÃO a partir da mini-base (ver tests/helpers.ts).
let pool: Pool;
beforeAll(async () => { pool = testPool(); await carregarFixture(pool); });
afterAll(async () => { await pool.end(); });

describe("KPIs", () => {
  it("PR, exportação 2023–2024: total, variação e empresas", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR" }));
    // atual = 300+50+400 (A) + 100+600 (B) = 1450 | anterior (2021–22) = 100+200 (A) + 100 (B) = 400
    expect(r.kpis.valorTotalUsd).toBe(1450);
    expect(r.kpis.variacaoPeriodoAnteriorPct).toBeCloseTo((1450 / 400 - 1) * 100, 6); // 262,5%
    expect(r.kpis.quantidadeEmpresas).toBe(2);
  });

  it("sem filtro de UF soma todas as UFs", async () => {
    const r = await getVisaoGeral(pool, params());
    expect(r.kpis.valorTotalUsd).toBe(2950); // 1450 (PR) + 1000 + 500 (SC)
    expect(r.kpis.quantidadeEmpresas).toBe(3);
    expect(r.kpis.variacaoPeriodoAnteriorPct).toBeCloseTo((2950 / 400 - 1) * 100, 6);
  });

  it("filtro de fluxo isola importação (a exportação não entra na conta)", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR", fluxo: "importacao" }));
    expect(r.kpis.valorTotalUsd).toBe(70);
    expect(r.kpis.quantidadeEmpresas).toBe(1);
  });

  it("período de 1 ano: o anterior é o ano imediatamente antes (limite da cobertura)", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR", anoInicio: 2022, anoFim: 2022 }));
    // atual 2022 = 200+100 = 300 | anterior 2021 = 100  -> +200%
    expect(r.kpis.valorTotalUsd).toBe(300);
    expect(r.kpis.variacaoPeriodoAnteriorPct).toBeCloseTo(200, 6);
  });

  it("variação é NULA quando o período anterior está TOTALMENTE fora da cobertura", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR", anoInicio: 2021, anoFim: 2022 })); // anterior = 2019–2020
    expect(r.kpis.valorTotalUsd).toBe(400);
    expect(r.kpis.variacaoPeriodoAnteriorPct).toBeNull();
  });

  it("variação é NULA quando o período anterior está PARCIALMENTE fora da cobertura", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR", anoInicio: 2022, anoFim: 2024 })); // anterior = 2019–2021
    expect(r.kpis.valorTotalUsd).toBe(1750);
    expect(r.kpis.variacaoPeriodoAnteriorPct).toBeNull();
  });

  it("variação é NULA quando o total do período anterior é zero (evita divisão por zero)", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "SC" })); // SC não tem nada em 2021–2022
    expect(r.kpis.valorTotalUsd).toBe(1500);
    expect(r.kpis.variacaoPeriodoAnteriorPct).toBeNull();
  });
});

describe("Série mensal", () => {
  it("traz TODOS os meses do intervalo, com 0 onde não há operação", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR" }));
    expect(r.serieMensal).toHaveLength(24);
    expect(r.serieMensal[0].periodo).toBe("2023-01");
    expect(r.serieMensal[23].periodo).toBe("2024-12");
    const porMes = Object.fromEntries(r.serieMensal.map((m) => [m.periodo, m.valorUsd]));
    expect(porMes["2023-01"]).toBe(400);  // 300 (A) + 100 (B)
    expect(porMes["2023-02"]).toBe(0);    // mês sem operação
    expect(porMes["2023-03"]).toBe(50);
    expect(porMes["2023-05"]).toBe(0);    // existe uma IMPORTAÇÃO em maio, mas o fluxo é exportação
    expect(porMes["2024-02"]).toBe(1000); // 400 (A) + 600 (B)
  });

  it("a soma da série é igual ao total dos KPIs", async () => {
    const r = await getVisaoGeral(pool, params());
    expect(r.serieMensal.reduce((s, m) => s + m.valorUsd, 0)).toBe(r.kpis.valorTotalUsd);
  });

  it("recorte sem nenhuma operação: série inteira zerada (e não vazia)", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "SC", fluxo: "importacao" }));
    expect(r.serieMensal).toHaveLength(24);
    expect(r.serieMensal.every((m) => m.valorUsd === 0)).toBe(true);
  });
});

describe("Filtro cruzado por setor (setorId)", () => {
  it("restringe SOMENTE a série mensal ao setor", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR", setorId: "S02" }));
    const porMes = Object.fromEntries(r.serieMensal.map((m) => [m.periodo, m.valorUsd]));
    expect(porMes["2023-01"]).toBe(100); // só a empresa B (S02); a A (S01) saiu
    expect(porMes["2024-02"]).toBe(600);
    expect(r.serieMensal.reduce((s, m) => s + m.valorUsd, 0)).toBe(700);
  });

  it("KPIs e ranking IGNORAM o setorId", async () => {
    const sem = await getVisaoGeral(pool, params({ uf: "PR" }));
    const com = await getVisaoGeral(pool, params({ uf: "PR", setorId: "S02" }));
    expect(com.kpis).toEqual(sem.kpis);
    expect(com.topSetores).toEqual(sem.topSetores);
  });
});

describe("Top setores e participação", () => {
  it("ordena por valor e calcula participação sobre o total de todos os setores", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "PR" }));
    expect(r.topSetores.map((s) => s.setorId)).toEqual(["S01", "S02"]);
    expect(r.topSetores[0]).toMatchObject({ nome: "Alfa", valorUsd: 750 });
    expect(r.topSetores[0].participacaoPct).toBeCloseTo((750 / 1450) * 100, 6);
    expect(r.topSetores[1].participacaoPct).toBeCloseTo((700 / 1450) * 100, 6);
  });

  it("sem filtro de UF, o mesmo setor soma entre UFs e a participação fecha em 100%", async () => {
    const r = await getVisaoGeral(pool, params());
    expect(r.topSetores[0]).toMatchObject({ setorId: "S01", valorUsd: 2250 }); // 750 (PR) + 1500 (SC)
    expect(r.topSetores[0].participacaoPct).toBeCloseTo((2250 / 2950) * 100, 6);
    expect(r.topSetores.reduce((s, x) => s + x.participacaoPct, 0)).toBeCloseTo(100, 6);
  });

  it("recorte vazio devolve lista vazia, sem erro", async () => {
    const r = await getVisaoGeral(pool, params({ uf: "SC", fluxo: "importacao" }));
    expect(r.topSetores).toEqual([]);
    expect(r.kpis.valorTotalUsd).toBe(0);
    expect(r.kpis.quantidadeEmpresas).toBe(0);
    expect(r.kpis.variacaoPeriodoAnteriorPct).toBeNull();
  });
});

describe("Validações que dependem do banco", () => {
  it.each([
    ["ano final fora da cobertura", { anoFim: 2026 }],
    ["ano inicial fora da cobertura", { anoInicio: 2020 }],
    ["UF que não existe", { uf: "ZZ" }],
    ["setor que não existe", { setorId: "S99" }],
  ])("rejeita %s com ValidationError", async (_nome, extra) => {
    await expect(getVisaoGeral(pool, params(extra))).rejects.toBeInstanceOf(ValidationError);
  });
});
