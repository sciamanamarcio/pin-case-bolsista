"use client";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { VisaoGeral } from "../../lib/queries/visao-geral";
import { formatUsdCompact, formatUsdFull, mesCurto, mesLongo } from "../../lib/format";

type Props = { serie: VisaoGeral["serieMensal"]; setorNome: string | null };

export default function SerieMensal({ serie, setorNome }: Props) {
  const titulo = setorNome ? `Evolução mensal — ${setorNome}` : "Evolução mensal do valor";
  const semDados = serie.every((p) => p.valorUsd === 0);

  // Texto lido por leitores de tela no lugar do desenho do gráfico.
  const maior = serie.reduce((a, b) => (b.valorUsd > a.valorUsd ? b : a), serie[0]);
  const descricao = semDados
    ? "Não há operações nos meses do período para os filtros selecionados."
    : `Série de ${serie.length} meses, de ${mesLongo(serie[0].periodo)} a ${mesLongo(serie[serie.length - 1].periodo)}. ` +
      `O maior valor foi ${formatUsdFull(maior.valorUsd)}, em ${mesLongo(maior.periodo)}.`;

  return (
    <figure className="card" aria-labelledby="serie-titulo" aria-describedby="serie-desc" role="group">
      <figcaption>
        <h2 id="serie-titulo">{titulo}</h2>
        <p id="serie-desc" className="muted">{descricao}</p>
      </figcaption>

      {semDados ? (
        <p className="vazio" role="status">Sem operações neste recorte. Os meses aparecem zerados.</p>
      ) : (
        <div className="grafico" aria-hidden="true">
          <ResponsiveContainer width="100%" height={360}>
            <LineChart data={serie} margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#d0d5dd" />
              <XAxis dataKey="periodo" tickFormatter={mesCurto} minTickGap={28} tick={{ fill: "#344054", fontSize: 12 }} />
              <YAxis tickFormatter={formatUsdCompact} width={84} tick={{ fill: "#344054", fontSize: 12 }} />
              <Tooltip formatter={(v) => [formatUsdFull(Number(v)), "Valor"]} labelFormatter={(l) => mesLongo(String(l))} />
              <Line type="linear" dataKey="valorUsd" stroke="#0b5cad" strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}
