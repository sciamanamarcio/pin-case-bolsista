import "dotenv/config";
import { Pool } from "pg";
import { runMigrations } from "../db/migrate";
import { TEST_URL } from "./helpers";

// Roda UMA vez antes de todos os testes: garante que o banco de teste existe e está com as tabelas.
export default async function setup() {
  const url = new URL(TEST_URL);
  const nome = url.pathname.slice(1);
  if (!/^[a-z0-9_]+$/.test(nome)) throw new Error(`Nome de banco inválido: ${nome}`);

  // Conecta no banco administrativo "postgres" só para criar o de teste, se faltar.
  const admin = new URL(TEST_URL);
  admin.pathname = "/postgres";
  const adminPool = new Pool({ connectionString: admin.toString() });
  const existe = await adminPool.query("SELECT 1 FROM pg_database WHERE datname = $1", [nome]);
  if (!existe.rowCount) await adminPool.query(`CREATE DATABASE ${nome}`);
  await adminPool.end();

  const pool = new Pool({ connectionString: TEST_URL });
  await runMigrations(pool);
  await pool.end();
}
