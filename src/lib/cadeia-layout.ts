import { scaleLinear } from "d3-scale";
import { linkHorizontal } from "d3-shape";
import type { Cadeia } from "./queries/cadeia";

/**
 * COMO O D3 SE ENCAIXA NO REACT (explicado no README):
 *   - O D3 faz a MATEMÁTICA: escalas (d3-scale) e curvas (d3-shape).
 *   - O React faz o DESENHO: recebe este resultado e renderiza o <svg>.
 * O D3 nunca mexe no DOM; assim o React continua no controle e esta função
 * pode ser testada sem navegador.
 */

export const LARGURA = 720;
export const NO_L = 172; // largura de cada cartão de setor
export const NO_A = 46;  // altura dos cartões laterais
const ESPACO = 14;       // espaço vertical entre cartões
const TOPO = 44;         // faixa para os títulos das colunas
const BASE = 16;
const ESPACO_FIO = 3;    // espaço entre fios empilhados no setor central

export type NoLayout = {
  key: string; // "-1:S03" = setor S03 no papel de fornecedor (um setor pode ter 2 papéis)
  setorId: string;
  nome: string;
  nivel: -1 | 0 | 1;
  quantidadeEmpresas: number;
  intensidade: number | null; // null para o setor central: não se aplica
  tambemNoutroLado: boolean;  // aparece como fornecedor E como comprador
  x: number; y: number; w: number; h: number;
};

export type LinkLayout = {
  key: string;
  sourceKey: string;
  targetKey: string;
  intensidade: number;
  largura: number; // espessura do fio: quanto maior a intensidade, mais grosso
  caminho: string; // atributo "d" do <path> SVG
};

export type Layout = {
  largura: number;
  altura: number;
  nos: NoLayout[];
  links: LinkLayout[];
  titulos: { x: number; titulo: string; sub: string }[];
};

export const chaveNo = (nivel: number, setorId: string) => `${nivel}:${setorId}`;

export function calcularLayout(cadeia: Cadeia): Layout {
  const centroApi = cadeia.nos.find((n) => n.nivel === 0)!;
  const montante = cadeia.nos.filter((n) => n.nivel === -1);
  const jusante = cadeia.nos.filter((n) => n.nivel === 1);

  const intensidadeDe = (origem: string, destino: string) =>
    cadeia.arestas.find((a) => a.origem === origem && a.destino === destino)?.intensidade ?? 0;

  // Escala D3: intensidade (0 a 1) -> espessura do fio (3 a 18 pixels).
  const espessura = scaleLinear().domain([0, 1]).range([3, 18]).clamp(true);

  const fiosMontante = montante.map((n) => ({ no: n, intensidade: intensidadeDe(n.setorId, centroApi.setorId) }));
  const fiosJusante = jusante.map((n) => ({ no: n, intensidade: intensidadeDe(centroApi.setorId, n.setorId) }));

  const somaFios = (fios: { intensidade: number }[]) =>
    fios.reduce((s, f) => s + espessura(f.intensidade), 0) + ESPACO_FIO * Math.max(fios.length - 1, 0);
  const alturaColuna = (n: number) => (n === 0 ? 0 : n * NO_A + (n - 1) * ESPACO);

  // O setor central é alto o bastante para empilhar todos os fios que chegam e saem.
  const alturaCentro = Math.max(96, somaFios(fiosMontante) + 28, somaFios(fiosJusante) + 28);
  const alturaConteudo = Math.max(alturaColuna(montante.length), alturaColuna(jusante.length), alturaCentro);
  const meio = TOPO + alturaConteudo / 2;

  const xEsq = 0;
  const xCentro = (LARGURA - NO_L) / 2;
  const xDir = LARGURA - NO_L;

  const yCentro = meio - alturaCentro / 2;
  const nos: NoLayout[] = [];
  const links: LinkLayout[] = [];

  const caminho = linkHorizontal(); // curva suave (Bézier) de um ponto a outro

  nos.push({
    key: chaveNo(0, centroApi.setorId), setorId: centroApi.setorId, nome: centroApi.nome, nivel: 0,
    quantidadeEmpresas: centroApi.quantidadeEmpresas, intensidade: null, tambemNoutroLado: false,
    x: xCentro, y: yCentro, w: NO_L, h: alturaCentro,
  });
  const chaveCentro = chaveNo(0, centroApi.setorId);

  // Fornecedores à esquerda; compradores à direita. A mesma lógica serve para os dois lados.
  const colocarLado = (fios: typeof fiosMontante, nivel: -1 | 1) => {
    const x = nivel === -1 ? xEsq : xDir;
    const outroLado = nivel === -1 ? jusante : montante;
    const topoColuna = meio - alturaColuna(fios.length) / 2;
    // Ponto onde o primeiro fio toca o setor central (fios centralizados na altura dele).
    let yFio = yCentro + (alturaCentro - somaFios(fios)) / 2;

    fios.forEach(({ no, intensidade }, i) => {
      const y = topoColuna + i * (NO_A + ESPACO);
      const key = chaveNo(nivel, no.setorId);
      nos.push({
        key, setorId: no.setorId, nome: no.nome, nivel, quantidadeEmpresas: no.quantidadeEmpresas, intensidade,
        tambemNoutroLado: outroLado.some((o) => o.setorId === no.setorId),
        x, y, w: NO_L, h: NO_A,
      });

      const largura = espessura(intensidade);
      const yNo = y + NO_A / 2;
      const yNoCentro = yFio + largura / 2;
      yFio += largura + ESPACO_FIO;

      const origem: [number, number] = nivel === -1 ? [x + NO_L, yNo] : [xCentro + NO_L, yNoCentro];
      const destino: [number, number] = nivel === -1 ? [xCentro, yNoCentro] : [x, yNo];
      links.push({
        key: nivel === -1 ? `${key}>${chaveCentro}` : `${chaveCentro}>${key}`,
        sourceKey: nivel === -1 ? key : chaveCentro,
        targetKey: nivel === -1 ? chaveCentro : key,
        intensidade, largura,
        caminho: caminho({ source: origem, target: destino }) ?? "",
      });
    });
  };
  colocarLado(fiosMontante, -1);
  colocarLado(fiosJusante, 1);

  return {
    largura: LARGURA,
    altura: TOPO + alturaConteudo + BASE,
    nos,
    links,
    titulos: [
      { x: xEsq + NO_L / 2, titulo: "A MONTANTE", sub: "fornecem ao setor" },
      { x: xCentro + NO_L / 2, titulo: "SETOR DA EMPRESA", sub: "nível 0" },
      { x: xDir + NO_L / 2, titulo: "A JUSANTE", sub: "compram do setor" },
    ],
  };
}

/** Quais nós e ligações ficam em destaque quando o cursor está sobre `key`. O resto é esmaecido. */
export function destacar(layout: Layout, key: string | null): { nos: Set<string>; links: Set<string> } | null {
  if (key === null) return null;
  const centro = layout.nos.find((n) => n.nivel === 0)!;
  if (key === centro.key) {
    return { nos: new Set(layout.nos.map((n) => n.key)), links: new Set(layout.links.map((l) => l.key)) };
  }
  const links = layout.links.filter((l) => l.sourceKey === key || l.targetKey === key);
  return { nos: new Set([key, centro.key]), links: new Set(links.map((l) => l.key)) };
}

/** Texto para leitores de tela (o desenho em si não é lido). */
export function descreverCadeia(cadeia: Cadeia): string {
  const lista = (nivel: number) =>
    cadeia.nos
      .filter((n) => n.nivel === nivel)
      .map((n) => {
        const a = cadeia.arestas.find((x) => (nivel === -1 ? x.origem === n.setorId : x.destino === n.setorId));
        return `${n.nome} (intensidade ${a ? a.intensidade.toFixed(2).replace(".", ",") : "—"})`;
      })
      .join("; ");
  const centro = cadeia.nos.find((n) => n.nivel === 0)!;
  const mont = lista(-1);
  const jus = lista(1);
  return (
    `Setor da empresa: ${centro.nome}. ` +
    `Fornecedores a montante: ${mont || "nenhum"}. ` +
    `Compradores a jusante: ${jus || "nenhum"}.`
  );
}
