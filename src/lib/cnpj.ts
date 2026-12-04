/** "99.000.010/0001-95" ou "99000010000195" -> "99000010000195" (ou null se inválido). */
export function normalizarCnpj(valor: string): string | null {
  const digitos = valor.replace(/\D/g, "");
  // Só checamos o FORMATO (14 dígitos). Não validamos os dígitos verificadores
  // porque os CNPJs deste case são sintéticos e têm DV inválido de propósito.
  return digitos.length === 14 ? digitos : null;
}

/** "99000010000195" -> "99.000.010/0001-95" */
export function formatarCnpj(d: string): string {
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}
