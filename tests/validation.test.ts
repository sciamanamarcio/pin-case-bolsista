import { describe, expect, it } from "vitest";
import { parseCadeiaParams, parseVisaoGeralParams } from "../src/lib/validation";
import { ValidationError } from "../src/lib/errors";

const qs = (s: string) => new URLSearchParams(s);

describe("parseVisaoGeralParams", () => {
  it("aceita parâmetros completos e normaliza uf/setorId para maiúsculas", () => {
    expect(parseVisaoGeralParams(qs("uf=pr&anoInicio=2023&anoFim=2025&fluxo=exportacao&setorId=s07"))).toEqual({
      uf: "PR", anoInicio: 2023, anoFim: 2025, fluxo: "exportacao", setorId: "S07",
    });
  });

  it("uf e setorId são opcionais (vazio = sem filtro)", () => {
    const p = parseVisaoGeralParams(qs("uf=&anoInicio=2021&anoFim=2021&fluxo=importacao"));
    expect(p.uf).toBeNull();
    expect(p.setorId).toBeNull();
  });

  it.each([
    ["fluxo ausente", "anoInicio=2023&anoFim=2024", /fluxo/],
    ["fluxo inválido", "anoInicio=2023&anoFim=2024&fluxo=venda", /exportacao/],
    ["ano ausente", "anoFim=2024&fluxo=exportacao", /anoInicio/],
    ["ano não numérico", "anoInicio=abc&anoFim=2024&fluxo=exportacao", /4 dígitos/],
    ["ano com lixo", "anoInicio=2023abc&anoFim=2024&fluxo=exportacao", /4 dígitos/],
    ["início maior que fim", "anoInicio=2025&anoFim=2023&fluxo=exportacao", /maior/],
    ["uf com formato errado", "uf=PARANA&anoInicio=2023&anoFim=2024&fluxo=exportacao", /uf/],
    ["setorId com formato errado", "setorId=7&anoInicio=2023&anoFim=2024&fluxo=exportacao", /setorId/],
  ])("rejeita %s", (_nome, query, msg) => {
    expect(() => parseVisaoGeralParams(qs(query))).toThrow(ValidationError);
    expect(() => parseVisaoGeralParams(qs(query))).toThrow(msg);
  });

  it("reporta todos os erros de uma vez", () => {
    expect(() => parseVisaoGeralParams(qs("anoInicio=x"))).toThrow(/anoInicio.*anoFim.*fluxo/s);
  });
});

describe("parseCadeiaParams", () => {
  it("aceita CNPJ só com dígitos ou com máscara", () => {
    expect(parseCadeiaParams(qs("cnpj=99000010000195&niveis=1"))).toEqual({ cnpj: "99000010000195", niveis: 1 });
    expect(parseCadeiaParams(qs("cnpj=99.000.010/0001-95")).cnpj).toBe("99000010000195");
  });

  it("não exige dígito verificador válido (CNPJs do case são sintéticos)", () => {
    expect(() => parseCadeiaParams(qs("cnpj=11111111111111"))).not.toThrow();
  });

  it.each([
    ["cnpj ausente", "niveis=1"],
    ["cnpj curto", "cnpj=123"],
    ["cnpj com letras", "cnpj=abcdefghijklmn"],
    ["niveis=2 (não implementado)", "cnpj=99000010000195&niveis=2"],
    ["niveis não numérico", "cnpj=99000010000195&niveis=x"],
  ])("rejeita %s", (_nome, query) => {
    expect(() => parseCadeiaParams(qs(query))).toThrow(ValidationError);
  });
});
