import { NextResponse } from "next/server";
import { pool } from "../../../lib/db";
import { erroParaResposta } from "../../../lib/http";
import { getCadeia } from "../../../lib/queries/cadeia";
import { parseCadeiaParams } from "../../../lib/validation";

export const dynamic = "force-dynamic";

// GET /api/cadeia?cnpj=99000010000195&niveis=1
export async function GET(request: Request) {
  try {
    const { cnpj } = parseCadeiaParams(new URL(request.url).searchParams);
    return NextResponse.json(await getCadeia(pool, cnpj));
  } catch (e) {
    return erroParaResposta(e);
  }
}
