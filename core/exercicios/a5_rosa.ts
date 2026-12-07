/**
 * Exercício A5 — Rosa dos ventos (Bloco A, módulo de avaliação ATCO, seção 3).
 *
 * N aeronaves (4 ou 8) em radiais equidistantes, à mesma distância R do centro, mesmo nível e
 * velocidade, proa = radial + 180°. Sem instrução, todas se encontram no centro.
 * Gate: centrado no prolongamento da radial de entrada, do lado oposto, à mesma distância R,
 * largura 2 × meiaLarguraGate (padrão ±5 NM).
 *
 * Semântica de integração idêntica à referência oficial `tests/ref/rosa_ref.py`
 * (teste de aceite, seção 6). A ordem das operações em cada passo é:
 *   1) curva em direção à proa-alvo, limitada pela razão de curva;
 *   2) avanço na nova proa;
 *   3) gatilhos de instrução (ex.: 2ª proa quando a distância voada ≥ R);
 *   4) verificação do gate (projeção ao longo do curso original);
 * e, depois de mover todas, a menor separação entre qualquer par.
 *
 * Normas (conferir edição vigente — ver data/normas.json):
 * - Separação mínima radar 5 NM ou 3 NM: ICA 100-37 (id "ICA_100_37").
 * - Razão de curva padrão 3°/s: curva padrão (taxa 1), parâmetro configurável do módulo.
 *
 * O resultado é EVIDÊNCIA para o instrutor; não é critério automático de reprovação (seção 0).
 */
import { difAngular, distancia, norm360, rad, rumo } from '../geo';

/** Instrução ATC do exercício. */
export type Instrucao =
  | { tipo: 'curva'; graus: number }        // positivo = direita, negativo = esquerda (relativo à proa atual)
  | { tipo: 'proa'; proa: number }          // proa magnética/verdadeira absoluta (o exercício usa verdadeira)
  | { tipo: 'direto_gate' };                // rumo do ponto atual ao centro do gate, calculado UMA vez

/** Quando uma instrução é aplicada. */
export type Gatilho =
  | { tipo: 'inicio' }
  | { tipo: 'distancia_voada'; nm: number };

export interface InstrucaoProgramada { gatilho: Gatilho; instrucao: Instrucao }

export interface ConfigA5 {
  n: 4 | 8;
  distanciaNm: number;          // R: 30 ou 50 NM
  velocidadeKt: number;         // padrão 250 kt
  razaoCurvaGrausS: number;     // padrão 3°/s
  passoS: number;               // padrão 1 s (mesmo da referência)
  meiaLarguraGateNm: number;    // padrão 5 NM
  minimoSeparacaoNm: number;    // 5 NM (padrão) ou 3 NM — ICA 100-37, conferir edição vigente
  nivelFL: number;              // padrão FL150 (todas no mesmo nível)
}

export const CONFIG_A5_PADRAO: Omit<ConfigA5, 'n' | 'distanciaNm'> = {
  velocidadeKt: 250, razaoCurvaGrausS: 3, passoS: 1, meiaLarguraGateNm: 5, minimoSeparacaoNm: 5, nivelFL: 150,
};

export interface AeronaveA5 {
  id: string; radial: number;
  x: number; y: number; proa: number; proaAlvo: number;
  cursoInicial: number; gx: number; gy: number;
  voadaNm: number; instrucoesRecebidas: number;
  pendentes: InstrucaoProgramada[];
  gate: boolean | null;          // null = ainda não cruzou a linha do gate
  tempoGateS: number | null;
}

export interface ResultadoA5 {
  separacaoMinimaNm: number;
  instanteSeparacaoMinimaS: number;
  parSeparacaoMinima: [string, string];
  noGate: number;                // aeronaves que cruzaram a linha do gate dentro da largura
  total: number;
  perdaSeparacao: boolean;       // separacaoMinimaNm < minimoSeparacaoNm
  sucesso: boolean;              // todas no gate E sem perda de separação (seção 3, A5)
  totalInstrucoes: number;
  classificacaoInstrucoes: 'ideal' | 'aceitavel' | 'abaixo_do_padrao';
  tempoUltimaNoGateS: number | null;
  duracaoS: number;
}

const ROTULOS8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function criarAeronaves(cfg: ConfigA5): AeronaveA5[] {
  const R = cfg.distanciaNm;
  return Array.from({ length: cfg.n }, (_, i) => {
    const radial = (i * 360) / cfg.n;
    const x = R * Math.sin(rad(radial)), y = R * Math.cos(rad(radial));
    const curso = norm360(radial + 180);
    return {
      id: cfg.n === 8 ? ROTULOS8[i] : ROTULOS8[i * 2], radial, x, y, proa: curso, proaAlvo: curso,
      cursoInicial: curso, gx: -x, gy: -y, voadaNm: 0, instrucoesRecebidas: 0,
      pendentes: [], gate: null, tempoGateS: null,
    };
  });
}

function aplicar(a: AeronaveA5, ins: Instrucao): void {
  a.instrucoesRecebidas++;
  if (ins.tipo === 'curva') a.proaAlvo = norm360(a.proa + ins.graus);
  else if (ins.tipo === 'proa') a.proaAlvo = norm360(ins.proa);
  else a.proaAlvo = rumo(a.x, a.y, a.gx, a.gy);
}

/**
 * Procedimento da referência (seção 6): 1ª proa = curso inicial + X°; quando a distância voada
 * iguala a distância inicial (través do centro), direto ao centro do gate. Mesma instrução para todas.
 */
export function procedimentoReferencia(X: number, R: number): InstrucaoProgramada[] {
  return [
    { gatilho: { tipo: 'inicio' }, instrucao: { tipo: 'curva', graus: X } },
    { gatilho: { tipo: 'distancia_voada', nm: R }, instrucao: { tipo: 'direto_gate' } },
  ];
}

export function simularA5(cfg: ConfigA5, plano: (a: AeronaveA5) => InstrucaoProgramada[]): ResultadoA5 {
  const ac = criarAeronaves(cfg);
  for (const a of ac) a.pendentes = plano(a);

  // Instruções de início: na referência a 1ª proa já é o alvo antes do primeiro passo.
  for (const a of ac) {
    for (const p of a.pendentes.filter(p => p.gatilho.tipo === 'inicio')) aplicar(a, p.instrucao);
    a.pendentes = a.pendentes.filter(p => p.gatilho.tipo !== 'inicio');
  }

  const dtH = cfg.passoS / 3600;                       // passo em horas
  const passoCurva = cfg.razaoCurvaGrausS * cfg.passoS; // graus por passo
  const limiteH = (3 * cfg.distanciaNm) / cfg.velocidadeKt; // mesmo limite da referência
  let tH = 0, passos = 0;
  let sepMin = Infinity, tSep = 0, par: [string, string] = ['', ''];

  while (tH < limiteH && ac.some(a => a.gate === null)) {
    passos++;
    for (const a of ac) {
      // 1) curva limitada pela razão de curva
      const d = difAngular(a.proa, a.proaAlvo);
      a.proa = norm360(a.proa + Math.max(-passoCurva, Math.min(passoCurva, d)));
      // 2) avanço
      a.x += cfg.velocidadeKt * dtH * Math.sin(rad(a.proa));
      a.y += cfg.velocidadeKt * dtH * Math.cos(rad(a.proa));
      a.voadaNm += cfg.velocidadeKt * dtH;
      // 3) gatilhos por distância voada
      const prontos = a.pendentes.filter(p => p.gatilho.tipo === 'distancia_voada' && a.voadaNm >= p.gatilho.nm);
      for (const p of prontos) aplicar(a, p.instrucao);
      a.pendentes = a.pendentes.filter(p => !prontos.includes(p));
      // 4) gate: cruzou a linha perpendicular ao curso original que passa pelo centro do gate?
      if (a.gate === null) {
        const ux = Math.sin(rad(a.cursoInicial)), uy = Math.cos(rad(a.cursoInicial));
        const ao = (a.x - a.gx) * ux + (a.y - a.gy) * uy;
        if (ao >= 0) {
          const lat = Math.abs(-(a.x - a.gx) * uy + (a.y - a.gy) * ux);
          a.gate = lat <= cfg.meiaLarguraGateNm;
          a.tempoGateS = passos * cfg.passoS;
        }
      }
    }
    // separação mínima entre qualquer par, depois de mover todas
    for (let i = 0; i < ac.length; i++)
      for (let j = i + 1; j < ac.length; j++) {
        const s = distancia(ac[i].x, ac[i].y, ac[j].x, ac[j].y);
        if (s < sepMin) { sepMin = s; tSep = passos * cfg.passoS; par = [ac[i].id, ac[j].id]; }
      }
    tH += dtH;
  }

  const noGate = ac.filter(a => a.gate).length;
  const totalInstrucoes = ac.reduce((s, a) => s + a.instrucoesRecebidas, 0);
  const porAnv = totalInstrucoes / cfg.n;
  const perda = sepMin < cfg.minimoSeparacaoNm;
  const tempos = ac.map(a => a.tempoGateS).filter((t): t is number => t !== null);
  return {
    separacaoMinimaNm: sepMin, instanteSeparacaoMinimaS: tSep, parSeparacaoMinima: par,
    noGate, total: cfg.n, perdaSeparacao: perda, sucesso: noGate === cfg.n && !perda,
    totalInstrucoes,
    // seção 3: ideal 2/aeronave; aceitável 3/aeronave; acima de 3 = abaixo do padrão
    classificacaoInstrucoes: porAnv <= 2 ? 'ideal' : porAnv <= 3 ? 'aceitavel' : 'abaixo_do_padrao',
    tempoUltimaNoGateS: tempos.length === cfg.n ? Math.max(...tempos) : null,
    duracaoS: passos * cfg.passoS,
  };
}
