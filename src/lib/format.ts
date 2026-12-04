// Formatação no padrão pt-BR: vírgula nos decimais, ponto nos milhares.

const numero = (min: number, max: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max });

// Da menor para a maior unidade.
const UNIDADES = [
  { div: 1e3, sufixo: "mil" },
  { div: 1e6, sufixo: "mi" },
  { div: 1e9, sufixo: "bi" },
];

/** 1234567890 -> "US$ 1,2 bi" | 323015047.68 -> "US$ 323 mi" | 950 -> "US$ 950" */
export function formatUsdCompact(valor: number): string {
  const abs = Math.abs(valor);
  // Maior unidade que cabe no valor (-1 = menor que mil, sem abreviação).
  let i = UNIDADES.findLastIndex((u) => abs >= u.div);
  if (i === -1) return `US$ ${numero(0, 0).format(valor)}`;

  let arredondado = Math.round((valor / UNIDADES[i].div) * 10) / 10;
  // 999,96 mi arredonda para "1.000 mi": é mais legível subir para "1 bi".
  if (Math.abs(arredondado) >= 1000 && i < UNIDADES.length - 1) {
    i += 1;
    arredondado = Math.round((valor / UNIDADES[i].div) * 10) / 10;
  }
  return `US$ ${numero(0, 1).format(arredondado)} ${UNIDADES[i].sufixo}`;
}

/** 323015047.68 -> "US$ 323.015.047,68" (valor completo, para dicas e leitores de tela) */
export function formatUsdFull(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" }).format(valor);
}

/** 10.8147 -> "10,81%"   |   com sinal: 18.35 -> "+18,35%" */
export function formatPercent(valor: number, comSinal = false): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: comSinal ? "exceptZero" : "auto",
  }).format(valor / 100);
}

export const formatInt = (valor: number) => numero(0, 0).format(valor);

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "2024-03" -> "mar/24" (eixo do gráfico) */
export function mesCurto(periodo: string): string {
  const [ano, mes] = periodo.split("-");
  return `${MESES[Number(mes) - 1]}/${ano.slice(2)}`;
}

/** "2024-03" -> "mar/2024" */
export function mesLongo(periodo: string): string {
  const [ano, mes] = periodo.split("-");
  return `${MESES[Number(mes) - 1]}/${ano}`;
}

/** 0.62 -> "0,62" (intensidade da relação entre setores) */
export const formatIntensidade = (valor: number) => numero(2, 2).format(valor);
