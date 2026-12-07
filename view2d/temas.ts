/**
 * Temas da tela 2D e razão de contraste.
 *
 * Razão de contraste: WCAG 2.1, critério 1.4.3 (Contraste mínimo) e definição de "relative luminance"
 * (W3C Recommendation, 2018; https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio). Limiar de referência:
 * 4,5:1 para texto normal (AA); 3:1 para texto grande e elementos gráficos (1.4.11). Conferir edição vigente.
 * A WCAG é referência de acessibilidade web, não norma de console ATC: serve aqui para comparar temas
 * com um número objetivo. Requisitos de cor de console do DECEA/fabricante prevalecem quando existirem.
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
}

export const TEMAS: Record<string, Tema> = {
  stars: {
    nome: 'STARS (inspirado)', fundo: '#000000', mapa: '#4a4f55', costa: '#3a6a8c',
    volume: { 'APP-SP': '#3d6b4f', 'APP-RJ': '#3d5f6b', 'ACC-CW': '#5a4f6e', 'ACC-BS': '#5c5c3a' },
    rotulo: '#ffffff', esmaecido: '#4f9a4f', alerta: '#ff3b30', previsto: '#ffd60a', selecao: '#ff8c00',
    regua: '#00d0ff', aneis: '#2c3136',
  },
  sagitario: {
    nome: 'SAGITARIO cinza (inspirado)', fundo: '#4a4f54', mapa: '#7d858c', costa: '#9bb3c4',
    volume: { 'APP-SP': '#6f8f78', 'APP-RJ': '#6f8a92', 'ACC-CW': '#857c96', 'ACC-BS': '#8c8a6a' },
    rotulo: '#ffffff', esmaecido: '#b9c0c6', alerta: '#ffb0a6', previsto: '#ffe14d', selecao: '#ffb347',
    regua: '#7fe3ff', aneis: '#5b6167',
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

export function relatorioContraste(t: Tema) {
  return (['rotulo', 'esmaecido', 'alerta', 'previsto', 'selecao'] as const).map(k => {
    const r = razaoContraste(t[k], t.fundo);
    return { item: k, cor: t[k], razao: r, avaliacao: avaliar(r) };
  });
}
