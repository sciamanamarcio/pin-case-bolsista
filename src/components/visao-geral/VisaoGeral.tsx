"use client";
import { useEffect, useState } from "react";
import type { VisaoGeral as Dados } from "../../lib/queries/visao-geral";
import Filtros, { type FiltrosState } from "./Filtros";
import Kpis from "./Kpis";
import RankingSetores from "./RankingSetores";
import SerieMensal from "./SerieMensal";

const FILTROS_INICIAIS: FiltrosState = { uf: "", anoInicio: 2024, anoFim: 2025, fluxo: "exportacao" };

export default function VisaoGeral() {
  const [filtros, setFiltros] = useState<FiltrosState>(FILTROS_INICIAIS);
  // Filtro cruzado: guarda id e nome do setor clicado no ranking (ou null).
  const [setor, setSetor] = useState<{ id: string; nome: string } | null>(null);

  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0); // aumenta ao clicar em "Tentar novamente"

  // Roda no primeiro render e SEMPRE que um filtro muda.
  useEffect(() => {
    const controle = new AbortController();
    setCarregando(true);
    setErro(null);

    const qs = new URLSearchParams({
      anoInicio: String(filtros.anoInicio),
      anoFim: String(filtros.anoFim),
      fluxo: filtros.fluxo,
    });
    if (filtros.uf) qs.set("uf", filtros.uf);
    if (setor) qs.set("setorId", setor.id);

    fetch(`/api/visao-geral?${qs}`, { signal: controle.signal })
      .then(async (res) => {
        const corpo = await res.json().catch(() => null);
        if (!res.ok) throw new Error(corpo?.erro ?? `Erro ${res.status} ao consultar a API.`);
        return corpo as Dados;
      })
      .then((d) => { setDados(d); setCarregando(false); })
      .catch((e: Error) => {
        if (e.name === "AbortError") return; // pedido antigo, descartado de propósito
        setErro(e.message);
        setCarregando(false);
      });

    // Se os filtros mudarem antes da resposta chegar, cancela o pedido antigo.
    // Evita que uma resposta lenta e velha sobrescreva a nova.
    return () => controle.abort();
  }, [filtros, setor, tentativa]);

  const vazio = dados !== null && dados.kpis.valorTotalUsd === 0 && dados.topSetores.length === 0;

  return (
    <div>
      <Filtros valor={filtros} onChange={setFiltros} />

      {erro ? (
        <div className="estado erro" role="alert">
          <p><strong>Não foi possível carregar os dados.</strong></p>
          <p>{erro}</p>
          <button type="button" onClick={() => setTentativa((n) => n + 1)}>Tentar novamente</button>
        </div>
      ) : dados === null ? (
        <p className="estado" role="status">Carregando dados…</p>
      ) : (
        // Mantém os dados antigos na tela (esmaecidos) enquanto os novos chegam, sem "piscar".
        <div className={carregando ? "conteudo atualizando" : "conteudo"} aria-busy={carregando}>
          <Kpis kpis={dados.kpis} anoInicio={filtros.anoInicio} anoFim={filtros.anoFim} />

          {vazio ? (
            <p className="estado" role="status">
              Nenhuma operação encontrada para os filtros selecionados. Tente outra UF, outro período ou outro fluxo.
            </p>
          ) : (
            <>
              {setor && (
                <p className="chip" role="status">
                  Série filtrada pelo setor <strong>{setor.nome}</strong>
                  <button type="button" onClick={() => setSetor(null)} aria-label={`Remover filtro do setor ${setor.nome}`}>
                    ✕ Remover
                  </button>
                </p>
              )}
              <div className="grade">
                <SerieMensal serie={dados.serieMensal} setorNome={setor?.nome ?? null} />
                <RankingSetores
                  setores={dados.topSetores}
                  selecionado={setor?.id ?? null}
                  onSelecionar={(s) => setSetor((atual) => (atual?.id === s.setorId ? null : { id: s.setorId, nome: s.nome }))}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
