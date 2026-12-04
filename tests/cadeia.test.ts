import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { getCadeia } from "../src/lib/queries/cadeia";
import { listarEmpresas } from "../src/lib/queries/empresas";
import { NotFoundError } from "../src/lib/errors";
import { carregarFixture, testPool } from "./helpers";

let pool: Pool;
beforeAll(async () => { pool = testPool(); await carregarFixture(pool); });
afterAll(async () => { await pool.end(); });

describe("Cadeia produtiva (1 nível)", () => {
  it("empresa A (S01): setor central, 1 fornecedor e 3 compradores", async () => {
    const r = await getCadeia(pool, "11111111000111");
    expect(r.empresa).toEqual({ cnpj: "11.111.111/0001-11", razaoSocial: "Empresa A", setorId: "S01" });
    expect(r.nos).toEqual([
      { setorId: "S01", nome: "Alfa",  nivel: 0,  quantidadeEmpresas: 2 }, // A e C
      { setorId: "S03", nome: "Gama",  nivel: -1, quantidadeEmpresas: 1 },
      { setorId: "S02", nome: "Beta",  nivel: 1,  quantidadeEmpresas: 1 }, // jusante: do mais forte para o mais fraco
      { setorId: "S03", nome: "Gama",  nivel: 1,  quantidadeEmpresas: 1 },
      { setorId: "S04", nome: "Delta", nivel: 1,  quantidadeEmpresas: 0 }, // setor sem empresas -> 0, não some
    ]);
    expect(r.arestas).toEqual([
      { origem: "S03", destino: "S01", intensidade: 0.8 },
      { origem: "S01", destino: "S02", intensidade: 0.5 },
      { origem: "S01", destino: "S03", intensidade: 0.3 },
      { origem: "S01", destino: "S04", intensidade: 0.2 },
    ]);
  });

  it("um setor que fornece E compra aparece em DOIS nós (nivel -1 e +1)", async () => {
    const r = await getCadeia(pool, "11111111000111");
    const s03 = r.nos.filter((n) => n.setorId === "S03");
    expect(s03.map((n) => n.nivel).sort()).toEqual([-1, 1]);
  });

  it("setor sem compradores: só o lado de montante", async () => {
    const r = await getCadeia(pool, "22222222000122"); // B (S02)
    expect(r.nos.map((n) => [n.setorId, n.nivel])).toEqual([["S02", 0], ["S01", -1]]);
    expect(r.arestas).toEqual([{ origem: "S01", destino: "S02", intensidade: 0.5 }]);
  });

  it("empresa SEM operações de comércio exterior também tem cadeia (ela vem do setor)", async () => {
    const r = await getCadeia(pool, "44444444000144"); // D (S03)
    expect(r.nos.map((n) => [n.setorId, n.nivel])).toEqual([["S03", 0], ["S01", -1], ["S01", 1]]);
  });

  it("CNPJ inexistente lança NotFoundError (vira HTTP 404)", async () => {
    await expect(getCadeia(pool, "99999999000199")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("Lista de empresas", () => {
  it("traz todas, inclusive as sem operação, com CNPJ formatado", async () => {
    const lista = await listarEmpresas(pool);
    expect(lista).toHaveLength(4);
    expect(lista.find((e) => e.razaoSocial === "Empresa D")).toMatchObject({
      cnpj: "44.444.444/0001-44", uf: "SC", setorId: "S03", setorNome: "Gama",
    });
  });
});
