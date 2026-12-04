-- 002_remove_indices_nao_usados.sql
--
-- Medição (pg_stat_user_indexes, depois de executar todas as combinações de filtros
-- da Visão geral): idx_ce_setor e idx_ce_cnpj tiveram 0 usos. As consultas filtram
-- sempre por fluxo + faixa de anos (+ UF), e o índice composto idx_ce_fluxo_ano_uf já
-- é mais seletivo; o filtro de setor é aplicado depois, sobre poucas linhas.
-- Índice não usado só ocupa espaço e encarece escritas (a carga), então removemos.
DROP INDEX IF EXISTS idx_ce_setor;
DROP INDEX IF EXISTS idx_ce_cnpj;
