import { normalizarCnpj } from "./cnpj";
import { ValidationError } from "./errors";

export type Fluxo = "exportacao" | "importacao";

export type VisaoGeralParams = {
  uf: string | null;
  anoInicio: number;
  anoFim: number;
  fluxo: Fluxo;
  setorId: string | null;
};

// Lê um parâmetro e trata "" (campo vazio) como "não informado".
function lerOpcional(sp: URLSearchParams, nome: string): string | null {
  const v = sp.get(nome)?.trim();
  return v ? v : null;
}

/**
 * Valida os parâmetros da Visão geral. É uma função PURA (não toca no banco),
 * por isso é fácil de testar. Junta TODOS os erros numa mensagem só, para o
 * cliente corrigir tudo de uma vez.
 *
 * Obrigatórios: anoInicio, anoFim, fluxo.   Opcionais: uf, setorId.
 */
export function parseVisaoGeralParams(sp: URLSearchParams): VisaoGeralParams {
  const erros: string[] = [];

  const lerAno = (nome: string): number => {
    const bruto = lerOpcional(sp, nome);
    if (bruto === null) { erros.push(`Parâmetro '${nome}' é obrigatório.`); return NaN; }
    if (!/^\d{4}$/.test(bruto)) { erros.push(`'${nome}' deve ser um ano com 4 dígitos (recebido: '${bruto}').`); return NaN; }
    return Number(bruto);
  };
  const anoInicio = lerAno("anoInicio");
  const anoFim = lerAno("anoFim");
  if (!Number.isNaN(anoInicio) && !Number.isNaN(anoFim) && anoInicio > anoFim) {
    erros.push(`'anoInicio' (${anoInicio}) não pode ser maior que 'anoFim' (${anoFim}).`);
  }

  const fluxoBruto = lerOpcional(sp, "fluxo");
  let fluxo: Fluxo = "exportacao";
  if (fluxoBruto === null) erros.push("Parâmetro 'fluxo' é obrigatório ('exportacao' ou 'importacao').");
  else if (fluxoBruto !== "exportacao" && fluxoBruto !== "importacao")
    erros.push(`'fluxo' deve ser 'exportacao' ou 'importacao' (recebido: '${fluxoBruto}').`);
  else fluxo = fluxoBruto;

  const ufBruta = lerOpcional(sp, "uf")?.toUpperCase() ?? null;
  if (ufBruta !== null && !/^[A-Z]{2}$/.test(ufBruta)) erros.push(`'uf' deve ter 2 letras (recebido: '${ufBruta}').`);

  const setorBruto = lerOpcional(sp, "setorId")?.toUpperCase() ?? null;
  if (setorBruto !== null && !/^S\d{2}$/.test(setorBruto)) erros.push(`'setorId' deve ter o formato 'S07' (recebido: '${setorBruto}').`);

  if (erros.length) throw new ValidationError(erros.join(" "));
  return { uf: ufBruta, anoInicio, anoFim, fluxo, setorId: setorBruto };
}

export type CadeiaParams = { cnpj: string; niveis: 1 };

/** Valida /api/cadeia?cnpj=...&niveis=1. O CNPJ pode vir com ou sem máscara. */
export function parseCadeiaParams(sp: URLSearchParams): CadeiaParams {
  const erros: string[] = [];

  const cnpjBruto = lerOpcional(sp, "cnpj");
  let cnpj = "";
  if (cnpjBruto === null) erros.push("Parâmetro 'cnpj' é obrigatório.");
  else {
    const n = normalizarCnpj(cnpjBruto);
    if (n === null) erros.push(`'cnpj' deve ter 14 dígitos (recebido: '${cnpjBruto}').`);
    else cnpj = n;
  }

  const niveisBruto = lerOpcional(sp, "niveis") ?? "1";
  if (niveisBruto !== "1") erros.push(`'niveis' aceita apenas o valor 1 (recebido: '${niveisBruto}').`);

  if (erros.length) throw new ValidationError(erros.join(" "));
  return { cnpj, niveis: 1 };
}
