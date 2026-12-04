import "dotenv/config";
import { Pool } from "pg";

// URL de conexão: usuario:senha@servidor:porta/nome-do-banco
export const DEFAULT_URL = "postgresql://pin:pin@localhost:5432/pin";

// Um "Pool" é um grupo de conexões reutilizáveis com o banco.
// Abrir conexão é caro; o pool abre algumas e as empresta a cada consulta.
export function createPool(url: string = process.env.DATABASE_URL ?? DEFAULT_URL) {
  return new Pool({ connectionString: url });
}
