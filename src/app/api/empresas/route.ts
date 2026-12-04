import { NextResponse } from "next/server";
import { pool } from "../../../lib/db";
import { erroParaResposta } from "../../../lib/http";
import { listarEmpresas } from "../../../lib/queries/empresas";

export const dynamic = "force-dynamic";

// GET /api/empresas  -> as 400 empresas (inclusive as sem operações), para o seletor da tela de cadeia
export async function GET() {
  try {
    return NextResponse.json(await listarEmpresas(pool));
  } catch (e) {
    return erroParaResposta(e);
  }
}
