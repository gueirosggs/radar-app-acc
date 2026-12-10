/**
 * Temas da tela 2D e razão de contraste.
 *
 * Razão de contraste: WCAG 2.1, critério 1.4.3 (Contraste mínimo) e definição de "relative luminance"
 * (W3C Recommendation, 2018; https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio). Limiar de referência:
 * 4,5:1 para texto normal (AA); 3:1 para texto grande e elementos gráficos (1.4.11). Conferir edição vigente.
 * A WCAG é referência de acessibilidade web, não norma de console ATC: serve aqui para comparar temas
 * com um número objetivo. Requisitos de cor de console do DECEA/fabricante prevalecem quando existirem.
 *
 * Tema padrão "Sala iluminada" (decisão do idealizador, 08/12/2026): fundo #9B9B9B com texto preto, conforme
 * EUROCONTROL ITWP 2020, p. 56 (torre, ambiente claro) e EEC Report 292 (REFGHMI), §4.5.2/§4.6.2.4; estados em
 * caixa (handoff, cautela, alerta) com piscar a 2 Hz (FAA HF-STD-010A / AM-18/18). Ver
 * docs/estudo_ihm_desempenho_pseudopiloto.md, seção 2. Conferir edição vigente.
 *
 * Os temas "STARS" e "SAGITARIO" são INSPIRADOS na aparência geral (fundo preto / fundo cinza);
 * as cores não foram tiradas de especificação oficial de nenhum dos dois sistemas.
 */
export interface Tema {
  nome: string;
  fundo: string; mapa: string; costa: string; volume: Record<string, string>;
  rotulo: string;          // aeronave da posição (destaque)
  esmaecido: string;       // demais aeronaves
  alerta: string;          // STCA perda
  previsto: string;        // STCA previsto / esteira
  selecao: string;         // anel laranja da selecionada (prompt principal)
  regua: string; aneis: string;
  /** Procedimentos desenhados (Point Merge): ≥ 3:1 sobre o fundo (WCAG 2.1, 1.4.11, contraste não textual; conferir edição vigente). Sem ele, usa esmaecido. */
  procedimento?: string;
  /**
   * Caixas de estado atrás do indicativo (opcional). Quando existem, o estado é dado pela caixa e o texto
   * fica na cor da caixa ("texto"); sem caixas, o estado é dado pela cor do texto (alerta/previsto).
   */
  caixas?: Partial<Record<EstadoCaixa, Caixa>>;
}
/** alerta: STCA perda ("CA"); cautela: STCA previsto e esteira; hoEntrada: oferta de handoff recebida; hoSaida: handoff oferecido / transferido. */
export type EstadoCaixa = 'alerta' | 'cautela' | 'hoEntrada' | 'hoSaida';
export interface Caixa { fundo: string; texto: string; pisca: boolean }
/** Piscar a 2 Hz (FAA HF-STD-010A, §5.2 — 2 a 4 Hz para alarme; conferir edição vigente): 250 ms aceso, 250 ms apagado. */
export const PISCA_HZ = 2;
export const piscaAceso = (tMs: number) => Math.floor(tMs * PISCA_HZ * 2 / 1000) % 2 === 0;

export const TEMAS: Record<string, Tema> = {
  iluminada: {
    nome: 'Sala iluminada (padrão)', fundo: '#9b9b9b', mapa: '#7a7a7a', costa: '#1f3f5c',
    // volumes: só segmentação (não é leitura) — tons escuros de matizes diferentes, ≈ 2,8–3,6:1
    volume: { 'APP-SP': '#2f5a3c', 'APP-RJ': '#2f5260', 'ACC-CW': '#4a3a66', 'ACC-BS': '#5a5420' },
    rotulo: '#000000', esmaecido: '#404040', alerta: '#6b0000', previsto: '#000000', selecao: '#7a3300',
    regua: '#003f6b', aneis: '#8a8a8a', procedimento: '#6e1a52',
    caixas: {
      alerta: { fundo: '#c00000', texto: '#ffffff', pisca: true },     // 6,5:1
      cautela: { fundo: '#ffe61f', texto: '#000000', pisca: false },   // 16,6:1
      hoEntrada: { fundo: '#ffffff', texto: '#000000', pisca: true },  // 21:1
      hoSaida: { fundo: '#b89c47', texto: '#000000', pisca: false },   // 7,9:1
    },
  },
  stars: {
    nome: 'STARS (inspirado)', fundo: '#000000', mapa: '#4a4f55', costa: '#3a6a8c',
    volume: { 'APP-SP': '#3d6b4f', 'APP-RJ': '#3d5f6b', 'ACC-CW': '#5a4f6e', 'ACC-BS': '#5c5c3a' },
    rotulo: '#ffffff', esmaecido: '#4f9a4f', alerta: '#ff3b30', previsto: '#ffd60a', selecao: '#ff8c00',
    regua: '#00d0ff', aneis: '#2c3136', procedimento: '#ff6ad5',
  },
  sagitario: {
    nome: 'SAGITARIO cinza (inspirado)', fundo: '#4a4f54', mapa: '#7d858c', costa: '#9bb3c4',
    volume: { 'APP-SP': '#6f8f78', 'APP-RJ': '#6f8a92', 'ACC-CW': '#857c96', 'ACC-BS': '#8c8a6a' },
    rotulo: '#ffffff', esmaecido: '#b9c0c6', alerta: '#ffb0a6', previsto: '#ffe14d', selecao: '#ffb347',
    regua: '#7fe3ff', aneis: '#5b6167', procedimento: '#ffa6e0',
  },
};
/** Ponto de partida do tema personalizado (o operador troca fundo, rótulo e esmaecido). */
export const temaPersonalizado = (base: Tema, fundo: string, rotulo: string, esmaecido: string): Tema =>
  ({ ...base, nome: 'Personalizado', fundo, rotulo, esmaecido });

// ---------- contraste (WCAG 2.1) ----------
export function hexRgb(h: string): [number, number, number] {
  const s = h.replace('#', ''), f = s.length === 3 ? s.split('').map(c => c + c).join('') : s;
  return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16)) as [number, number, number];
}
/** Luminância relativa: canal sRGB c/255 → c ≤ 0,04045 ? c/12,92 : ((c+0,055)/1,055)^2,4; L = 0,2126R + 0,7152G + 0,0722B. */
export function luminancia(h: string): number {
  const [r, g, b] = hexRgb(h).map(v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** (L1 + 0,05) / (L2 + 0,05), L1 a mais clara. Vai de 1:1 a 21:1. */
export function razaoContraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
export type Avaliacao = 'AA' | 'grande' | 'insuficiente';
export const avaliar = (r: number): Avaliacao => (r >= 4.5 ? 'AA' : r >= 3 ? 'grande' : 'insuficiente');

/** Contraste de cada item de leitura contra o fundo; caixas de estado: texto contra a caixa. */
export function relatorioContraste(t: Tema) {
  const itens = (['rotulo', 'esmaecido', 'alerta', 'previsto', 'selecao'] as const).map(k => {
    const r = razaoContraste(t[k], t.fundo);
    return { item: k as string, cor: t[k], razao: r, avaliacao: avaliar(r) };
  });
  for (const [k, c] of Object.entries(t.caixas ?? {})) {
    const r = razaoContraste(c!.texto, c!.fundo);
    itens.push({ item: `caixa ${k}`, cor: c!.fundo, razao: r, avaliacao: avaliar(r) });
  }
  return itens;
}
