# PIN — Comércio exterior e cadeia produtiva

Aplicação web com duas telas sobre dados sintéticos de comércio exterior: **Visão geral** (indicadores, evolução mensal e ranking de setores) e **Cadeia produtiva** (fornecedores e compradores do setor de uma empresa). As agregações são feitas **em SQL, no PostgreSQL**; a API só valida parâmetros e entrega o resultado.

- **Stack:** Next.js 16 (App Router) + React 19 + TypeScript · PostgreSQL 16 (Docker) · Recharts e D3 (`d3-scale`, `d3-shape`) · Vitest · Postman/newman
- **Node.js:** 20 ou superior (desenvolvido e testado com **22**; há um `.nvmrc`)
- **Docker** com Compose v2

## Executar o projeto

```bash
npm install
cp .env.example .env     # Windows PowerShell: copy .env.example .env
npm run db:up            # sobe o PostgreSQL 16 em contêiner e espera ficar saudável
npm run db:setup         # cria as tabelas (migrations) e carrega os JSONs
npm run dev              # http://localhost:3000
```

`npm run db:setup` é **idempotente**: pode rodar várias vezes sem duplicar dados. Resultado esperado da carga:
`{ setor: 25, empresa: 400, comercio_exterior: 34059, cadeia: 80 }`.

### Variáveis de ambiente (`.env`)

| Variável | Padrão | Uso |
|---|---|---|
| `DATABASE_URL` | `postgresql://pin:pin@localhost:5432/pin` | banco da aplicação |
| `TEST_DATABASE_URL` | `postgresql://pin:pin@localhost:5432/pin_test` | banco **separado** usado pelos testes |
| `POSTGRES_PORT` | `5432` | porta exposta pelo Docker Compose (defina ao subir o banco, se a 5432 estiver ocupada) |

Porta 5432 ocupada? `POSTGRES_PORT=5433 npm run db:up` e ajuste a porta nas duas URLs do `.env`.

### Problemas comuns

- `ECONNREFUSED 127.0.0.1:5432`: o banco está desligado (o Docker foi fechado ou a máquina reiniciada). Rode `npm run db:up`. Os dados ficam no volume do Docker e não se perdem.
- `docker compose down -v` apaga o volume. Depois, rode `npm run db:up` e `npm run db:setup` de novo.

## Testes

```bash
npm test            # 91 testes (precisa do banco no ar: npm run db:up)
npm run typecheck
```

Os testes das consultas de agregação rodam contra **um PostgreSQL real**, no banco `pin_test` (criado automaticamente na primeira execução; o código recusa qualquer banco cujo nome não termine em `_test`). Eles não usam resposta simulada do banco. Duas famílias:

1. **Mini-base inventada** (`tests/helpers.ts`): 4 empresas e 11 operações pequenas o bastante para calcular o resultado esperado à mão. Cobrem as regras de negócio: variação, período anterior fora da cobertura, total anterior zero, meses sem operação, participação sobre o total e o filtro `setorId`.
2. **Dados reais** (`tests/dados-reais.test.ts`): carrega os JSONs e compara com valores que calculei **de forma independente em Python** (sem SQL). Por exemplo, PR, exportação, 2023–2025: US$ 466.174.516,86, 84 empresas, variação `null`.

Também há testes da validação de parâmetros, da formatação pt-BR, do cálculo de layout do D3 e de componentes React (com `fetch` simulado, só para a interface). Para garantir que os testes realmente protegem as regras, quebrei o código de propósito (ignorar a cobertura, alterar o `LIMIT` do ranking, deixar o filtro de setor vazar para o ranking, destacar todas as ligações) e confirmei que os testes falham.

## Coleção Postman

Arquivos em `postman/`: `PIN.postman_collection.json` e `PIN-local.postman_environment.json`.

- **Postman:** *Import* → selecione os dois arquivos → escolha o ambiente **PIN · local** → *Run collection*.
- **Terminal:** `npm run postman` (usa `newman` via `npx`; baixa na primeira vez).
- **Em qualquer opção, a aplicação precisa estar no ar** (`npm run dev` em outro terminal). Sem isso, todas as requisições falham com `ECONNREFUSED`.
- O endereço base é a variável **`baseUrl`** (padrão `http://localhost:3000`).

São 19 requisições com testes automáticos (65 verificações): sucesso em cada rota (`/api/visao-geral`, `/api/cadeia`, `/api/empresas`), `400` para cada tipo de parâmetro inválido e `404` para CNPJ inexistente. Executei a coleção com o `newman` contra o servidor de produção local: 19 requisições, 65 verificações, 0 falhas.

## API

| Rota | Parâmetros | Respostas |
|---|---|---|
| `GET /api/visao-geral` | `anoInicio`, `anoFim`, `fluxo` (`exportacao`/`importacao`) **obrigatórios**; `uf`, `setorId` opcionais | `200` · `400` |
| `GET /api/cadeia` | `cnpj` (14 dígitos, com ou sem máscara) obrigatório; `niveis` (apenas `1`) | `200` · `400` · `404` |
| `GET /api/empresas` | nenhum (rota auxiliar para a lista da tela de cadeia) | `200` |

Erros têm sempre o formato `{ "erro": "mensagem" }`. Exemplo: `{"erro":"'fluxo' deve ser 'exportacao' ou 'importacao' (recebido: 'vendas')."}`. Erros inesperados devolvem `500` com mensagem genérica (o detalhe vai só para o log).

## Estrutura

```
data/                      JSONs fornecidos
db/
  migrations/              001_schema.sql, 002_remove_indices_nao_usados.sql
  migrate.ts · seed.ts     migrations versionadas e carga idempotente
  docker-init/             cria o banco de testes na primeira subida do contêiner
docker-compose.yml
postman/                   coleção e ambiente
src/app/                   páginas (/ e /cadeia) e rotas da API
src/components/            visao-geral/ e cadeia/
src/lib/                   queries SQL, validação, formatação, layout do D3, busca
tests/
```

## Decisões técnicas

### Banco e SQL
- **Agregação no banco.** `comercio_exterior` tem 34.059 linhas; nada é somado em memória na API nem no navegador.
- **Valores monetários em `NUMERIC(15,2)`**, nunca `float`. O driver `pg` devolve `NUMERIC` como texto; a conversão para número ocorre só na borda, depois de o banco somar. As somas deste conjunto (até ~10¹⁰ com 2 casas) cabem com exatidão em um `double`.
- **CNPJ guardado só com os 14 dígitos**; a máscara é montada na API. A validação checa só o formato: os dígitos verificadores do case são inválidos de propósito.
- **Chave primária natural** `(ano, mes, cnpj, pais_parceiro, fluxo)` em `comercio_exterior` (verifiquei que não há duplicatas). É ela que torna a carga idempotente (`INSERT ... ON CONFLICT DO UPDATE`).
- **`uf` e `setor_id` repetidos em `comercio_exterior`** (como no JSON) para agregar sem `JOIN`. Uma **FK composta** `(cnpj, uf, setor_id) → empresa` impede que a cópia divirja da empresa.
- **Carga rápida:** colunas enviadas como arrays e "desenroladas" com `unnest`, em lotes de 5.000, dentro de uma transação.
- **Migrations versionadas** (`schema_migrations`), aplicadas em transação (tudo ou nada).

### Regras de negócio
- **Variação vs período anterior:** o período anterior tem a mesma duração e termina no ano anterior ao início. Se ele começa antes do primeiro ano da base (2021), está fora da cobertura e a variação é `null`; também é `null` se o total anterior é zero. Comparar 3 anos com 2 anos (os que sobram) daria +75,8% para o PR, número matemático e enganoso.
- **Série mensal sem buracos:** `generate_series` gera todos os meses; um `LEFT JOIN` com os totais e `COALESCE(…, 0)` preenche os vazios. Os filtros ficam **dentro** dos totais, antes do join; num `WHERE` depois dele os meses vazios sumiriam.
- **Participação (%):** `valor / SUM(valor) OVER ()`, calculada **antes do `LIMIT 10`**, portanto sobre o total de todos os setores. Para o PR (2023–2025) os 10 maiores somam 67,27%, não 100%.
- **`setorId` restringe somente a série mensal;** KPIs e ranking o ignoram.
- **Cadeia:** um setor que é fornecedor e comprador da mesma empresa vira **dois nós** (nível −1 e +1). Na resposta, uma aresta cujo `destino` é o setor da empresa liga o nó de nível −1; uma cujo `origem` é o setor da empresa liga o nó de nível +1. Setor sem empresas na base volta com `quantidadeEmpresas: 0`.
- **Lista de empresas** parte da tabela `empresa`, não de `comercio_exterior`: 73 das 400 empresas nunca tiveram operação.

### Contrato: onde o PDF era aberto, o que decidi
- `anoInicio`, `anoFim` e `fluxo` obrigatórios; `uf` e `setorId` opcionais (vazio = sem filtro).
- Ano fora da cobertura da base (lida do banco, não fixa no código), UF ou setor inexistentes e formato inválido: `400` com mensagem descritiva. Todos os erros de formato são reportados de uma vez.

### Índices (medidos, não supostos)
Planos de execução reais (`EXPLAIN (ANALYZE, BUFFERS)`, PostgreSQL 16, PR, exportação, 2023–2025). As três consultas usam o índice composto `idx_ce_fluxo_ano_uf (fluxo, ano, uf)`:

```
KPIs          Bitmap Index Scan on idx_ce_fluxo_ano_uf → Bitmap Heap Scan (6.249 linhas)    Execution Time: 4,2 ms
Série mensal  Bitmap Index Scan on idx_ce_fluxo_ano_uf → HashAggregate (3.777 → 36 meses)   Execution Time: 1,5 ms
Top 10        Bitmap Index Scan on idx_ce_fluxo_ano_uf → HashAggregate → WindowAgg → Limit  Execution Time: 1,5 ms
```

Os filtros das telas são sempre **fluxo + faixa de anos**, às vezes **UF**: o índice segue essa ordem. Eu havia criado também índices em `setor_id` e `cnpj`; medi `pg_stat_user_indexes` depois de rodar todas as combinações de filtros e ambos tiveram **0 usos**, então removi na migration `002`. Mantive `idx_cadeia_destino` e `idx_empresa_setor`: com 80 e 400 linhas o planner prefere ler a tabela inteira (corretamente), mas ele os usa se forçado, e correspondem ao padrão de acesso por setor.

### Front-end
- **Biblioteca da Visão geral: Recharts** para a série mensal. É declarativa e baseada em componentes React, e entrega eixos, tooltip e escala responsiva com pouco código, o que importa porque o foco é o dado, não o desenho. O **ranking** é feito com **botões HTML e CSS**, não com a biblioteca: cada barra é um `<button>` com `aria-pressed`, então é navegável por teclado e legível por leitores de tela, o que um gráfico SVG interativo de biblioteca raramente entrega.
- **D3 + React (tela de cadeia):** o D3 faz só a **matemática** em uma função pura (`src/lib/cadeia-layout.ts`): `d3-scale` converte intensidade em espessura do fio e `d3-shape` gera as curvas. O **React desenha** o `<svg>` a partir do resultado. O D3 nunca toca no DOM: o React continua dono da interface e o layout é testável sem navegador. Usei só esses módulos (e não `d3-sankey`) para ter três colunas fixas, inclusive quando um dos lados está vazio.
- **Estados de interface** nas duas telas: carregando, vazio e erro (com "tentar novamente"). Na Visão geral, os dados antigos ficam esmaecidos enquanto os novos chegam; um pedido anterior é cancelado (`AbortController`) para que uma resposta lenta e velha não sobrescreva a nova.
- **pt-BR:** `Intl` para números, moeda e percentuais; abreviação própria (`US$ 1,2 bi`, `US$ 323 mi`) para ser determinística e testável.
- **Acessibilidade:** cores com contraste ≥ 4,5:1; gráficos dentro de `<figure>` com título e descrição (`aria-labelledby`/`aria-describedby`; a série descreve período e pico); diagrama navegável por teclado (Tab, Enter, Esc) com `aria-label` completo por setor; foco visível; variação positiva/negativa indicada também por texto, não só por cor.
- **Responsividade:** pensado para uso funcional a 1.280 px (conferido visualmente em capturas de 1.367 px e 1.920 px de largura); abaixo de 1.100 px as colunas empilham.

## Trade-offs e limitações conhecidas

- **UFs e anos disponíveis estão fixos no front** (`src/lib/config.ts`). A API valida a cobertura de verdade, mas expor esses metadados exigiria uma rota além das previstas no contrato.
- **Sem ORM:** SQL escrito à mão, para controlar as agregações e explicá-las. Em troca, não há tipagem automática das linhas.
- **Testes de interface usam jsdom** com `fetch` simulado: validam estados e interações, mas não o desenho real do gráfico no navegador. Não há teste ponta a ponta.
- **Diagrama sem `d3-sankey`:** as espessuras comunicam a intensidade, mas o layout não é um Sankey de conservação de fluxo.
- **Lista de empresas sem virtualização** (400 itens renderizam bem; com milhares seria preciso paginar ou virtualizar).

## O que eu faria com mais tempo

- Estado dos filtros na **URL** (visão compartilhável) e **exportação CSV** dos dados de cada gráfico, que são os diferenciais que deixei de fora.
- Teste ponta a ponta com Playwright e auditoria de acessibilidade automatizada (axe).
- Rota de metadados (UFs, anos, setores) para remover as constantes do front.
- Índice de cobertura (`INCLUDE (setor_id, cnpj, valor_usd_fob)`) para varreduras só de índice, e visão materializada se o volume crescesse ordens de grandeza.
- `niveis=2` na cadeia; integração contínua (GitHub Actions com serviço PostgreSQL) rodando `npm test`.

## Priorização

Priorizei, nesta ordem: (1) corretude das regras de agregação, com testes de verdade contra o banco; (2) as duas telas com todos os estados; (3) contrato da API e coleção Postman; (4) acessibilidade e formatação. Os diferenciais ficaram de fora por escolha.

## Uso de ferramentas de IA

Usei o **Claude (Anthropic)**, em conversa de chat, como assistente durante todo o projeto:

- **Para quê:** analisar o enunciado e levantar armadilhas nos dados; propor a arquitetura; escrever o código (migrations, SQL, rotas, componentes, layout D3), os testes e a coleção Postman; rascunhar este README; e me explicar passo a passo os conceitos (SQL, API, Docker, D3).
- **O que eu fiz:** executei tudo na minha máquina, conferi os resultados contra os JSONs, testei as telas no navegador, escrevi consultas SQL por conta própria nos exercícios (contagens, somas, variação) e estudei o código para explicá-lo e alterá-lo sem assistente na apresentação.
- Os números citados neste README foram medidos por execução, não estimados.
