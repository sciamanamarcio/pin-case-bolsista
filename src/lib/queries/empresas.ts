import type { Pool } from "pg";
import { formatarCnpj } from "../cnpj";

export type EmpresaItem = {
  cnpj: string; // já formatado: 99.000.010/0001-95
  razaoSocial: string;
  uf: string;
  setorId: string;
  setorNome: string;
};

/**
 * Lista TODAS as empresas da tabela `empresa` (inclusive as 73 que nunca
 * tiveram operação de comércio exterior — por isso NÃO partimos da tabela
 * comercio_exterior).
 */
export async function listarEmpresas(pool: Pool): Promise<EmpresaItem[]> {
  const { rows } = await pool.query(
    `SELECT e.cnpj, e.razao_social, e.uf, e.setor_id, s.nome AS setor_nome
     FROM empresa e JOIN setor s ON s.id = e.setor_id
     ORDER BY e.razao_social`,
  );
  return rows.map((r) => ({
    cnpj: formatarCnpj(r.cnpj),
    razaoSocial: r.razao_social,
    uf: r.uf,
    setorId: r.setor_id,
    setorNome: r.setor_nome,
  }));
}
