// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Cadeia from "../src/components/cadeia/Cadeia";
import type { Cadeia as CadeiaDados } from "../src/lib/queries/cadeia";
import type { EmpresaItem } from "../src/lib/queries/empresas";

const empresas: EmpresaItem[] = [
  { cnpj: "11.111.111/0001-11", razaoSocial: "Empresa A", uf: "PR", setorId: "S01", setorNome: "Alfa" },
  { cnpj: "22.222.222/0001-22", razaoSocial: "Indústria B", uf: "SC", setorId: "S02", setorNome: "Beta" },
];

const cadeiaA: CadeiaDados = {
  empresa: { cnpj: "11.111.111/0001-11", razaoSocial: "Empresa A", setorId: "S01" },
  nos: [
    { setorId: "S01", nome: "Alfa", nivel: 0, quantidadeEmpresas: 2 },
    { setorId: "S03", nome: "Gama", nivel: -1, quantidadeEmpresas: 1 },
    { setorId: "S02", nome: "Beta", nivel: 1, quantidadeEmpresas: 1 },
    { setorId: "S03", nome: "Gama", nivel: 1, quantidadeEmpresas: 1 },
  ],
  arestas: [
    { origem: "S03", destino: "S01", intensidade: 0.8 },
    { origem: "S01", destino: "S02", intensidade: 0.5 },
    { origem: "S01", destino: "S03", intensidade: 0.3 },
  ],
};
const cadeiaB: CadeiaDados = {
  empresa: { cnpj: "22.222.222/0001-22", razaoSocial: "Indústria B", setorId: "S02" },
  nos: [
    { setorId: "S02", nome: "Beta", nivel: 0, quantidadeEmpresas: 1 },
    { setorId: "S01", nome: "Alfa", nivel: -1, quantidadeEmpresas: 2 },
  ],
  arestas: [{ origem: "S01", destino: "S02", intensidade: 0.5 }],
};

const ok = (corpo: unknown) => ({ ok: true, status: 200, json: async () => corpo });
let fetchMock: ReturnType<typeof vi.fn>;
const urls = () => fetchMock.mock.calls.map((c) => String(c[0]));

beforeEach(() => {
  fetchMock = vi.fn(async (url: string) => {
    if (url.startsWith("/api/empresas")) return ok(empresas);
    if (url.includes("cnpj=11111111000111")) return ok(cadeiaA);
    if (url.includes("cnpj=22222222000122")) return ok(cadeiaB);
    return { ok: false, status: 404, json: async () => ({ erro: "Empresa não encontrada." }) };
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const noSetor = (re: RegExp) => screen.getByRole("button", { name: re });

describe("Tela Cadeia produtiva", () => {
  it("lista as empresas e já carrega a cadeia da primeira (CNPJ enviado só com dígitos)", async () => {
    render(<Cadeia />);
    expect(screen.getByText(/Carregando empresas/)).toBeTruthy();
    expect(await screen.findByText(/Cadeia produtiva do setor Alfa/)).toBeTruthy();
    expect(urls()).toContain("/api/cadeia?cnpj=11111111000111&niveis=1");
    expect(screen.getByText("2 de 2 empresas")).toBeTruthy();
  });

  it("desenha um cartão por setor: o mesmo setor aparece nos dois papéis", async () => {
    render(<Cadeia />);
    await screen.findByText(/Cadeia produtiva do setor Alfa/);
    expect(noSetor(/^Gama, fornecedor/)).toBeTruthy();
    expect(noSetor(/^Gama, comprador/)).toBeTruthy();
    expect(noSetor(/^Gama, fornecedor.*também aparece como comprador/)).toBeTruthy();
    expect(noSetor(/^Alfa, setor da empresa/).getAttribute("aria-label")).not.toMatch(/intensidade/); // não se aplica ao central
  });

  it("busca filtra a lista por razão social (sem acento) e por CNPJ", async () => {
    render(<Cadeia />);
    await screen.findByText(/Cadeia produtiva do setor Alfa/);
    fireEvent.change(screen.getByLabelText(/Buscar por razão social/), { target: { value: "industria" } });
    expect(screen.getByText("1 de 2 empresas")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Buscar por razão social/), { target: { value: "11.111" } });
    expect(screen.getByText("1 de 2 empresas")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Buscar por razão social/), { target: { value: "zzz" } });
    expect(screen.getByText(/Nenhuma empresa encontrada/)).toBeTruthy();
  });

  it("escolher outra empresa busca a nova cadeia e limpa o painel", async () => {
    render(<Cadeia />);
    await screen.findByText(/Cadeia produtiva do setor Alfa/);
    fireEvent.click(noSetor(/^Beta, comprador/));
    expect(screen.getByRole("complementary", { name: "Detalhes do setor" }).textContent).toContain("Beta");

    fireEvent.click(screen.getByRole("button", { name: /Indústria B/ }));
    expect(await screen.findByText(/Cadeia produtiva do setor Beta/)).toBeTruthy();
    expect(urls()).toContain("/api/cadeia?cnpj=22222222000122&niveis=1");
    expect(screen.getByRole("complementary", { name: "Detalhes do setor" }).textContent).toContain("Clique em um setor");
    expect(screen.getByText("Nenhum setor compra")).toBeTruthy(); // setor sem compradores
  });

  it("passar o cursor destaca as ligações do setor e esmaece as demais", async () => {
    const { container } = render(<Cadeia />);
    await screen.findByText(/Cadeia produtiva do setor Alfa/);
    expect(container.querySelectorAll(".esmaecido")).toHaveLength(0);

    fireEvent.mouseEnter(noSetor(/^Beta, comprador/));
    expect(container.querySelectorAll(".fio.realce")).toHaveLength(1);
    expect(container.querySelectorAll(".fio.esmaecido")).toHaveLength(2);
    expect(noSetor(/^Gama, fornecedor/).getAttribute("class")).toContain("esmaecido");

    fireEvent.mouseLeave(noSetor(/^Beta, comprador/));
    expect(container.querySelectorAll(".esmaecido")).toHaveLength(0);
  });

  it("clique abre o painel com nome, nível, intensidade e empresas; novo clique fecha", async () => {
    render(<Cadeia />);
    await screen.findByText(/Cadeia produtiva do setor Alfa/);
    fireEvent.click(noSetor(/^Gama, fornecedor/));
    const painel = screen.getByRole("complementary", { name: "Detalhes do setor" });
    expect(within(painel).getByRole("heading", { name: "Gama" })).toBeTruthy();
    expect(painel.textContent).toContain("a montante");
    expect(painel.textContent).toContain("0,80");
    expect(painel.textContent).toContain("também aparece como comprador");

    fireEvent.click(noSetor(/^Gama, fornecedor/));
    expect(painel.textContent).toContain("Clique em um setor");
  });

  it("painel do setor da empresa diz que a intensidade não se aplica", async () => {
    render(<Cadeia />);
    await screen.findByText(/Cadeia produtiva do setor Alfa/);
    fireEvent.click(noSetor(/^Alfa, setor da empresa/));
    expect(screen.getByRole("complementary", { name: "Detalhes do setor" }).textContent).toContain("Não se aplica");
  });

  it("teclado: Enter seleciona e Escape fecha", async () => {
    render(<Cadeia />);
    await screen.findByText(/Cadeia produtiva do setor Alfa/);
    const no = noSetor(/^Beta, comprador/);
    fireEvent.keyDown(no, { key: "Enter" });
    expect(no.getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(no, { key: "Escape" });
    expect(no.getAttribute("aria-pressed")).toBe("false");
  });

  it("erro ao carregar a cadeia mostra mensagem e permite tentar de novo", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/empresas")) return ok(empresas);
      return { ok: false, status: 500, json: async () => ({ erro: "Erro interno do servidor." }) };
    });
    render(<Cadeia />);
    expect(await screen.findByText("Erro interno do servidor.")).toBeTruthy();
    fetchMock.mockImplementation(async (url: string) => (url.startsWith("/api/empresas") ? ok(empresas) : ok(cadeiaA)));
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText(/Cadeia produtiva do setor Alfa/)).toBeTruthy();
  });

  it("erro ao carregar a lista de empresas mostra alerta com nova tentativa", async () => {
    fetchMock.mockRejectedValueOnce(new Error("Failed to fetch"));
    render(<Cadeia />);
    expect(await screen.findByText("Failed to fetch")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await waitFor(() => expect(screen.getByText("2 de 2 empresas")).toBeTruthy());
  });
});
