import { NextResponse } from "next/server";
import { pool } from "../../../lib/db";
import { erroParaResposta } from "../../../lib/http";
import { getVisaoGeral } from "../../../lib/queries/visao-geral";
import { parseVisaoGeralParams } from "../../../lib/validation";

// Sem isso o Next poderia guardar a resposta em cache e devolvê-la igual para filtros diferentes.
export const dynamic = "force-dynamic";

// GET /api/visao-geral?uf=PR&anoInicio=2023&anoFim=2025&fluxo=exportacao&setorId=S07
export async function GET(request: Request) {
  try {
    const params = parseVisaoGeralParams(new URL(request.url).searchParams); // 1) valida
    const dados = await getVisaoGeral(pool, params);                          // 2) consulta o banco
    return NextResponse.json(dados);                                          // 3) responde
  } catch (e) {
    return erroParaResposta(e);
  }
}
