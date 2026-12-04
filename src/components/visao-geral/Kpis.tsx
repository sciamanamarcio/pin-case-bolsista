import type { VisaoGeral } from "../../lib/queries/visao-geral";
import { formatInt, formatPercent, formatUsdCompact, formatUsdFull } from "../../lib/format";

type Props = { kpis: VisaoGeral["kpis"]; anoInicio: number; anoFim: number };

export default function Kpis({ kpis, anoInicio, anoFim }: Props) {
  // O período anterior tem a mesma duração e termina um ano antes do início.
  const duracao = anoFim - anoInicio + 1;
  const anterior = duracao === 1 ? `${anoInicio - 1}` : `${anoInicio - duracao}–${anoInicio - 1}`;
  const v = kpis.variacaoPeriodoAnteriorPct;

  return (
    <section className="kpis" aria-label="Indicadores do período">
      <article className="kpi">
        <h2>Valor total no período</h2>
        <p className="kpi-valor" title={formatUsdFull(kpis.valorTotalUsd)}>{formatUsdCompact(kpis.valorTotalUsd)}</p>
        <p className="muted">Dólares FOB, {anoInicio === anoFim ? anoInicio : `${anoInicio}–${anoFim}`}</p>
      </article>

      <article className="kpi">
        <h2>Variação vs período anterior</h2>
        {v === null ? (
          <>
            <p className="kpi-valor indisponivel">Indisponível</p>
            <p className="muted">Período anterior ({anterior}) fora da cobertura da base ou sem operações.</p>
          </>
        ) : (
          <>
            <p className={`kpi-valor ${v >= 0 ? "alta" : "queda"}`}>
              <span aria-hidden="true">{v >= 0 ? "▲" : "▼"} </span>
              {formatPercent(v, true)}
              <span className="sr-only">{v >= 0 ? " (alta)" : " (queda)"}</span>
            </p>
            <p className="muted">Comparado a {anterior}</p>
          </>
        )}
      </article>

      <article className="kpi">
        <h2>Empresas com operação</h2>
        <p className="kpi-valor">{formatInt(kpis.quantidadeEmpresas)}</p>
        <p className="muted">No período selecionado</p>
      </article>
    </section>
  );
}
