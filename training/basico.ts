/**
 * Bloco básico ATM002 — valores estimados (módulo de avaliação, seção 3, Bloco A; ICEA ATM002 unidade 2.2).
 * Gera itens reproduzíveis (semente) e classifica a resposta do aluno em N1/N2/N3 pelos limiares do curso.
 *
 * Limiares: ICEA, Manual do Instrutor ATM002 (2015) e Manual do Aluno (2021) — docs/atm002_atm015.md §3.1.
 * Conferir edição vigente. É EVIDÊNCIA formativa: não reprova sozinho (módulo, seção 0).
 *
 * Coordenadas em NM, origem no centro da tela, y para o norte MAGNÉTICO (a tela do exercício é norte
 * magnético em cima; toda proa e rumo deste bloco são magnéticos).
 */
import { difAngular, distancia, norm360, rad, rumo } from '../core/geo';

export type NivelN = 'N1' | 'N2' | 'N3' | 'NO';
export type TipoItem = 'proa' | 'distancia' | 'rumo' | 'velocidade' | 'eto' | 'mapa';

export const NOMES_TIPO: Record<TipoItem, string> = {
  proa: 'A1 Proa estimada', distancia: 'A2 Distância estimada', rumo: 'A3 Rumo de aerovia',
  velocidade: 'Velocidade estimada', eto: 'ETO (tempo até o fixo)', mapa: 'A4 Vídeo-mapa mental',
};
export const UNIDADE: Record<TipoItem, string> = { proa: '°M', distancia: 'NM', rumo: '°M', velocidade: 'kt', eto: 'min', mapa: 'NM' };
/** Item correspondente na ficha "ATM002 — valores estimados e vetoração" (training/fichas.ts). */
export const ITEM_FICHA: Record<TipoItem, string | null> = {
  proa: 'proa', distancia: 'dist', rumo: 'proa', velocidade: 'vel', eto: 'eto', mapa: null,
};

/** Parâmetros do bloco (catalogados em docs/manual_tecnico.md). */
export const BASICO = {
  raioTelaNm: 60,          // alcance da tela do exercício; anéis a cada 10 NM
  aneisNm: 10,
  historicoS: 30,          // intervalo entre os pontos de histórico (item de velocidade)
  pontosHistorico: 5,
  estudoMapaS: 20,         // tempo de estudo do vídeo-mapa antes de esconder (A4)
  fixosMapa: 6,
};

// ---------- classificação (ATM002 §3.1) ----------
/** Proa e rumo: erro absoluto < 5° N1; 5–10° N2; ≥ 10° N3. */
export const nivelAngulo = (erroGraus: number): NivelN => { const e = Math.abs(erroGraus); return e < 5 ? 'N1' : e < 10 ? 'N2' : 'N3'; };
/** Distância: até 15 NM → < 2 / 2–4 / ≥ 4 NM; acima de 15 NM → < 3 / 3–6 / ≥ 6 NM. */
export function nivelDistancia(realNm: number, erroNm: number): NivelN {
  const e = Math.abs(erroNm), [a, b] = realNm <= 15 ? [2, 4] : [3, 6];
  return e < a ? 'N1' : e < b ? 'N2' : 'N3';
}
/** Velocidade: erro ≤ 10% N1; 10–20% N2; > 20% N3. */
export const nivelVelocidade = (realKt: number, erroKt: number): NivelN => {
  const p = Math.abs(erroKt) / realKt * 100; return p <= 10 ? 'N1' : p <= 20 ? 'N2' : 'N3';
};
/**
 * ETO: < 1 min N1; 1–2 min N2; ≥ 3 min N3. O manual deixa 2–3 min sem faixa: classificado N2 com o aviso
 * `semFaixa` — o instrutor decide.
 */
export function nivelEto(erroMin: number): { nivel: NivelN; semFaixa: boolean } {
  const e = Math.abs(erroMin);
  if (e < 1) return { nivel: 'N1', semFaixa: false };
  if (e < 2) return { nivel: 'N2', semFaixa: false };
  if (e < 3) return { nivel: 'N2', semFaixa: true };
  return { nivel: 'N3', semFaixa: false };
}
/** Ângulo de curva de uma instrução de vetoração (A5): < 30° N1; 30–45° N2; > 45° N3. */
export const nivelCurva = (graus: number): NivelN => { const g = Math.abs(graus); return g < 30 ? 'N1' : g <= 45 ? 'N2' : 'N3'; };

// ---------- itens ----------
export interface Ponto { x: number; y: number }
export interface Item {
  tipo: TipoItem; n: number;
  /** Alvos (posição, proa, velocidade) desenhados na tela. */
  alvos: { x: number; y: number; proa: number; gsKt: number; rotulo: string }[];
  /** Fixos desenhados (A3: extremos da aerovia sem rótulo; ETO e A4: fixos com nome). */
  fixos: { x: number; y: number; nome: string }[];
  pergunta: string;
  real: number;            // valor verdadeiro (A4: nome do fixo pedido em `alvoMapa`)
  alvoMapa?: string;
}
export interface Resposta { item: Item; valor: number; erro: number; nivel: NivelN; semFaixa?: boolean; tS: number }

/** Gerador pseudoaleatório reproduzível (mulberry32): mesma semente → mesmos itens para toda a turma. */
export function rng(semente: number) {
  let a = semente >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const NOMES_FIXOS = ['ALFA', 'BRAVO', 'DELTA', 'ECHO', 'GOLFE', 'HOTEL', 'KILO', 'LIMA', 'OSCAR', 'TANGO', 'VICTOR', 'ZULU'];

/** Ponto dentro da tela, entre rMin e rMax NM do centro. */
function ponto(r: () => number, rMin: number, rMax: number): Ponto {
  const ang = r() * 360, d = rMin + r() * (rMax - rMin);
  return { x: d * Math.sin(rad(ang)), y: d * Math.cos(rad(ang)) };
}
const inteiro = (r: () => number, a: number, b: number) => a + Math.floor(r() * (b - a + 1));

/** Itens de um tipo. Fictícios: indicativos, fixos e geometria não são reais. */
export function gerarItens(tipo: TipoItem, quantidade: number, semente: number): Item[] {
  const r = rng(semente * 7919 + tipo.length * 104729);
  const R = BASICO.raioTelaNm;
  const itens: Item[] = [];
  for (let n = 1; n <= quantidade; n++) {
    if (tipo === 'proa') {
      const p = ponto(r, 5, R - 12), proa = inteiro(r, 0, 359);
      itens.push({ tipo, n, alvos: [{ ...p, proa, gsKt: 250, rotulo: 'AAA' }], fixos: [], pergunta: 'Qual a proa magnética do alvo?', real: proa });
    } else if (tipo === 'distancia') {
      // metade até 15 NM, metade acima: as duas faixas do ATM002
      const curta = n % 2 === 1, d = curta ? 3 + r() * 12 : 16 + r() * 39;
      const a = ponto(r, 0, R - d - 2), ang = r() * 360;
      const b = { x: a.x + d * Math.sin(rad(ang)), y: a.y + d * Math.cos(rad(ang)) };
      if (Math.hypot(b.x, b.y) > R - 2) { b.x = a.x - d * Math.sin(rad(ang)); b.y = a.y - d * Math.cos(rad(ang)); }
      itens.push({ tipo, n, alvos: [{ ...a, proa: 0, gsKt: 0, rotulo: 'A' }, { ...b, proa: 0, gsKt: 0, rotulo: 'B' }], fixos: [],
        pergunta: 'Qual a distância entre A e B (NM)?', real: distancia(a.x, a.y, b.x, b.y) });
    } else if (tipo === 'rumo') {
      const a = ponto(r, 10, R - 5), b = ponto(r, 10, R - 5);
      if (distancia(a.x, a.y, b.x, b.y) < 30) { b.x = -a.x; b.y = -a.y; }
      itens.push({ tipo, n, alvos: [], fixos: [{ ...a, nome: '' }, { ...b, nome: '' }],
        pergunta: 'Qual o rumo magnético da aerovia, no sentido da seta?', real: Math.round(rumo(a.x, a.y, b.x, b.y)) % 360 });
    } else if (tipo === 'velocidade') {
      const p = ponto(r, 5, R - 20), proa = inteiro(r, 0, 359), gs = 10 * inteiro(r, 14, 48);
      itens.push({ tipo, n, alvos: [{ ...p, proa, gsKt: gs, rotulo: 'AAA' }], fixos: [],
        pergunta: `Qual a velocidade no solo (kt)? Histórico a cada ${BASICO.historicoS} s.`, real: gs });
    } else if (tipo === 'eto') {
      const p = ponto(r, 5, R - 25), proa = inteiro(r, 0, 359), gs = 10 * inteiro(r, 18, 46), d = 8 + r() * 32;
      const fixo = { x: p.x + d * Math.sin(rad(proa)), y: p.y + d * Math.cos(rad(proa)), nome: NOMES_FIXOS[inteiro(r, 0, NOMES_FIXOS.length - 1)] };
      itens.push({ tipo, n, alvos: [{ ...p, proa, gsKt: gs, rotulo: 'AAA' }], fixos: [fixo],
        pergunta: `Em quantos minutos o alvo (${gs} kt) passa ${fixo.nome}?`, real: d / gs * 60 });
    } else {
      // A4: o mesmo mapa para todos os itens da sessão; cada item pede um fixo
      if (n === 1) {
        const nomes = [...NOMES_FIXOS].sort(() => r() - 0.5).slice(0, BASICO.fixosMapa);
        const fixos = nomes.map(nome => ({ ...ponto(r, 8, R - 6), nome }));
        for (let k = 1; k <= quantidade; k++) {
          const f = fixos[(k - 1) % fixos.length];
          itens.push({ tipo, n: k, alvos: [], fixos, pergunta: `Clique onde fica ${f.nome}.`, real: 0, alvoMapa: f.nome });
        }
      }
    }
  }
  return itens;
}

/** Corrige uma resposta. Mapa (A4): `valor` = erro já medido em NM (distância do clique ao fixo); sem nível ATM002. */
export function corrigir(item: Item, valor: number, tS = 0): Resposta {
  switch (item.tipo) {
    case 'proa': case 'rumo': { const e = difAngular(item.real, norm360(valor)); return { item, valor, erro: e, nivel: nivelAngulo(e), tS }; }
    case 'distancia': { const e = valor - item.real; return { item, valor, erro: e, nivel: nivelDistancia(item.real, e), tS }; }
    case 'velocidade': { const e = valor - item.real; return { item, valor, erro: e, nivel: nivelVelocidade(item.real, e), tS }; }
    case 'eto': { const e = valor - item.real; const c = nivelEto(e); return { item, valor, erro: e, nivel: c.nivel, semFaixa: c.semFaixa, tS }; }
    case 'mapa': return { item, valor, erro: valor, nivel: 'NO', tS };
  }
}

export interface ResumoTipo { tipo: TipoItem; itens: number; n1: number; n2: number; n3: number; erroMedioAbs: number }
export interface ResumoSessao { porTipo: ResumoTipo[]; n3Total: number; objetivoNaoAtingidoIndicativo: boolean }

/** Resumo da sessão. "4 ou mais N3" = objetivo não atingido nos exercícios 0044/0045 — indicativo; decide o instrutor. */
export function resumir(rs: Resposta[]): ResumoSessao {
  const tipos = [...new Set(rs.map(r => r.item.tipo))];
  const porTipo = tipos.map(tipo => {
    const x = rs.filter(r => r.item.tipo === tipo);
    return { tipo, itens: x.length, n1: x.filter(r => r.nivel === 'N1').length, n2: x.filter(r => r.nivel === 'N2').length,
      n3: x.filter(r => r.nivel === 'N3').length, erroMedioAbs: x.reduce((s, r) => s + Math.abs(r.erro), 0) / x.length };
  });
  const n3Total = porTipo.reduce((s, t) => s + t.n3, 0);
  return { porTipo, n3Total, objetivoNaoAtingidoIndicativo: n3Total >= 4 };
}

/** Evidências para a ficha eletrônica (mesmo formato do simulador): contagens + linhas de resumo. Sem dado pessoal. */
export function evidenciasBasico(rs: Resposta[], duracaoS: number, semente: number) {
  const s = resumir(rs), contagem: Record<string, number> = {};
  const fmt = (v: number) => v.toFixed(1).replace('.', ',');
  const resumo: [string, string][] = s.porTipo.map(t => [NOMES_TIPO[t.tipo],
    `${t.itens} itens · ${t.tipo === 'mapa' ? '' : `N1 ${t.n1} · N2 ${t.n2} · N3 ${t.n3} · `}erro médio ${fmt(t.erroMedioAbs)} ${UNIDADE[t.tipo]}`]);
  for (const t of s.porTipo) { contagem[`${t.tipo}_itens`] = t.itens; if (t.tipo !== 'mapa') contagem[`${t.tipo}_N3`] = t.n3; }
  resumo.push(['N3 na sessão', `${s.n3Total}${s.objetivoNaoAtingidoIndicativo ? ' (4 ou mais: objetivo não atingido — indicativo, decide o instrutor)' : ''}`]);
  return {
    tipo: 'evidencias-radar-app-acc', fonte: `bloco básico ATM002 (basico.html), semente ${semente}, exportado ${new Date().toISOString()}`,
    duracaoS: Math.round(duracaoS), contagem, resumo,
  };
}
