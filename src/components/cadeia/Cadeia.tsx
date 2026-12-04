"use client";
import { useEffect, useMemo, useState } from "react";
import { calcularLayout } from "../../lib/cadeia-layout";
import type { Cadeia as CadeiaDados } from "../../lib/queries/cadeia";
import type { EmpresaItem } from "../../lib/queries/empresas";
import CadeiaGrafico from "./CadeiaGrafico";
import ListaEmpresas from "./ListaEmpresas";
import PainelSetor from "./PainelSetor";

// Busca um JSON da API; converte erros HTTP e de rede em Error com mensagem legível.
async function buscar<T>(url: string, sinal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal: sinal });
  const corpo = await res.json().catch(() => null);
  if (!res.ok) throw new Error(corpo?.erro ?? `Erro ${res.status} ao consultar a API.`);
  return corpo as T;
}

export default function Cadeia() {
  // ---- lista de empresas (carrega uma vez) ----
  const [empresas, setEmpresas] = useState<EmpresaItem[] | null>(null);
  const [erroEmpresas, setErroEmpresas] = useState<string | null>(null);
  const [tentativaLista, setTentativaLista] = useState(0);

  // ---- cadeia da empresa escolhida ----
  const [cnpj, setCnpj] = useState<string | null>(null);
  const [cadeia, setCadeia] = useState<CadeiaDados | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  // ---- interação com o diagrama ----
  const [ativo, setAtivo] = useState<string | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);

  useEffect(() => {
    setErroEmpresas(null);
    buscar<EmpresaItem[]>("/api/empresas")
      .then((lista) => {
        setEmpresas(lista);
        setCnpj((atual) => atual ?? lista[0]?.cnpj ?? null); // já começa com uma empresa escolhida
      })
      .catch((e: Error) => setErroEmpresas(e.message));
  }, [tentativaLista]);

  useEffect(() => {
    if (!cnpj) return;
    const controle = new AbortController();
    setCarregando(true);
    setErro(null);
    buscar<CadeiaDados>(`/api/cadeia?cnpj=${cnpj.replace(/\D/g, "")}&niveis=1`, controle.signal)
      .then((d) => { setCadeia(d); setCarregando(false); })
      .catch((e: Error) => {
        if (e.name === "AbortError") return;
        setErro(e.message);
        setCarregando(false);
      });
    return () => controle.abort();
  }, [cnpj, tentativa]);

  const layout = useMemo(() => (cadeia ? calcularLayout(cadeia) : null), [cadeia]);
  const noSelecionado = layout?.nos.find((n) => n.key === selecionado) ?? null;
  const semRelacoes = cadeia !== null && cadeia.nos.length === 1;

  const escolher = (novo: string) => {
    setCnpj(novo);
    setSelecionado(null);
    setAtivo(null);
  };

  if (erroEmpresas) {
    return (
      <div className="estado erro" role="alert">
        <p><strong>Não foi possível carregar a lista de empresas.</strong></p>
        <p>{erroEmpresas}</p>
        <button type="button" onClick={() => setTentativaLista((n) => n + 1)}>Tentar novamente</button>
      </div>
    );
  }
  if (empresas === null) return <p className="estado" role="status">Carregando empresas…</p>;

  const empresaAtual = empresas.find((e) => e.cnpj === cnpj);

  return (
    <div className="cadeia-grade">
      <ListaEmpresas empresas={empresas} selecionada={cnpj} onSelecionar={escolher} />

      <div className="cadeia-centro">
        {empresaAtual && (
          <p className="empresa-atual">
            <strong>{empresaAtual.razaoSocial}</strong> · {empresaAtual.cnpj} · {empresaAtual.uf} · setor {empresaAtual.setorNome}
          </p>
        )}
        {erro ? (
          <div className="estado erro" role="alert">
            <p><strong>Não foi possível carregar a cadeia.</strong></p>
            <p>{erro}</p>
            <button type="button" onClick={() => setTentativa((n) => n + 1)}>Tentar novamente</button>
          </div>
        ) : !cadeia || !layout ? (
          <p className="estado" role="status">Carregando cadeia…</p>
        ) : semRelacoes ? (
          <p className="estado" role="status">Este setor não possui relações de fornecimento cadastradas na base.</p>
        ) : (
          <div className={carregando ? "conteudo atualizando" : "conteudo"} aria-busy={carregando}>
            <CadeiaGrafico cadeia={cadeia} layout={layout} ativo={ativo} selecionado={selecionado} onAtivar={setAtivo} onSelecionar={setSelecionado} />
          </div>
        )}
      </div>

      <PainelSetor no={noSelecionado} onFechar={() => setSelecionado(null)} />
    </div>
  );
}
