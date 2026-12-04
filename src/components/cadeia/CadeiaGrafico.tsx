"use client";
import type { KeyboardEvent } from "react";
import { descreverCadeia, destacar, NO_L, type Layout, type NoLayout } from "../../lib/cadeia-layout";
import { formatIntensidade } from "../../lib/format";
import type { Cadeia } from "../../lib/queries/cadeia";

type Props = {
  cadeia: Cadeia;
  layout: Layout;
  ativo: string | null; // nó sob o cursor ou com foco (destaque temporário)
  selecionado: string | null; // nó clicado (abre o painel lateral)
  onAtivar: (key: string | null) => void;
  onSelecionar: (key: string | null) => void;
};

const truncar = (texto: string, max: number) => (texto.length > max ? `${texto.slice(0, max - 1)}…` : texto);

export default function CadeiaGrafico({ cadeia, layout, ativo, selecionado, onAtivar, onSelecionar }: Props) {
  const foco = destacar(layout, ativo); // null = nada esmaecido
  const semMontante = !layout.nos.some((n) => n.nivel === -1);
  const semJusante = !layout.nos.some((n) => n.nivel === 1);

  const teclado = (e: KeyboardEvent, no: NoLayout) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelecionar(selecionado === no.key ? null : no.key);
    } else if (e.key === "Escape") {
      onSelecionar(null);
    }
  };

  return (
    <figure className="card cadeia-fig" role="group" aria-labelledby="cadeia-titulo" aria-describedby="cadeia-desc">
      <figcaption>
        <h2 id="cadeia-titulo">Cadeia produtiva do setor {cadeia.nos.find((n) => n.nivel === 0)!.nome}</h2>
        <p id="cadeia-desc" className="sr-only">{descreverCadeia(cadeia)}</p>
        <p className="muted">
          Espessura do fio = intensidade da relação. Passe o cursor (ou use Tab) para destacar ligações; clique para ver detalhes.
        </p>
      </figcaption>

      <svg viewBox={`0 0 ${layout.largura} ${layout.altura}`} className="cadeia-svg" role="group" aria-label="Diagrama da cadeia produtiva">
        {layout.titulos.map((t) => (
          <g key={t.titulo}>
            <text x={t.x} y={15} textAnchor="middle" className="col-titulo">{t.titulo}</text>
            <text x={t.x} y={31} textAnchor="middle" className="col-sub">{t.sub}</text>
          </g>
        ))}

        {/* Fios (ligações) */}
        {layout.links.map((l) => (
          <path
            key={l.key}
            d={l.caminho}
            strokeWidth={l.largura}
            className={`fio ${l.sourceKey.startsWith("-1") ? "fio-montante" : "fio-jusante"} ${foco ? (foco.links.has(l.key) ? "realce" : "esmaecido") : ""}`}
            aria-hidden="true"
          />
        ))}

        {/* Mensagens quando um lado não tem setores */}
        {semMontante && (
          <text x={NO_L / 2} y={layout.altura / 2} textAnchor="middle" className="lado-vazio">Nenhum setor fornece</text>
        )}
        {semJusante && (
          <text x={layout.largura - NO_L / 2} y={layout.altura / 2} textAnchor="middle" className="lado-vazio">Nenhum setor compra</text>
        )}

        {/* Setores (cartões) */}
        {layout.nos.map((n) => {
          const papel = n.nivel === -1 ? "fornecedor" : n.nivel === 1 ? "comprador" : "setor da empresa";
          const rotulo =
            `${n.nome}, ${papel}` +
            (n.intensidade !== null ? `, intensidade ${formatIntensidade(n.intensidade)}` : "") +
            (n.tambemNoutroLado ? `, também aparece como ${n.nivel === -1 ? "comprador" : "fornecedor"}` : "") +
            `, ${n.quantidadeEmpresas} empresas na base`;
          const esmaecido = foco ? !foco.nos.has(n.key) : false;
          return (
            <g
              key={n.key}
              transform={`translate(${n.x},${n.y})`}
              className={`no no-${n.nivel === -1 ? "montante" : n.nivel === 1 ? "jusante" : "centro"} ${selecionado === n.key ? "selecionado" : ""} ${esmaecido ? "esmaecido" : ""}`}
              role="button"
              tabIndex={0}
              aria-pressed={selecionado === n.key}
              aria-label={rotulo}
              onMouseEnter={() => onAtivar(n.key)}
              onMouseLeave={() => onAtivar(null)}
              onFocus={() => onAtivar(n.key)}
              onBlur={() => onAtivar(null)}
              onClick={() => onSelecionar(selecionado === n.key ? null : n.key)}
              onKeyDown={(e) => teclado(e, n)}
            >
              <title>{rotulo}</title>
              <rect width={n.w} height={n.h} rx={8} />
              {n.nivel === 0 ? (
                <>
                  <text x={n.w / 2} y={n.h / 2 - 4} textAnchor="middle" className="no-nome">{truncar(n.nome, 24)}</text>
                  <text x={n.w / 2} y={n.h / 2 + 14} textAnchor="middle" className="no-sub">setor da empresa</text>
                </>
              ) : (
                <>
                  <text x={10} y={19} className="no-nome">{truncar(n.nome, 24)}</text>
                  <text x={10} y={36} className="no-sub">intensidade {formatIntensidade(n.intensidade ?? 0)}</text>
                  {n.tambemNoutroLado && <text x={n.w - 10} y={19} textAnchor="end" className="no-duplo" aria-hidden="true">⇄</text>}
                </>
              )}
            </g>
          );
        })}
      </svg>

      <p className="legenda muted">
        <span aria-hidden="true">⇄</span> Setor que aparece também no outro lado da cadeia (é fornecedor e comprador ao mesmo tempo).
      </p>
    </figure>
  );
}
