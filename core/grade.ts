/**
 * Grade de voos programados (SIROS/ANAC) → cenário por lista (`Roteiro`), com indicativos reais.
 *
 * Mesma lógica do simulador de torre (simulador-twr-mpsa v5.20.0, grade HOTRAN de SBSP): perfil do dia
 * (seg–sex, sábado, domingo; "automático" = dia de hoje), hora de início em hora LOCAL ou UTC e janela em minutos.
 * Decisão do idealizador (11/12/2026): indicativos reais, para o simulador ficar o mais próximo do real.
 *
 * Fonte: ANAC, SIROS API (`api/voos`), voos registrados (Res. ANAC 440/2017), horários em UTC. Gerada por
 * `tools/importar_siros.py` em `data/siros_grade.json`. Não é RPL: o RPL (plano de voo repetitivo, com rota e
 * nível) é do CGNA e exige acesso autenticado; a grade SIROS traz indicativo, equipamento, origem, destino e
 * horários de calço (partida e chegada), não rota nem nível.
 *
 * Hora local da área: UTC−3 (Brasília), sem horário de verão desde o Decreto nº 9.772/2019 — conferir.
 *
 * Como cada voo vira um item (escolhas de projeto, catalogadas no manual técnico):
 *  - partida: entra na decolagem = calço de partida + `taxiOutMin`; saída da SID pelo portão mais próximo da
 *    direção do destino;
 *  - chegada: entra no portão em calço de chegada − `taxiInMin` − tempo portão→pouso medido; portão mais
 *    próximo da direção da origem;
 *  - SBSP↔SBRJ: ponte aérea pelo corredor; outro par dentro da área: partida e, se couber, chegada (ver `gradeParaRoteiro`);
 *  - sobrevoo: reta pelo ponto da ortodrômica mais próximo do centro da área, na hora estimada por
 *    interpolação linear entre decolagem e pouso; nível de cruzeiro pela regra semicircular (rumo magnético).
 */
import { cabeceira, PISTAS_EM_USO, PORTOES_AZ, SAIDAS_AZ, pontoAero, VOLUMES, type Ponto } from './cenario';
import { dentroPoligono } from './airspace';
import { difAngular, norm360, paraMagnetico, rumo, DECLINACAO_W_PADRAO } from './geo';
import { PROJ_CRCEA_SE, paraNM } from './projection';
import type { ItemRoteiro, Roteiro } from './roteiro';

export type Classe = 'A' | 'D' | 'AD' | 'S';
/** [indicativo, equipamento, origem, destino, partida (min UTC desde 00:00 do dia de referência), chegada, classe] */
export type VooGrade = [string, string, string, string, number, number, Classe];
export interface DiaGrade { ref: string; rotulo: string; voos: VooGrade[] }
export interface Grade {
  fonte: string; coords: string;
  dias: Record<string, DiaGrade>;
  /** ICAO → [lat, lon] ou [lat, lon, 1] quando aproximado pela região ICAO (só direção). */
  aerodromos: Record<string, number[]>;
}
export type PerfilDia = 'UTIL' | 'SAB' | 'DOM';
export const NOME_PERFIL: Record<PerfilDia, string> = { UTIL: 'Segunda a sexta', SAB: 'Sábado', DOM: 'Domingo' };

/** Fuso da hora local da área (h). Brasília, UTC−3, sem horário de verão (Decreto nº 9.772/2019) — conferir. */
export const FUSO_LOCAL_H = -3;

export interface OpcoesGrade {
  perfil: PerfilDia | 'AUTO';
  /** Início da janela em minutos desde 00:00 UTC do dia (0–1439). */
  inicioMinUtc: number;
  duracaoMin: number;
  /** Calço → decolagem (min). Escolha de projeto (o SIROS dá o calço). */
  taxiOutMin: number;
  /** Pouso → calço (min). Mesmo padrão do simulador de torre (v5.20.0). */
  taxiInMin: number;
  /** Portão → pouso (min). null = tabela medida por aeródromo (`PORTAO_POUSO_MIN`). */
  portaoPousoMin: number | null;
  /** Antecedência da entrada do sobrevoo antes do ponto mais próximo do centro (min). */
  sobrevooAntesMin: number;
}
/**
 * Espaçamento mínimo na entrada (min), por aeródromo e sentido: partidas sucessivas (fila de decolagem) e
 * chegadas pelo mesmo portão. 2 min = separação por tempo entre partidas na mesma trajetória (ICAO Doc 4444,
 * cap. 5, partidas — conferir edição vigente e a ICA 100-37). Quem não cabe atrasa (fica registrado no atraso).
 */
export const ESPACAMENTO_MIN = { partida: 2, chegadaPortao: 2 };

export const OPCOES_GRADE_PADRAO: OpcoesGrade = {
  perfil: 'AUTO', inicioMinUtc: 10 * 60, duracaoMin: 60, taxiOutMin: 15, taxiInMin: 5, portaoPousoMin: null, sobrevooAntesMin: 15,
};

/**
 * Tempo do portão de entrada ao pouso (min), MEDIDO no motor (mediana, seg 10–11:30 UTC, seed 1;
 * tests/ref/bench_grade_siros.txt). SBGR é maior pelo Point Merge. Muda se a rota de chegada mudar: medir de novo.
 */
export const PORTAO_POUSO_MIN: Record<string, number> = { SBGR: 19, SBSP: 16, SBKP: 14, SBRJ: 15, SBGL: 14 };

/** Perfil do dia: AUTO = dia da semana de `agora` na hora local (dom → DOM, sáb → SAB, demais → UTIL). */
export function perfilDoDia(p: PerfilDia | 'AUTO', agora = new Date()): PerfilDia {
  if (p !== 'AUTO') return p;
  const d = new Date(agora.getTime() + FUSO_LOCAL_H * 3600e3).getUTCDay();
  return d === 0 ? 'DOM' : d === 6 ? 'SAB' : 'UTIL';
}
export const localParaUtc = (minLocal: number) => ((minLocal - FUSO_LOCAL_H * 60) % 1440 + 1440) % 1440;
export const utcParaLocal = (minUtc: number) => ((minUtc + FUSO_LOCAL_H * 60) % 1440 + 1440) % 1440;
export const hhmm = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

const ponto = (g: Grade, icao: string): Ponto | null => {
  if (PISTAS_EM_USO[icao]) return pontoAero(icao);
  const c = g.aerodromos[icao]; return c ? paraNM(PROJ_CRCEA_SE, c[0], c[1]) : null;
};
/** Índice do portão (chegada) ou da saída (partida) cujo azimute absoluto fica mais perto de `az`. */
function maisProximo(icao: string, az: number, chegada: boolean): number {
  const t = cabeceira(icao, PISTAS_EM_USO[icao]);
  const azs = chegada ? PORTOES_AZ.map(a => norm360(t.rumo + 180 + a)) : SAIDAS_AZ.map(a => norm360(t.rumo + a));
  let k = 0; azs.forEach((a, i) => { if (Math.abs(difAngular(a, az)) < Math.abs(difAngular(azs[k], az))) k = i; });
  return k;
}

/** Linha da tabela de pré-visualização (horários do evento na área: decolagem, portão ou cruzamento). */
export interface LinhaGrade { ind: string; eq: string; mov: 'ARR' | 'DEP' | 'PTE' | 'SOB'; outro: string; minUtc: number; entraS: number }

/**
 * Converte a janela da grade em roteiro. Itens com hora de entrada antes do início ficam fora (a área começa
 * vazia: use um início 20–30 min antes do período de interesse para "aquecer").
 */
export function gradeParaRoteiro(g: Grade, op: Partial<OpcoesGrade> = {}, agora = new Date()): { roteiro: Roteiro; linhas: LinhaGrade[]; perfil: PerfilDia; avisos: string[] } {
  const o = { ...OPCOES_GRADE_PADRAO, ...op }, perfil = perfilDoDia(o.perfil, agora), dia = g.dias[perfil] ?? g.dias.UTIL;
  const avisos: string[] = [], itens: ItemRoteiro[] = [], linhas: LinhaGrade[] = [], usados = new Set<string>();
  // a grade é de um dia (minutos podem passar de 1440); a janela pode atravessar a meia-noite
  const janela = (m: number) => { const d = ((m - o.inicioMinUtc) % 1440 + 1440) % 1440; return d; };
  // fila por aeródromo (partidas) e por portão (chegadas): espaçamento mínimo na entrada
  const ultimo = new Map<string, number>(); let atrasados = 0;
  const chave = (it: ItemRoteiro) => it.k === 'partida' ? `D:${it.aero}` : it.k === 'chegada' ? `A:${it.aero}:${it.portao}` : it.k === 'ponte' ? `D:${it.deSP ? 'SBSP' : 'SBRJ'}` : null;
  const pendentes: { it: ItemRoteiro; l: Omit<LinhaGrade, 'entraS'>; d: number }[] = [];
  const add = (it: ItemRoteiro, l: Omit<LinhaGrade, 'entraS'>, entraMin: number) => {
    const d = janela(entraMin);
    if (d > o.duracaoMin) return false;
    pendentes.push({ it, l, d }); return true;
  };
  for (const [ind, eq, orig, dest, pMin, cMin, cl] of dia.voos) {
    if (cl === 'AD' && ((orig === 'SBSP' && dest === 'SBRJ') || (orig === 'SBRJ' && dest === 'SBSP'))) {
      if (add({ k: 'ponte', deSP: orig === 'SBSP', ind, tipo: eq }, { ind, eq, mov: 'PTE', outro: dest, minUtc: pMin + o.taxiOutMin }, pMin + o.taxiOutMin)) usados.add(ind);
      continue;
    }
    let saiuS: number | null = null;
    if (cl === 'D' || cl === 'AD') {
      const a = ponto(g, orig)!, b = ponto(g, dest);
      if (!b) { avisos.push(`${ind}: destino ${dest} sem coordenada`); continue; }
      const k = maisProximo(orig, rumo(a.x, a.y, b.x, b.y), false);
      if (add({ k: 'partida', aero: orig, saida: k, ind, tipo: eq }, { ind, eq, mov: 'DEP', outro: dest, minUtc: pMin + o.taxiOutMin }, pMin + o.taxiOutMin)) {
        usados.add(ind); saiuS = janela(pMin + o.taxiOutMin) * 60;
      }
    }
    if (cl === 'A' || cl === 'AD') {
      const a = ponto(g, dest)!, b = ponto(g, orig);
      if (!b) { avisos.push(`${ind}: origem ${orig} sem coordenada`); continue; }
      const t = cMin - o.taxiInMin - (o.portaoPousoMin ?? PORTAO_POUSO_MIN[dest] ?? 16);
      // mesmo indicativo dentro da área (par interno): a chegada só entra se a partida já terminou a SID (35 min)
      if (cl === 'AD' && saiuS !== null && janela(t) * 60 - saiuS < 35 * 60) continue;
      if (cl === 'AD' && saiuS === null && usados.has(ind)) continue;
      const k = maisProximo(dest, rumo(a.x, a.y, b.x, b.y), true);
      if (add({ k: 'chegada', aero: dest, portao: k, ind, tipo: eq }, { ind, eq, mov: 'ARR', outro: orig, minUtc: cMin - o.taxiInMin }, t)) usados.add(ind);
    }
    if (cl === 'S') {
      const a = ponto(g, orig), b = ponto(g, dest);
      if (!a || !b) continue;
      // ponto da reta a→b (no plano) mais próximo do centro do plano (0,0) = centro do CRCEA-SE
      const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1, f = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / L2));
      const por = { x: a.x + f * dx, y: a.y + f * dy };
      const tPor = (pMin + o.taxiOutMin) + f * (cMin - o.taxiInMin - pMin - o.taxiOutMin);
      const rv = rumo(a.x, a.y, b.x, b.y), rm = paraMagnetico(rv, DECLINACAO_W_PADRAO);
      // semicircular (ICA 100-12 / Anexo 2: rumo magnético 000–179 → ímpares) — conferir edição vigente
      const h = [...ind].reduce((s, c) => s + c.charCodeAt(0), 0);
      const fl = (rm < 180 ? [33000, 35000, 37000] : [34000, 36000, 38000])[h % 3];
      const emS = o.sobrevooAntesMin * 60;
      if (add({ k: 'reta', por, rumoM: rm, emS, nivelFt: fl, depoisNm: 250, ind, tipo: eq }, { ind, eq, mov: 'SOB', outro: `${orig}→${dest}`, minUtc: tPor }, tPor - o.sobrevooAntesMin)) usados.add(ind);
    }
  }
  pendentes.sort((p, q) => p.d - q.d);
  for (const p of pendentes) {
    const k = chave(p.it); let d = p.d;
    if (k) {
      const gap = k.startsWith('D:') ? ESPACAMENTO_MIN.partida : ESPACAMENTO_MIN.chegadaPortao, u = ultimo.get(k);
      if (u !== undefined && d < u + gap) { d = u + gap; atrasados++; }
      ultimo.set(k, d);
    }
    if (d > o.duracaoMin) continue;
    itens.push({ ...p.it, entraS: Math.round(d * 60) }); linhas.push({ ...p.l, entraS: Math.round(d * 60) });
  }
  if (atrasados) avisos.push(`${atrasados} entrada(s) atrasada(s) pelo espaçamento mínimo (${ESPACAMENTO_MIN.partida} min por fila)`);
  const ordem = itens.map((it, i) => ({ it, l: linhas[i] })).sort((p, q) => p.it.entraS! - q.it.entraS!);
  // indicativo repetido na janela (outra etapa do mesmo voo): fica a primeira ocorrência
  const vistos = new Set<string>(), final = ordem.filter(({ it }) => { if (vistos.has(it.ind!)) return false; vistos.add(it.ind!); return true; });
  if (final.length < ordem.length) avisos.push(`${ordem.length - final.length} item(ns) com indicativo repetido na janela (outra etapa): fica a primeira ocorrência`);
  const ini = hhmm(o.inicioMinUtc), loc = hhmm(utcParaLocal(o.inicioMinUtc));
  const roteiro: Roteiro = {
    id: `GRADE-${perfil}-${ini.replace(':', '')}Z`, fo: 'GRADE', nome: `${NOME_PERFIL[perfil]} ${ini} UTC (${loc} local), ${o.duracaoMin} min`, passo: 0, console: null,
    objetivo: `Tráfego programado da grade SIROS/ANAC (${dia.rotulo}), indicativos reais.`,
    observar: ['carga real por hora na área', 'fila nas chegadas', 'conflitos entre partidas e sobrevoos'],
    duracaoS: o.duracaoMin * 60, itens: final.map(x => x.it), inicioUtcMin: o.inicioMinUtc,
  };
  return { roteiro, linhas: final.map(x => x.l), perfil, avisos };
}

/** Registro cru do SIROS (`api/voos`), só os campos usados. */
export interface RegistroSiros {
  dt_referencia: string; sg_empresa_icao: string; nr_voo: string; sg_equipamento_icao: string;
  sg_icao_origem: string; sg_icao_destino: string; dt_partida_prevista_utc: string; dt_chegada_prevista_utc: string;
}
const minDe = (s: string, ref: string) => {
  const [d, m, a] = ref.split('/').map(Number), [dd, mm, aa] = s.slice(0, 10).split('/').map(Number);
  return Math.round((Date.UTC(aa, mm - 1, dd) - Date.UTC(a, m - 1, d)) / 60000) + Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16));
};

/**
 * Arquivo do SIROS baixado pelo instrutor (`api/voos?dataReferencia=ddmmaaaa`) → dia da grade. Mesma regra do
 * importador (`tools/importar_siros.py`); o cruzamento usa a reta no plano (não a ortodrômica) contra os volumes
 * do espaço em uso e as coordenadas da grade embutida (aeródromo sem coordenada fica fora e entra no aviso).
 */
export function importarSiros(regs: RegistroSiros[], aerodromos: Grade['aerodromos']): { perfil: PerfilDia; dia: DiaGrade; semCoord: string[] } {
  if (!regs.length || !regs[0].dt_referencia) throw new Error('Arquivo sem registros do SIROS (esperado: resposta de api/voos).');
  const ref = regs[0].dt_referencia, [d, m, a] = ref.split('/').map(Number), sem = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  const perfil: PerfilDia = sem === 0 ? 'DOM' : sem === 6 ? 'SAB' : 'UTIL';
  const area = (i: string) => !!PISTAS_EM_USO[i], g = { aerodromos } as Grade, semCoord = new Set<string>(), voos: VooGrade[] = [];
  for (const v of regs) {
    const o = v.sg_icao_origem, de = v.sg_icao_destino;
    if (!v.dt_partida_prevista_utc || !v.dt_chegada_prevista_utc) continue;
    let cl: Classe;
    if (area(o) && area(de)) cl = 'AD'; else if (area(de)) cl = 'A'; else if (area(o)) cl = 'D';
    else {
      const p = ponto(g, o), q = ponto(g, de);
      if (!p || !q) { if (!p) semCoord.add(o); if (!q) semCoord.add(de); continue; }
      let corta = false;
      for (let k = 0; k <= 60 && !corta; k++) {
        const x = p.x + (q.x - p.x) * k / 60, y = p.y + (q.y - p.y) * k / 60;
        corta = VOLUMES.some(vol => dentroPoligono(x, y, vol.aneis));
      }
      if (!corta) continue;
      cl = 'S';
    }
    const ind = v.sg_empresa_icao + (/^\d+$/.test(v.nr_voo) ? String(Number(v.nr_voo)) : v.nr_voo);
    voos.push([ind, v.sg_equipamento_icao, o, de, minDe(v.dt_partida_prevista_utc, ref), minDe(v.dt_chegada_prevista_utc, ref), cl]);
  }
  voos.sort((x, y) => x[4] - y[4] || (x[0] < y[0] ? -1 : 1));
  return { perfil, dia: { ref, rotulo: `${NOME_PERFIL[perfil]} (ref. ${ref}, importado)`, voos }, semCoord: [...semCoord].sort() };
}
