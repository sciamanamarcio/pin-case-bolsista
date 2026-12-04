"use client";
import { ANOS, UFS } from "../../lib/config";

export type Fluxo = "exportacao" | "importacao";
export type FiltrosState = { uf: string; anoInicio: number; anoFim: number; fluxo: Fluxo };

type Props = { valor: FiltrosState; onChange: (novo: FiltrosState) => void };

export default function Filtros({ valor, onChange }: Props) {
  // Se o usuário escolhe um ano inicial maior que o final, ajustamos o outro,
  // para nunca enviar à API um período invertido.
  const mudarInicio = (anoInicio: number) =>
    onChange({ ...valor, anoInicio, anoFim: Math.max(valor.anoFim, anoInicio) });
  const mudarFim = (anoFim: number) =>
    onChange({ ...valor, anoFim, anoInicio: Math.min(valor.anoInicio, anoFim) });

  return (
    <form className="filtros" aria-label="Filtros da visão geral" onSubmit={(e) => e.preventDefault()}>
      <div className="campo">
        <label htmlFor="f-uf">UF</label>
        <select id="f-uf" value={valor.uf} onChange={(e) => onChange({ ...valor, uf: e.target.value })}>
          <option value="">Todas as UFs</option>
          {UFS.map((u) => (
            <option key={u.sigla} value={u.sigla}>{u.sigla} — {u.nome}</option>
          ))}
        </select>
      </div>

      <div className="campo">
        <label htmlFor="f-inicio">Ano inicial</label>
        <select id="f-inicio" value={valor.anoInicio} onChange={(e) => mudarInicio(Number(e.target.value))}>
          {ANOS.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      <div className="campo">
        <label htmlFor="f-fim">Ano final</label>
        <select id="f-fim" value={valor.anoFim} onChange={(e) => mudarFim(Number(e.target.value))}>
          {ANOS.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      <fieldset className="campo fluxo">
        <legend>Fluxo</legend>
        <label>
          <input type="radio" name="fluxo" checked={valor.fluxo === "exportacao"}
            onChange={() => onChange({ ...valor, fluxo: "exportacao" })} /> Exportação
        </label>
        <label>
          <input type="radio" name="fluxo" checked={valor.fluxo === "importacao"}
            onChange={() => onChange({ ...valor, fluxo: "importacao" })} /> Importação
        </label>
      </fieldset>
    </form>
  );
}
