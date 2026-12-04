// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import VisaoGeral from "../src/components/visao-geral/VisaoGeral";
import type { VisaoGeral as Dados } from "../src/lib/queries/visao-geral";

// jsdom não tem ResizeObserver (o Recharts precisa dele para medir o gráfico).
class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: typeof RO }).ResizeObserver = RO;

const resposta: Dados = {
  kpis: { valorTotalUsd: 323_015_047.68, variacaoPeriodoAnteriorPct: 18.346445, quantidadeEmpresas: 84 },
  serieMensal: [
    { periodo: "2024-01", valorUsd: 12_274_425.48 },
    { periodo: "2024-02", valorUsd: 10_005_537.66 },
  ],
  topSetores: [
    { setorId: "S14", nome: "Bebidas", valorUsd: 36_786_466.76, participacaoPct: 11.388 },
    { setorId: "S03", nome: "Siderurgia", valorUsd: 33_883_349.54, participacaoPct: 10.49 },
  ],
};

const ok = (corpo: unknown) => ({ ok: true, status: 200, json: async () => corpo });
const falha = (status: number, corpo: unknown) => ({ ok: false, status, json: async () => corpo });

let fetchMock: ReturnType<typeof vi.fn>;
const ultimaUrl = () => String(fetchMock.mock.calls.at(-1)![0]);

beforeEach(() => {
  fetchMock = vi.fn(async () => ok(resposta));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Tela Visão geral", () => {
  it("mostra carregando e depois os indicadores formatados em pt-BR", async () => {
    render(<VisaoGeral />);
    expect(screen.getByText(/Carregando dados/)).toBeTruthy();
    expect(await screen.findByText("US$ 323 mi")).toBeTruthy();
    expect(screen.getByText(/\+18,35%/)).toBeTruthy();
    expect(screen.getByText("84")).toBeTruthy();
    // filtros iniciais enviados à API (UF vazia = todas = parâmetro omitido)
    expect(ultimaUrl()).toBe("/api/visao-geral?anoInicio=2024&anoFim=2025&fluxo=exportacao");
  });

  it("variação nula aparece como 'Indisponível'", async () => {
    fetchMock.mockResolvedValue(ok({ ...resposta, kpis: { ...resposta.kpis, variacaoPeriodoAnteriorPct: null } }));
    render(<VisaoGeral />);
    expect(await screen.findByText("Indisponível")).toBeTruthy();
  });

  it("mudar a UF refaz a consulta com uf=PR", async () => {
    render(<VisaoGeral />);
    await screen.findByText("US$ 323 mi");
    fireEvent.change(screen.getByLabelText("UF"), { target: { value: "PR" } });
    await waitFor(() => expect(ultimaUrl()).toContain("uf=PR"));
  });

  it("ano inicial maior que o final empurra o final (nunca envia período invertido)", async () => {
    render(<VisaoGeral />);
    await screen.findByText("US$ 323 mi");
    fireEvent.change(screen.getByLabelText("Ano final"), { target: { value: "2022" } });
    await waitFor(() => expect(ultimaUrl()).toContain("anoInicio=2022&anoFim=2022"));
  });

  it("filtro cruzado: clique no setor filtra a série; novo clique desfaz", async () => {
    render(<VisaoGeral />);
    await screen.findByText("US$ 323 mi");
    const botao = screen.getByRole("button", { name: /^1º Bebidas/ });
    expect(botao.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(botao);
    await waitFor(() => expect(ultimaUrl()).toContain("setorId=S14"));
    expect(await screen.findByText(/Série filtrada pelo setor/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^1º Bebidas/ }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: /^1º Bebidas/ })); // segundo clique desfaz
    await waitFor(() => expect(ultimaUrl()).not.toContain("setorId"));
    await waitFor(() => expect(screen.queryByText(/Série filtrada pelo setor/)).toBeNull());
  });

  it("erro da API mostra a mensagem e permite tentar de novo", async () => {
    fetchMock.mockResolvedValueOnce(falha(400, { erro: "UF 'ZZ' não existe na base." }));
    render(<VisaoGeral />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("UF 'ZZ' não existe na base.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText("US$ 323 mi")).toBeTruthy(); // 2ª tentativa funciona
  });

  it("falha de rede também vira mensagem de erro", async () => {
    fetchMock.mockRejectedValueOnce(new Error("Failed to fetch"));
    render(<VisaoGeral />);
    expect(await screen.findByText("Failed to fetch")).toBeTruthy();
  });

  it("resultado vazio mostra mensagem amigável", async () => {
    fetchMock.mockResolvedValue(ok({
      kpis: { valorTotalUsd: 0, variacaoPeriodoAnteriorPct: null, quantidadeEmpresas: 0 },
      serieMensal: [{ periodo: "2024-01", valorUsd: 0 }],
      topSetores: [],
    }));
    render(<VisaoGeral />);
    expect(await screen.findByText(/Nenhuma operação encontrada/)).toBeTruthy();
  });

  it("gráficos têm título e descrição acessíveis", async () => {
    render(<VisaoGeral />);
    await screen.findByText("US$ 323 mi");
    const grupos = screen.getAllByRole("group");
    const serie = grupos.find((g) => g.getAttribute("aria-labelledby") === "serie-titulo")!;
    expect(serie).toBeTruthy();
    expect(document.getElementById("serie-desc")!.textContent).toMatch(/Série de 2 meses/);
    expect(screen.getByRole("heading", { name: "Top 10 setores por valor" })).toBeTruthy();
  });
});
