// Remove acentos e maiúsculas: "Indústria" e "industria" passam a ser iguais.
const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Filtra empresas por trecho da razão social OU do CNPJ (com ou sem máscara).
 * Ordem do resultado: primeiro quem casou pela razão social, depois quem casou só pelo CNPJ.
 * Sem isso, digitar "010" traria antes a empresa 001 (CNPJ 99.000.001/0001-0**2**... contém "010")
 * do que a "Empresa Fictícia 010", que é o que a pessoa quer.
 */
export function filtrarEmpresas<T extends { cnpj: string; razaoSocial: string }>(lista: T[], termo: string): T[] {
  const t = normalizar(termo.trim());
  if (!t) return lista;
  const digitos = t.replace(/\D/g, "");

  const porNome: T[] = [];
  const soPorCnpj: T[] = [];
  for (const e of lista) {
    if (normalizar(e.razaoSocial).includes(t)) porNome.push(e);
    else if (digitos.length > 0 && e.cnpj.replace(/\D/g, "").includes(digitos)) soPorCnpj.push(e);
  }
  return [...porNome, ...soPorCnpj];
}
