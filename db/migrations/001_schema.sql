-- =====================================================================
-- 001_schema.sql — cria as tabelas do projeto PIN
--
-- Vocabulário rápido (para quem está começando):
--   PRIMARY KEY  = a "identidade" da linha. Não pode repetir nem ser nula.
--   FOREIGN KEY  = uma coluna que só aceita valores que existem em outra
--                  tabela. É o que impede, por ex., uma empresa apontar
--                  para um setor "S99" que não existe.
--   CHECK        = regra extra (ex.: mês só de 1 a 12).
--   INDEX        = um "índice remissivo" de livro: deixa a busca rápida.
-- =====================================================================

-- ---------------------------------------------------------------------
-- SETOR: os 25 setores de atividade (S01..S25)
-- ---------------------------------------------------------------------
CREATE TABLE setor (
    id    CHAR(3) PRIMARY KEY,           -- 'S07' sempre tem 3 caracteres
    nome  TEXT    NOT NULL,
    grupo TEXT    NOT NULL
);

-- ---------------------------------------------------------------------
-- EMPRESA: as 400 empresas fictícias
-- ---------------------------------------------------------------------
CREATE TABLE empresa (
    -- Guardamos só os 14 dígitos ("99000010000195"). A máscara
    -- ("99.000.010/0001-95") é só apresentação e é montada na API.
    -- Assim a busca por CNPJ não depende de pontos e traços.
    cnpj         CHAR(14) PRIMARY KEY CHECK (cnpj ~ '^[0-9]{14}$'),
    razao_social TEXT     NOT NULL,
    uf           CHAR(2)  NOT NULL,
    setor_id     CHAR(3)  NOT NULL REFERENCES setor (id),
    porte        TEXT     NOT NULL CHECK (porte IN ('Pequeno', 'Médio', 'Grande')),

    -- Truque que explico mais abaixo: permite que a tabela de comércio
    -- exterior "garanta" que uf e setor_id batem com os da empresa.
    CONSTRAINT empresa_cnpj_uf_setor_uk UNIQUE (cnpj, uf, setor_id)
);

-- A tela de cadeia conta "quantas empresas há em cada setor".
CREATE INDEX idx_empresa_setor ON empresa (setor_id);

-- ---------------------------------------------------------------------
-- COMERCIO_EXTERIOR: ~34 mil operações mensais (a tabela "grande")
-- Cada linha = uma empresa, num mês, com um país, em um fluxo.
-- ---------------------------------------------------------------------
CREATE TABLE comercio_exterior (
    ano           SMALLINT      NOT NULL CHECK (ano BETWEEN 2000 AND 2100),
    mes           SMALLINT      NOT NULL CHECK (mes BETWEEN 1 AND 12),
    cnpj          CHAR(14)      NOT NULL,
    uf            CHAR(2)       NOT NULL,
    setor_id      CHAR(3)       NOT NULL,
    pais_parceiro TEXT          NOT NULL,
    fluxo         TEXT          NOT NULL CHECK (fluxo IN ('exportacao', 'importacao')),

    -- NUMERIC(15,2) = número DECIMAL exato com 2 casas (centavos).
    -- NUNCA use float para dinheiro: 0.1 + 0.2 dá 0.30000000000000004.
    valor_usd_fob NUMERIC(15,2) NOT NULL CHECK (valor_usd_fob >= 0),
    peso_kg       INTEGER       NOT NULL CHECK (peso_kg >= 0),

    -- Chave natural: não existem duas linhas com a mesma combinação.
    -- É ela que torna a carga "idempotente" (rodar 2x não duplica).
    PRIMARY KEY (ano, mes, cnpj, pais_parceiro, fluxo),

    -- O JSON repete uf e setor_id (desnormalização, para agregar sem JOIN).
    -- Esta FK composta obriga esses valores a serem IGUAIS aos da empresa,
    -- então a cópia nunca fica inconsistente.
    CONSTRAINT ce_empresa_fk
        FOREIGN KEY (cnpj, uf, setor_id) REFERENCES empresa (cnpj, uf, setor_id),
    CONSTRAINT ce_setor_fk
        FOREIGN KEY (setor_id) REFERENCES setor (id)
);

-- Índices pensados nos filtros da tela Visão geral:
--   sempre filtra fluxo + faixa de anos; às vezes uf; às vezes setor.
-- (A revisão com EXPLAIN ANALYZE vem na etapa da API e pode gerar
--  uma migration 002 se os planos mostrarem que precisa ajustar.)
CREATE INDEX idx_ce_fluxo_ano_uf ON comercio_exterior (fluxo, ano, uf);
CREATE INDEX idx_ce_setor        ON comercio_exterior (setor_id);
CREATE INDEX idx_ce_cnpj         ON comercio_exterior (cnpj);

-- ---------------------------------------------------------------------
-- CADEIA: relações "origem fornece para destino", com intensidade 0..1
-- ---------------------------------------------------------------------
CREATE TABLE cadeia (
    origem_setor_id  CHAR(3)      NOT NULL REFERENCES setor (id),
    destino_setor_id CHAR(3)      NOT NULL REFERENCES setor (id),
    intensidade      NUMERIC(3,2) NOT NULL CHECK (intensidade BETWEEN 0 AND 1),

    -- A relação é identificada pelo par (origem, destino).
    -- Note: S03->S07 e S07->S03 são relações DIFERENTES e ambas válidas.
    PRIMARY KEY (origem_setor_id, destino_setor_id),

    -- Um setor não fornece para si mesmo.
    CHECK (origem_setor_id <> destino_setor_id)
);

-- A PK já acelera "quem o setor X fornece" (começa por origem).
-- Este índice acelera o sentido contrário: "quem fornece para X".
CREATE INDEX idx_cadeia_destino ON cadeia (destino_setor_id);
