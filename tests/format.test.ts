import { describe, expect, it } from "vitest";
import { formatInt, formatPercent, formatUsdCompact, formatUsdFull, mesCurto, mesLongo } from "../src/lib/format";

// O Intl usa espaço "não separável" (U+00A0) em alguns textos; trocamos por espaço normal para comparar.
const norm = (s: string) => s.replace(/\u00a0/g, " ");

describe("formatação pt-BR", () => {
  it("abrevia valores grandes", () => {
    expect(formatUsdCompact(1_234_567_890)).toBe("US$ 1,2 bi");
    expect(formatUsdCompact(323_015_047.68)).toBe("US$ 323 mi");
    expect(formatUsdCompact(12_274_425.48)).toBe("US$ 12,3 mi");
    expect(formatUsdCompact(45_600)).toBe("US$ 45,6 mil");
    expect(formatUsdCompact(950)).toBe("US$ 950");
    expect(formatUsdCompact(0)).toBe("US$ 0");
  });

  it("não mostra '1.000 mi' quando o arredondamento passa de mil", () => {
    expect(formatUsdCompact(999_960_000)).toBe("US$ 1 bi");
  });

  it("valor completo em dólar com ponto de milhar e vírgula decimal", () => {
    expect(norm(formatUsdFull(323_015_047.68))).toBe("US$ 323.015.047,68");
  });

  it("percentuais com 2 casas e sinal opcional", () => {
    expect(formatPercent(10.8147)).toBe("10,81%");
    expect(formatPercent(18.346445, true)).toBe("+18,35%");
    expect(formatPercent(-5, true)).toContain("5,00%");
    expect(formatPercent(-5, true)).toMatch(/^[-−]/);
  });

  it("inteiros e meses", () => {
    expect(formatInt(34059)).toBe("34.059");
    expect(mesCurto("2024-03")).toBe("mar/24");
    expect(mesLongo("2024-12")).toBe("dez/2024");
  });
});
