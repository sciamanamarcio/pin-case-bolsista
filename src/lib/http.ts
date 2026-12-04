import { NextResponse } from "next/server";
import { NotFoundError, ValidationError } from "./errors";

/**
 * Traduz um erro do nosso código em uma resposta HTTP:
 *   ValidationError -> 400   NotFoundError -> 404   qualquer outro -> 500
 * O corpo é sempre { "erro": "mensagem" }.
 */
export function erroParaResposta(e: unknown): NextResponse {
  if (e instanceof ValidationError || e instanceof NotFoundError) {
    return NextResponse.json({ erro: e.message }, { status: e.status });
  }
  // Erro inesperado: o detalhe vai para o log do servidor; o cliente recebe
  // uma mensagem genérica (nunca vazamos detalhes internos como SQL ou senhas).
  console.error(e);
  return NextResponse.json({ erro: "Erro interno do servidor." }, { status: 500 });
}
