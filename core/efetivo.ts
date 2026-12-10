/**
 * Efetivo por órgão em função do movimento: posições controle abertas na hora-pico (MCA 100-26, Anexo IV)
 * e posições de apoio ativadas pela ICA 63-33 (conferir edições vigentes). Parâmetros em data/efetivo_orgaos.json.
 * Simplificação: carga repartida por igual entre os setores do órgão (falta movimento e permanência por setor).
 */
import cfg from '../data/efetivo_orgaos.json';
import { DISTRIBUICAO } from './cenario';

export const PARAM_EFETIVO = cfg;
type Tipo = 'APP' | 'ACC';

/** NRef: aeronaves simultâneas que uma posição comporta (MCA 100-26, Anexo IV, 2.1 a e b). */
export function nref(T: number, CT: number): number {
  if (T <= 900) return T / CT;
  const fb = 900 / CT;
  if (fb >= cfg.nref_max) return fb;
  return Math.min(cfg.nref_max, fb + Math.log(T - 840) * (cfg.nref_max - fb) / Math.log(cfg.base_log));
}
/** Capacidade horária de uma posição (CHS = 3600 × NRef / T, Anexo IV, 2.1 e). */
export function capacidadeHoraria(tipo: Tipo): number {
  const p = cfg.tipos[tipo]; return 3600 * nref(p.T, p.CT) / p.T;
}

export interface Efetivo {
  orgao: string; movimentoMes: number; demandaHoraPico: number; ocupacao: number; nref: number; chs: number;
  setoresMax: number; controle: number; assistentes: number; coordenadores: number; supervisores: number; chefes: number;
  npo: number; total: number; saturado: boolean;
}

export function efetivoOrgao(orgao: string, setoresMax: number,
  movimentoMes = DISTRIBUICAO.pesos[orgao as keyof typeof DISTRIBUICAO.pesos] ?? 0): Efetivo {
  const tipo: Tipo = orgao.startsWith('APP') ? 'APP' : 'ACC', p = cfg.tipos[tipo], r = cfg.ica_63_33;
  const demandaHoraPico = (movimentoMes / cfg.dias_mes) * cfg.fator_hora_pico;
  const ocupacao = demandaHoraPico * p.setores_por_voo * p.T / 3600;   // aeronaves simultâneas somando os setores
  const nr = nref(p.T, p.CT), pedidas = Math.ceil(ocupacao / nr);
  const controle = setoresMax > 0 ? Math.min(setoresMax, Math.max(1, pedidas)) : 0;
  const assistentes = controle * cfg.assistente_por_posicao;
  const coordenadores = controle >= r.coordenador_min_posicoes_controle ? Math.ceil(controle / r.coordenador_por_posicoes_controle) : 0;
  const supervisores = controle >= r.supervisor_min_posicoes_controle ? 1 : 0;
  const npo = controle + assistentes + coordenadores;
  const chefes = npo + supervisores >= r.chefe_min_posicoes_operacionais ? 1 : 0;
  return { orgao, movimentoMes, demandaHoraPico, ocupacao, nref: nr, chs: capacidadeHoraria(tipo), setoresMax,
    controle, assistentes, coordenadores, supervisores, chefes, npo, total: npo + supervisores + chefes,
    saturado: pedidas > setoresMax };
}

// ── pessoal com fadiga: composição, rendição no turno, sequência dos turnos e efetivo (ICA 63-33) ──────────────
const F = cfg.fadiga;
const tab = (t: Record<string, number>, c: number) => t[String(c)];

export function classeOrgao(orgao: string, movimentoAnual: number): number {
  const lim = orgao.startsWith('APP') ? F.classe_app : F.classe_acc;
  return lim.find(([m]) => movimentoAnual > m)![1];
}

export interface Composicao { controle: number; assistentes: number; coordenadores: number; supervisores: number; chefe: number; npo: number }
export interface OpcoesComposicao { regioes?: number; pico?: boolean; supervisoresPico?: number; semAssistente?: number; setoresOrgao?: number }
/**
 * Composição por turno. Assistente: 1 por posição controle, menos os setores sem assistente do MOP (proporcional ao
 * que está aberto). Coordenador: 1 por conjunto de 3 até 5 posições controle (MOP APP-SP 4.4.3; ICA 63-33 2.2.2.6.1).
 * Supervisor: só com 3+ posições controle (MOP 4.2.2; ICA 63-33 2.2.2.7.1); no pico, o mínimo do MOP ou 1 por
 * região (ACC); fora do pico, 1. Chefe com 7+ posições operacionais (ICA 63-33 2.2.2.8.1). Conferir edição vigente.
 */
export function composicao(controle: number, o: OpcoesComposicao = {}): Composicao {
  const c = cfg.composicao;
  const semAss = o.semAssistente && o.setoresOrgao ? Math.round(o.semAssistente * Math.min(1, controle / o.setoresOrgao)) : 0;
  const assistentes = Math.max(0, controle * c.assistente_por_controle - semAss);
  const coordenadores = controle >= c.min_controles_coordenador ? Math.ceil(controle / c.controles_por_coordenador) : 0;
  const supPico = Math.max(1, o.supervisoresPico ?? 0, o.regioes ?? 0);
  const supervisores = controle < c.min_controles_supervisor ? 0 : o.pico ? supPico : 1;
  const base = controle + assistentes + coordenadores + supervisores, chefe = base >= c.chefe_min_posicoes_operacionais ? 1 : 0;
  return { controle, assistentes, coordenadores, supervisores, chefe, npo: base + chefe };
}

export function rendicao(rodiziaveis: number, classe: number): number {
  const o = tab(F.tab4_ocupacao_max_h, classe), p = tab(F.tab6_intervalo_h, classe);
  return Math.ceil(Math.round(rodiziaveis * (o + p) / o * 1e6) / 1e6);
}

const temPcrcc = (ini: number, fim: number) => [0, 24].some(d => ini < F.pcrcc[1] + d && fim > F.pcrcc[0] + d);

export interface Turno {
  id: string; ini: number; fim: number; dt: number; pcrcc: boolean; comp: Composicao; sala: number; rendicao: number;
  /** Controles acrescentados para a sala alcançar o mínimo do MOP (0 = a demanda estimada já bastava). */
  ajusteMop?: number;
}
export interface Verificacao { regra: string; valor: string; limite: string; ok: boolean; fonte: string }
export interface Pessoal {
  orgao: string; classe: number; movimentoAnual: number; picoControle: number; turnos: Turno[];
  nmh: number; nmhRendicao: number; base: number; eb: number; eo: number; ebRendicao: number; eoRendicao: number;
  horasMesPorAtco: number; ciclo: string[]; verificacoes: Verificacao[];
}

export function pessoalOrgao(orgao: string, setoresMax: number): Pessoal {
  const ef = efetivoOrgao(orgao, setoresMax);
  const movimentoAnual = ef.movimentoMes * cfg.movimento_anual_fator, classe = classeOrgao(orgao, movimentoAnual);
  const informado = (cfg.posicoes_pico_informadas as Record<string, number>)[orgao] ?? 0;
  const pico = Math.min(setoresMax, Math.max(ef.controle, informado));
  const X = cfg as unknown as { regioes?: Record<string, string[]>; supervisores_pico?: Record<string, number>;
    setores_sem_assistente?: Record<string, number>; turnos_orgao?: Record<string, typeof cfg.turnos>;
    ciclo_orgao?: Record<string, string[]>; minimo_mop?: Record<string, Record<string, number>> };
  const opc = { regioes: (X.regioes?.[orgao] ?? []).length, supervisoresPico: X.supervisores_pico?.[orgao],
    semAssistente: X.setores_sem_assistente?.[orgao], setoresOrgao: setoresMax };
  const turnos: Turno[] = (X.turnos_orgao?.[orgao] ?? cfg.turnos).map(t => {
    const frac = 'fracao_pico' in t ? (t as { fracao_pico: number }).fracao_pico : 1;
    const ctl0 = frac === 1 ? pico : Math.min(setoresMax, Math.max(1, Math.ceil(ef.ocupacao * frac / ef.nref)));
    const montar = (ctl: number) => {
      const comp = composicao(ctl, { ...opc, pico: frac === 1 });
      return { comp, sala: rendicao(comp.controle + comp.assistentes + comp.coordenadores, classe) + comp.supervisores + comp.chefe };
    };
    // piso do MOP (ATCO na sala por período): abre setores até a sala alcançar o mínimo, sem passar do total de setores
    const minimo = X.minimo_mop?.[orgao]?.[t.id] ?? 0;
    let ctl = ctl0, m = montar(ctl);
    while (m.sala < minimo && ctl < setoresMax) m = montar(++ctl);
    const { comp, sala } = m;
    return { id: t.id, ini: t.ini, fim: t.fim, dt: t.fim - t.ini + t.passagem_h, pcrcc: temPcrcc(t.ini, t.fim), comp, sala, rendicao: sala - comp.npo, ajusteMop: ctl - ctl0 };
  });
  const dias = F.dias_mes, base = tab(F.tab10_base_h, classe), fs = F.fator_seguranca;
  const nmh = turnos.reduce((s, t) => s + t.comp.npo * t.dt, 0) * dias;
  const nmhRendicao = turnos.reduce((s, t) => s + t.sala * t.dt, 0) * dias;
  const eb = nmh / base, ebRendicao = nmhRendicao / base;
  const eo = Math.ceil(eb * (1 + fs) - 1e-9), eoRendicao = Math.ceil(ebRendicao * (1 + fs) - 1e-9);
  const ciclo = X.ciclo_orgao?.[orgao] ?? cfg.ciclo, porId = new Map(turnos.map(t => [t.id, t]));
  return { orgao, classe, movimentoAnual, picoControle: pico, turnos, nmh, nmhRendicao, base, eb, eo, ebRendicao, eoRendicao,
    horasMesPorAtco: nmhRendicao / eoRendicao, ciclo, verificacoes: [...verificarCiclo(ciclo, porId, classe, nmhRendicao / eoRendicao),
      ...Object.entries(X.minimo_mop?.[orgao] ?? {}).map(([id, min]) => { const t = porId.get(id); return {
        regra: `Pessoal na sala no turno ${id} × mínimo do MOP`, valor: `${t?.sala ?? 0} no modelo`, limite: `${min} no MOP`,
        ok: (t?.sala ?? 0) >= min, fonte: 'MOP APP-SP 2026/01 10.2.3' }; })] };
}

/** Fadiga na sequência dos turnos: aplica o ciclo de cada ATCO e confere as regras da ICA 63-33. */
export function verificarCiclo(ciclo: string[], turnos: Map<string, Turno>, classe: number, horasMesPorAtco: number): Verificacao[] {
  const v: Verificacao[] = [], n = ciclo.length, rep = 3;           // 3 voltas do ciclo para pegar as viradas
  const blocos: { ini: number; fim: number; pcrcc: boolean; dt: number }[] = [];
  for (let k = 0; k < n * rep; k++) { const t = turnos.get(ciclo[k % n]); if (t) blocos.push({ ini: k * 24 + t.ini - (t.dt - (t.fim - t.ini)), fim: k * 24 + t.fim, pcrcc: t.pcrcc, dt: t.dt }); }
  // duração do turno
  const maxDur = Math.max(...[...turnos.values()].map(t => t.dt)), limDur = Math.min(tab(F.tab2_turno_max_h, classe), [...turnos.values()].some(t => t.pcrcc) ? F.tab2_pcrcc_h : 99);
  v.push({ regra: 'Duração do turno', valor: `${maxDur.toFixed(2)} h`, limite: `≤ ${limDur} h`, ok: maxDur <= limDur, fonte: 'ICA 63-33, Tab. 2' });
  // descanso entre turnos
  let pior = Infinity, ok = true;
  for (let i = 1; i < blocos.length; i++) {
    const d = blocos[i].ini - blocos[i - 1].fim, lim = blocos[i - 1].pcrcc ? F.tab5_pcrcc_h : tab(F.tab5_descanso_h, classe);
    pior = Math.min(pior, d - lim); if (d < lim) ok = false;
  }
  v.push({ regra: 'Não trabalho após o turno', valor: ok ? `+${pior.toFixed(1)} h de margem` : 'violado', limite: `≥ ${tab(F.tab5_descanso_h, classe)} h; ${F.tab5_pcrcc_h} h após turno no PCRCC`, ok, fonte: 'ICA 63-33, Tab. 5' });
  // dias consecutivos (turno que vira o dia conta os dois)
  const diasTrab = new Set<number>(); blocos.forEach(b => { for (let d = Math.floor(b.ini / 24); d <= Math.floor((b.fim - 1e-9) / 24); d++) diasTrab.add(d); });
  let seq = 0, maxSeq = 0; for (let d = 0; d < n * rep + 1; d++) { seq = diasTrab.has(d) ? seq + 1 : 0; maxSeq = Math.max(maxSeq, seq); }
  v.push({ regra: 'Dias consecutivos de trabalho', valor: String(maxSeq), limite: `≤ ${F.dias_consecutivos_max}`, ok: maxSeq <= F.dias_consecutivos_max, fonte: 'ICA 63-33, 2.5.3.2.2 e 2.5.3.2.3' });
  // folgas no mês
  const folgasCiclo = n * rep + 1 - diasTrab.size, folgasMes = Math.floor(folgasCiclo / (n * rep + 1) * F.dias_mes);
  v.push({ regra: 'Dias de não trabalho no mês', valor: String(folgasMes), limite: `≥ ${F.folgas_min_mes}`, ok: folgasMes >= F.folgas_min_mes, fonte: 'ICA 63-33, 2.5.4.4.1' });
  // horas do ciclo e carga mensal
  const hCiclo = blocos.slice(0, blocos.length / rep).reduce((s, b) => s + b.dt, 0) * F.dias_mes / n;
  const lim3 = tab(F.tab3_mensal_max_h, classe);
  v.push({ regra: 'Horas/mês de um ATCO no ciclo', valor: `${hCiclo.toFixed(1)} h`, limite: `≤ ${lim3} h`, ok: hCiclo <= lim3, fonte: 'ICA 63-33, Tab. 3' });
  v.push({ regra: 'Horas/mês médias pelo efetivo calculado', valor: `${horasMesPorAtco.toFixed(1)} h`, limite: `≤ ${lim3} h`, ok: horasMesPorAtco <= lim3, fonte: 'ICA 63-33, Tab. 3' });
  // no turno: rodízio
  v.push({ regra: 'Ocupação ininterrupta da posição', valor: `${tab(F.tab4_ocupacao_max_h, classe)} h + ${tab(F.tab6_intervalo_h, classe) * 60} min de intervalo`, limite: 'Tab. 4 e Tab. 6', ok: true, fonte: 'ICA 63-33, 2.5.3.4.1 e 2.5.4.2.2 (aplicado na rendição)' });
  return v;
}
