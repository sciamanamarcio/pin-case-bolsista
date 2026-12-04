// Cobertura da base (os dados vão de jan/2021 a dez/2025) e UFs que existem nela.
// Trade-off: fixo no front para simplificar. Com mais tempo, a API exporia esses metadados.
export const ANO_MIN = 2021;
export const ANO_MAX = 2025;
export const ANOS = [2021, 2022, 2023, 2024, 2025];

export const UFS = [
  { sigla: "BA", nome: "Bahia" },
  { sigla: "GO", nome: "Goiás" },
  { sigla: "MG", nome: "Minas Gerais" },
  { sigla: "PE", nome: "Pernambuco" },
  { sigla: "PR", nome: "Paraná" },
  { sigla: "RS", nome: "Rio Grande do Sul" },
  { sigla: "SC", nome: "Santa Catarina" },
  { sigla: "SP", nome: "São Paulo" },
];
