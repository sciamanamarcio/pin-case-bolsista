import type { NoLayout } from "../../lib/cadeia-layout";
import { formatInt, formatIntensidade } from "../../lib/format";

const PAPEL: Record<number, string> = {
  [-1]: "Nível −1 · a montante (fornece ao setor da empresa)",
  0: "Nível 0 · setor da empresa",
  1: "Nível +1 · a jusante (compra do setor da empresa)",
};

export default function PainelSetor({ no, onFechar }: { no: NoLayout | null; onFechar: () => void }) {
  return (
    <aside className="card painel" aria-label="Detalhes do setor" aria-live="polite">
      {no === null ? (
        <>
          <h2>Detalhes do setor</h2>
          <p className="muted">Clique em um setor do diagrama para ver nome, nível, intensidade da relação e quantidade de empresas.</p>
        </>
      ) : (
        <>
          <h2>{no.nome}</h2>
          <dl>
            <dt>Posição</dt>
            <dd>{PAPEL[no.nivel]}</dd>
            <dt>Intensidade da relação</dt>
            <dd>{no.intensidade === null ? "Não se aplica ao setor da empresa" : formatIntensidade(no.intensidade)}</dd>
            <dt>Empresas da base neste setor</dt>
            <dd>{formatInt(no.quantidadeEmpresas)}</dd>
            {no.tambemNoutroLado && (
              <>
                <dt>Observação</dt>
                <dd>Este setor também aparece como {no.nivel === -1 ? "comprador (a jusante)" : "fornecedor (a montante)"}.</dd>
              </>
            )}
          </dl>
          <button type="button" onClick={onFechar}>Fechar detalhes</button>
        </>
      )}
    </aside>
  );
}
