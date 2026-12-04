import { describe, expect, it } from "vitest";
import { calcularLayout, chaveNo, descreverCadeia, destacar, NO_A, NO_L } from "../src/lib/cadeia-layout";
import { filtrarEmpresas } from "../src/lib/busca";
import type { Cadeia } from "../src/lib/queries/cadeia";

// Mesma cadeia da mini-base de testes: S01 recebe de S03 e fornece para S02, S03 e S04.
const cadeia: Cadeia = {
  empresa: { cnpj: "11.111.111/0001-11", razaoSocial: "Empresa A", setorId: "S01" },
  nos: [
    { setorId: "S01", nome: "Alfa", nivel: 0, quantidadeEmpresas: 2 },
    { setorId: "S03", nome: "Gama", nivel: -1, quantidadeEmpresas: 1 },
    { setorId: "S02", nome: "Beta", nivel: 1, quantidadeEmpresas: 1 },
    { setorId: "S03", nome: "Gama", nivel: 1, quantidadeEmpresas: 1 },
    { setorId: "S04", nome: "Delta", nivel: 1, quantidadeEmpresas: 0 },
  ],
  arestas: [
    { origem: "S03", destino: "S01", intensidade: 0.8 },
    { origem: "S01", destino: "S02", intensidade: 0.5 },
    { origem: "S01", destino: "S03", intensidade: 0.3 },
    { origem: "S01", destino: "S04", intensidade: 0.2 },
  ],
};

describe("calcularLayout (D3)", () => {
  const l = calcularLayout(cadeia);
  const no = (nivel: number, id: string) => l.nos.find((n) => n.key === chaveNo(nivel, id))!;

  it("monta 3 colunas: montante à esquerda, empresa ao centro, jusante à direita", () => {
    expect(l.nos).toHaveLength(5);
    expect(no(-1, "S03").x).toBeLessThan(no(0, "S01").x);
    expect(no(0, "S01").x).toBeLessThan(no(1, "S02").x);
    // centro exatamente no meio do desenho
    expect(no(0, "S01").x + no(0, "S01").w / 2).toBeCloseTo(l.largura / 2, 6);
  });

  it("setor que é fornecedor E comprador vira dois nós, ambos marcados", () => {
    const s03 = l.nos.filter((n) => n.setorId === "S03");
    expect(s03.map((n) => n.nivel).sort()).toEqual([-1, 1]);
    expect(s03.every((n) => n.tambemNoutroLado)).toBe(true);
    expect(no(1, "S02").tambemNoutroLado).toBe(false);
  });

  it("setor central não tem intensidade; os demais têm a da aresta", () => {
    expect(no(0, "S01").intensidade).toBeNull();
    expect(no(-1, "S03").intensidade).toBe(0.8);
    expect(no(1, "S04").intensidade).toBe(0.2);
  });

  it("quanto maior a intensidade, mais grosso o fio", () => {
    const largura = (id: string, nivel: number) => l.links.find((k) => k.sourceKey === chaveNo(nivel, id) || k.targetKey === chaveNo(nivel, id))!.largura;
    expect(largura("S02", 1)).toBeGreaterThan(largura("S04", 1)); // 0,5 > 0,2
    expect(largura("S03", -1)).toBeGreaterThan(largura("S02", 1)); // 0,8 > 0,5
  });

  it("gera um fio por relação, com caminho SVG válido", () => {
    expect(l.links).toHaveLength(4);
    expect(l.links.every((k) => /^M[\d.,-]+C/.test(k.caminho))).toBe(true);
  });

  it("cartões da mesma coluna não se sobrepõem e cabem na altura", () => {
    const direita = l.nos.filter((n) => n.nivel === 1).sort((a, b) => a.y - b.y);
    for (let i = 1; i < direita.length; i++) expect(direita[i].y).toBeGreaterThanOrEqual(direita[i - 1].y + NO_A);
    for (const n of l.nos) {
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.y + n.h).toBeLessThanOrEqual(l.altura);
    }
  });

  it("funciona com um lado vazio (setor sem fornecedores)", () => {
    const semMontante: Cadeia = {
      ...cadeia,
      nos: cadeia.nos.filter((n) => n.nivel !== -1),
      arestas: cadeia.arestas.filter((a) => a.destino !== "S01"),
    };
    const r = calcularLayout(semMontante);
    expect(r.nos.filter((n) => n.nivel === -1)).toHaveLength(0);
    expect(r.links).toHaveLength(3);
    expect(r.nos.find((n) => n.nivel === 0)!.x).toBeCloseTo((r.largura - NO_L) / 2, 6); // continua no centro
  });
});

describe("destacar (hover)", () => {
  const l = calcularLayout(cadeia);

  it("sobre um setor lateral: só a ligação dele e o setor central ficam em destaque", () => {
    const d = destacar(l, chaveNo(1, "S02"))!;
    expect(d.links.size).toBe(1);
    expect(d.nos).toEqual(new Set([chaveNo(1, "S02"), chaveNo(0, "S01")]));
  });

  it("sobre o setor central: tudo em destaque", () => {
    const d = destacar(l, chaveNo(0, "S01"))!;
    expect(d.links.size).toBe(4);
    expect(d.nos.size).toBe(5);
  });

  it("o mesmo setor nos dois papéis não se confunde (hover em S03 fornecedor ≠ S03 comprador)", () => {
    const forn = destacar(l, chaveNo(-1, "S03"))!;
    const comp = destacar(l, chaveNo(1, "S03"))!;
    expect([...forn.links]).not.toEqual([...comp.links]);
    expect(forn.nos.has(chaveNo(1, "S03"))).toBe(false);
  });

  it("sem cursor sobre nada: nada esmaecido (null)", () => {
    expect(destacar(l, null)).toBeNull();
  });
});

describe("descreverCadeia / filtrarEmpresas", () => {
  it("descrição acessível cita setor, fornecedores e compradores", () => {
    const t = descreverCadeia(cadeia);
    expect(t).toContain("Setor da empresa: Alfa");
    expect(t).toContain("Gama (intensidade 0,80)");
    expect(t).toContain("Delta (intensidade 0,20)");
  });

  const lista = [
    { cnpj: "99.000.010/0001-95", razaoSocial: "Empresa Fictícia 010 Ltda." },
    { cnpj: "99.000.011/0001-76", razaoSocial: "Indústria Modelo S.A." },
  ];
  it("busca por razão social sem diferenciar acento ou maiúscula", () => {
    expect(filtrarEmpresas(lista, "industria")).toHaveLength(1);
    expect(filtrarEmpresas(lista, "FICTICIA")).toHaveLength(1);
  });
  it("busca por CNPJ com ou sem máscara", () => {
    expect(filtrarEmpresas(lista, "99.000.011")).toHaveLength(1);
    expect(filtrarEmpresas(lista, "99000010000195")).toHaveLength(1);
  });
  it("quem casa pela razão social vem antes de quem casou só pelo CNPJ", () => {
    const l = [
      { cnpj: "99.000.001/0001-02", razaoSocial: "Empresa Fictícia 001 Ltda." }, // CNPJ contém "010" (…000102)
      { cnpj: "99.000.010/0001-95", razaoSocial: "Empresa Fictícia 010 Ltda." }, // razão social contém "010"
    ];
    expect(filtrarEmpresas(l, "010").map((e) => e.razaoSocial)).toEqual([
      "Empresa Fictícia 010 Ltda.",
      "Empresa Fictícia 001 Ltda.",
    ]);
  });
  it("termo vazio devolve todas; sem resultado devolve vazio", () => {
    expect(filtrarEmpresas(lista, "  ")).toHaveLength(2);
    expect(filtrarEmpresas(lista, "xyz")).toHaveLength(0);
  });
});
