import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { createPool } from "./client";

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");

/**
 * Aplica, em ordem, os arquivos .sql de db/migrations que ainda não rodaram.
 *
 * Como sabe quais já rodaram? Guardando o nome de cada um na tabela
 * `schema_migrations`. Assim rodar este comando 2x não recria nada.
 */
export async function runMigrations(pool: Pool): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);

  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  const { rows } = await pool.query<{ name: string }>("SELECT name FROM schema_migrations");
  const done = new Set(rows.map((r) => r.name));
  const applied: string[] = [];

  for (const file of files) {
    if (done.has(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");

    // Transação = "tudo ou nada". Se qualquer comando falhar, o ROLLBACK
    // desfaz tudo e o banco não fica pela metade.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
      await client.query("COMMIT");
      applied.push(file);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  return applied;
}

// Só executa quando chamado direto pelo terminal (npm run db:migrate).
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const pool = createPool();
  runMigrations(pool)
    .then((applied) => console.log(applied.length ? `Migrations aplicadas: ${applied.join(", ")}` : "Banco já está atualizado."))
    .catch((e) => { console.error("Erro na migration:", e.message); process.exitCode = 1; })
    .finally(() => pool.end());
}
