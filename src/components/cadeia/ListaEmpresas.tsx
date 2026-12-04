"use client";
import { useMemo, useState } from "react";
import { filtrarEmpresas } from "../../lib/busca";
import type { EmpresaItem } from "../../lib/queries/empresas";

type Props = { empresas: EmpresaItem[]; selecionada: string | null; onSelecionar: (cnpj: string) => void };

export default function ListaEmpresas({ empresas, selecionada, onSelecionar }: Props) {
  const [termo, setTermo] = useState("");
  const visiveis = useMemo(() => filtrarEmpresas(empresas, termo), [empresas, termo]);

  return (
    <section className="card lista" aria-labelledby="lista-titulo">
      <h2 id="lista-titulo">Empresas</h2>
      <label htmlFor="busca" className="muted">Buscar por razão social ou CNPJ</label>
      <input id="busca" type="search" value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Ex.: Fictícia 010" />
      <p className="muted" role="status">{visiveis.length} de {empresas.length} empresas</p>

      {visiveis.length === 0 ? (
        <p className="vazio-lista">Nenhuma empresa encontrada para “{termo}”.</p>
      ) : (
        <ul className="empresas">
          {visiveis.map((e) => (
            <li key={e.cnpj}>
              <button type="button" aria-pressed={selecionada === e.cnpj} className={selecionada === e.cnpj ? "item ativa" : "item"} onClick={() => onSelecionar(e.cnpj)}>
                <span className="item-nome">{e.razaoSocial}</span>
                <span className="item-sub">{e.cnpj} · {e.uf} · {e.setorNome}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
