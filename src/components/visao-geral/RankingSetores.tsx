"use client";
import type { VisaoGeral } from "../../lib/queries/visao-geral";
import { formatPercent, formatUsdCompact, formatUsdFull } from "../../lib/format";

type Setor = VisaoGeral["topSetores"][number];
type Props = {
  setores: Setor[];
  selecionado: string | null;
  onSelecionar: (setor: Setor) => void;
};

// Cada barra é um <button>: navegável por teclado (Tab/Enter) e anunciada por leitores
// de tela com o estado "pressionado" (aria-pressed) quando o filtro está ativo.
export default function RankingSetores({ setores, selecionado, onSelecionar }: Props) {
  const maximo = Math.max(...setores.map((s) => s.valorUsd), 1);

  return (
    <section className="card" aria-labelledby="rank-titulo" aria-describedby="rank-desc">
      <h2 id="rank-titulo">Top 10 setores por valor</h2>
      <p id="rank-desc" className="muted">
        Participação sobre o total de todos os setores. Clique em um setor para filtrar a série mensal; clique de novo para remover.
      </p>
      <ol className="ranking">
        {setores.map((s, i) => (
          <li key={s.setorId}>
            <button
              type="button"
              className={selecionado === s.setorId ? "linha ativa" : "linha"}
              aria-pressed={selecionado === s.setorId}
              aria-label={`${i + 1}º ${s.nome}: ${formatUsdFull(s.valorUsd)}, ${formatPercent(s.participacaoPct)} do total`}
              onClick={() => onSelecionar(s)}
            >
              <span className="pos" aria-hidden="true">{i + 1}</span>
              <span className="nome" aria-hidden="true">{s.nome}</span>
              <span className="barra" aria-hidden="true"><span style={{ width: `${(s.valorUsd / maximo) * 100}%` }} /></span>
              <span className="valor" aria-hidden="true">{formatUsdCompact(s.valorUsd)}</span>
              <span className="pct" aria-hidden="true">{formatPercent(s.participacaoPct)}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
