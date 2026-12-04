import type { Pool } from "pg";
import { createPool } from "../../db/client";

// Em desenvolvimento o Next.js recarrega o código a cada alteração. Sem este
// cuidado, cada recarga abriria um novo pool e esgotaria as conexões do banco.
// Guardamos o pool em `globalThis`, que sobrevive às recargas.
const g = globalThis as unknown as { __pinPool?: Pool };
export const pool: Pool = g.__pinPool ?? (g.__pinPool = createPool());
