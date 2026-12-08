/**
 * Cenário e simulação da Fase 1: tráfego FICTÍCIO sobre o motor único (sim, airspace, alerts, events).
 * Sem desenho: o 2D (view2d) e o 3D (view3d) leem o mesmo estado — fonte única.
 *
 * Fluxos (prompt principal, DADOS – Fase 1):
 *  - chegadas ILS em SBSP 17R, SBGR, SBKP, SBRJ, SBGL (cabeceira em uso configurável em PISTAS_EM_USO);
 *  - ponte aérea SBSP↔SBRJ pelo corredor (ACC-CW, delegável conforme a fase de data/delegacao.json);
 *  - sobrevoos do ACC em FL330–FL390.
 * Indicativos fictícios. Rotas e perfis são ilustrativos (não são procedimentos publicados).
 *
 * Desempenho (passo 2 do estudo): velocidades por CAS/Mach e razões verticais do perfil do tipo
 * (core/desempenho.ts, OpenAP por padrão), convertidas para TAS na atmosfera ISA e para GS com o vento
 * do cenário (core/atmosfera.ts). Razão de curva pela TAS (inclinação 25°, máx. 3°/s).
 *
 * Varredura radar: o estado avança em passos de 1 s (mesmo passo do teste A5); a tela só recebe um
 * "plote" a cada período de varredura (padrão 4,5 s, configurável 4–5 s conforme o prompt principal).
 */
import airportsJson from '../data/airports.json';
import delegacaoJson from '../data/delegacao.json';
import tmaSp from '../data/airspace/tma_sp.geojson?raw';
import tmaRj from '../data/airspace/tma_rj.geojson?raw';
import corredor from '../data/airspace/corredor_ponte_aerea.geojson?raw';
import accCw from '../data/airspace/acc_cw.geojson?raw';
import accBs from '../data/airspace/acc_bs.geojson?raw';
import { distancia, norm360, rad, rumo } from './geo';
import { PROJ_CRCEA_SE, paraNM } from './projection';
import { type Aeronave, type CategoriaEsteira, novaAeronave, passo, instruirProa, instruirNivel } from './sim';
import { STCA_ROTA, STCA_TMA, esteira, stca, type AlertaEsteira, type AlertaSTCA } from './alerts';
import { LogEventos } from './events';
import { EXTERNO, aplicar, estadoPara, novoRegistro, type AcaoHandoff, type EstadoSetor, type RegistroHandoff } from './handoff';
import { componenteCauda, razaoCurva, SEM_VENTO, tasParaCasKt, tasKtParaMach, type Vento } from './atmosfera';
import { desempenhoPadrao, nivelNoTeto, razaoVerticalFpm, tasProgramadaKt, type FaseVoo, type ModeloDesempenho, type PerfilTipo } from './desempenho';
import { carregarVolumes, setorDono, type Delegacao, type Volume } from './airspace';

// ---------- dados ----------
interface Cabeceira { rwy: string; lat: number; lon: number; rumo_verdadeiro_deg: number }
interface Aerodromo { icao: string; nome: string; arp: { lat: number; lon: number }; elev_ft: number; cabeceiras: Cabeceira[]; paralelas: { pistas: string[]; esteira_pista_unica: boolean }[] }
export const AERODROMOS = (airportsJson as unknown as { aerodromos: Aerodromo[] }).aerodromos;
export const DELEGACAO = delegacaoJson as unknown as { fases: Delegacao[]; fase_vigente: string; titular: string };
export const VOLUMES: Volume[] = carregarVolumes(
  [tmaSp, tmaRj, corredor, accCw, accBs].flatMap(t => JSON.parse(t).features), PROJ_CRCEA_SE);
/** Centros para a regra "APP mais próximo" na fase com dois APPs (premissa a confirmar com a OPG). */
const centroDe = (nome: string) => { const a = VOLUMES.find(v => v.props.nome === nome)!.aneis[0];
  return { x: a.reduce((s, p) => s + p.x, 0) / a.length, y: a.reduce((s, p) => s + p.y, 0) / a.length }; };
export const CENTROS_APP: Record<string, { x: number; y: number }> = { 'APP-SP': centroDe('TMA-SP'), 'APP-RJ': centroDe('TMA-RJ') };

/** Cabeceira de pouso em uso por aeródromo — configuração ilustrativa do cenário, não da operação real. */
export const PISTAS_EM_USO: Record<string, string> = { SBSP: '17R', SBGR: '10L', SBKP: '15', SBRJ: '20L', SBGL: '10' };

export interface Ponto { x: number; y: number }
export const pontoAero = (icao: string): Ponto => { const a = AERODROMOS.find(x => x.icao === icao)!; return paraNM(PROJ_CRCEA_SE, a.arp.lat, a.arp.lon); };
export function cabeceira(icao: string, rwy: string): Ponto & { rumo: number; elev: number } {
  const a = AERODROMOS.find(x => x.icao === icao)!, c = a.cabeceiras.find(x => x.rwy === rwy)!;
  return { ...paraNM(PROJ_CRCEA_SE, c.lat, c.lon), rumo: c.rumo_verdadeiro_deg, elev: a.elev_ft };
}
/** Ponto a `d` NM antes da cabeceira, no prolongamento do eixo (lado de onde vem a chegada). */
export const naFinal = (t: Ponto & { rumo: number }, d: number): Ponto =>
  ({ x: t.x - d * Math.sin(rad(t.rumo)), y: t.y - d * Math.cos(rad(t.rumo)) });

// ---------- tipos do cenário ----------
/** Fixo da rota: altitude a cruzar e, opcional, restrição de velocidade (kt CAS). Sem `kt`, vale o programa do tipo. */
export interface Fixo extends Ponto { altFt: number; kt?: number }
export type Fluxo = 'chegada' | 'ponte' | 'sobrevoo';
export interface Trafego {
  a: Aeronave; fluxo: Fluxo; rota: Fixo[]; i: number;
  destino?: string; pista?: string; thr?: Ponto;
  dono: string | null; volume: string | null;
  /** Controle e comunicação (handoff/TOC). */
  ho: RegistroHandoff;
  /** Próximo órgão previsto e em quantos segundos (atualizado a cada varredura). */
  proximo: { orgao: string; emS: number } | null;
  /** Perfil de desempenho do tipo (provedor configurado). */
  perf: PerfilTipo;
  /** Velocidade instruída pelo controle (kt CAS); sem ela, vale o programa do tipo. */
  velInstruida?: number;
  /** Aeronave sob instrução do operador: deixa de seguir a rota automática. */
  manual: boolean;
}
export interface Plote { x: number; y: number; altFt: number; gsKt: number; proa: number; vsFpm: number }

const TIPOS: { tipo: string; est: CategoriaEsteira; p: number }[] = [
  { tipo: 'A320', est: 'M', p: 30 }, { tipo: 'B738', est: 'M', p: 25 }, { tipo: 'E195', est: 'M', p: 15 },
  { tipo: 'AT76', est: 'M', p: 8 }, { tipo: 'A321', est: 'M', p: 10 }, { tipo: 'B763', est: 'H', p: 5 },
  { tipo: 'B77W', est: 'H', p: 4 }, { tipo: 'A332', est: 'H', p: 2 }, { tipo: 'C208', est: 'L', p: 1 },
];
/** Prefixos escolhidos para serem fictícios (não conferidos contra o ICAO Doc 8585). */
const PREFIXOS = ['SIM', 'TRN', 'EXR', 'CRX'];

/** PRNG reprodutível (mulberry32): mesmo seed → mesmo cenário (teste e reprodução de exercício). */
export function prng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface ConfigCenario {
  n: number;                 // aeronaves simultâneas (mantido constante: quem termina reentra)
  seed: number;
  periodoVarreduraS: number; // 4–5 s (prompt principal)
  fase: string;              // fase de delegação do corredor (delegacao.json)
  vento: Vento;              // vento uniforme do cenário (F1: um só vetor para toda a área e altitudes)
  modelo?: ModeloDesempenho; // provedor de desempenho; sem ele, o padrão definido em tempo de execução (OpenAP)
  /** Console do operador (ex.: APP-SP). Esse setor faz o handoff à mão; os demais são automáticos. null = todos automáticos. */
  operador: string | null;
  handoff: ConfigHandoff;
}
/**
 * Tempos do handoff automático dos setores vizinhos. VALORES DE PROJETO, a validar com as cartas de acordo
 * operacional (LoA) e a ICA 100-37 — conferir edição vigente. Não são critério de reprovação.
 */
export interface ConfigHandoff {
  antecedenciaS: number;     // oferta quando faltam até N s para cruzar o limite (previsão pela rota)
  aceiteAutoS: number;       // setor automático aceita N s depois da oferta
  tocAutoS: number;          // setor automático transfere a comunicação N s depois do aceite
  twrNm: number;             // chegada: APP transfere à TWR a N NM da cabeceira (ilustrativo)
}
export const CONFIG_HANDOFF_PADRAO: ConfigHandoff = { antecedenciaS: 120, aceiteAutoS: 8, tocAutoS: 5, twrNm: 6 };
export const CONFIG_CENARIO_PADRAO: ConfigCenario = { n: 60, seed: 7, periodoVarreduraS: 4.5, fase: DELEGACAO.fase_vigente, vento: SEM_VENTO, operador: null, handoff: CONFIG_HANDOFF_PADRAO };

// ---------- simulação ----------
export class Simulacao {
  readonly trafegos: Trafego[] = [];
  readonly log = new LogEventos();
  /** Histórico de plotes por aeronave (o último é a posição exibida). */
  readonly plotes = new Map<string, Plote[]>();
  alertasSTCA: AlertaSTCA[] = [];
  alertasEsteira: AlertaEsteira[] = [];
  tS = 0;
  private proxVarredura = 0;
  private seq = 100;
  private rnd: () => number;
  cfg: ConfigCenario;
  readonly modelo: ModeloDesempenho;

  constructor(cfg: Partial<ConfigCenario> = {}) {
    this.cfg = { ...CONFIG_CENARIO_PADRAO, ...cfg };
    this.modelo = this.cfg.modelo ?? desempenhoPadrao();
    this.rnd = prng(this.cfg.seed);
    this.log.add(0, 'sistema', `Cenário F1 (fictício, polígonos ilustrativos): ${this.cfg.n} aeronaves, seed ${this.cfg.seed}, fase ${this.cfg.fase} do corredor`);
    this.popular();
  }

  get fase(): Delegacao { return DELEGACAO.fases.find(f => f.fase === this.cfg.fase)!; }
  setFase(f: string) { this.cfg.fase = f; this.log.add(this.tS, 'sistema', `Fase de delegação do corredor: ${this.fase.descricao}`); }

  // --- geração ---
  private indicativo() { return `${PREFIXOS[Math.floor(this.rnd() * PREFIXOS.length)]}${this.seq++}`; }
  private tipo() { let r = this.rnd() * 100; for (const t of TIPOS) if ((r -= t.p) < 0) return t; return TIPOS[0]; }

  private rotaChegada(icao: string, entrada: Fixo[]): { rota: Fixo[]; thr: Ponto; pista: string } {
    const pista = PISTAS_EM_USO[icao], t = cabeceira(icao, pista);
    const IF = naFinal(t, 15), F8 = naFinal(t, 8);
    // rampa de 3° ≈ 318 ft/NM: 15 NM ≈ 4.800 ft, 8 NM ≈ 2.500 ft acima da cabeceira
    return { pista, thr: t, rota: [...entrada,
      // restrições de velocidade ilustrativas: 180 kt no IF, 160 kt a 8 NM; na cabeceira, a de aproximação do tipo
      { ...IF, altFt: t.elev + 4800, kt: 180 }, { ...F8, altFt: t.elev + 2500, kt: 160 }, { ...t, altFt: t.elev + 50 }] };
  }

  private novaChegada(icao: string): Omit<Trafego, 'a' | 'perf' | 'ho' | 'proximo'> {
    const t = cabeceira(icao, PISTAS_EM_USO[icao]);
    // entrada a 45 NM, defasada até ±70° do prolongamento do eixo (entrada pela "lateral")
    const az = norm360(t.rumo + 180 + (this.rnd() * 140 - 70));
    const e = { x: t.x + 45 * Math.sin(rad(az)), y: t.y + 45 * Math.cos(rad(az)), altFt: t.elev + 11000, kt: 250 };   // restrição de 250 kt na entrada (ilustrativa, típica de STAR)
    const { rota, thr, pista } = this.rotaChegada(icao, [e]);
    return { fluxo: 'chegada', rota, i: 0, destino: icao, pista, thr, dono: null, volume: null, manual: false };
  }

  private novaPonte(deSP: boolean): Omit<Trafego, 'a' | 'perf' | 'ho' | 'proximo'> {
    const [orig, dest] = deSP ? ['SBSP', 'SBRJ'] : ['SBRJ', 'SBSP'];
    const o = pontoAero(orig), d = pontoAero(dest), r = rumo(o.x, o.y, d.x, d.y);
    const sai = { x: o.x + 8 * Math.sin(rad(r)), y: o.y + 8 * Math.cos(rad(r)), altFt: 6000 };
    // semicircular (ICA 100-12 / Anexo 2: rumo magnético 000–179 níveis ímpares) — simplificado no rumo verdadeiro, conferir edição vigente
    const cruz = deSP ? 15000 : 16000;
    // trilhas paralelas por sentido, 5 NM à direita do eixo SP–RJ (ilustrativo; dentro do corredor de 30 NM)
    const lat = 5, px = Math.sin(rad(r + 90)) * lat, py = Math.cos(rad(r + 90)) * lat;
    const meio = { x: (o.x + d.x) / 2 + px, y: (o.y + d.y) / 2 + py, altFt: cruz };
    const { rota, thr, pista } = this.rotaChegada(dest, [sai, meio]);
    return { fluxo: 'ponte', rota, i: 0, destino: dest, pista, thr, dono: null, volume: null, manual: false };
  }

  private novoSobrevoo(): Omit<Trafego, 'a' | 'perf' | 'ho' | 'proximo'> {
    const az = this.rnd() * 360, R = 230, desvio = this.rnd() * 120 - 60;
    const e = { x: R * Math.sin(rad(az)), y: R * Math.cos(rad(az)) };
    const az2 = norm360(az + 180 + desvio), s = { x: R * Math.sin(rad(az2)), y: R * Math.cos(rad(az2)) };
    const leste = norm360(rumo(e.x, e.y, s.x, s.y)) < 180;
    const fl = (leste ? [330, 350, 370, 390] : [340, 360, 380])[Math.floor(this.rnd() * (leste ? 4 : 3))] * 100;
    return { fluxo: 'sobrevoo', rota: [{ ...e, altFt: fl }, { ...s, altFt: fl }], i: 1, dono: null, volume: null, manual: false };
  }

  private criar(base: Omit<Trafego, 'a' | 'perf' | 'ho' | 'proximo'>): Trafego {
    const t = this.tipo(), perf = this.modelo.perfil(t.tipo);
    // nível acima do teto do tipo → maior nível do mesmo sentido que cabe (ex.: turboélice em sobrevoo)
    const rota = base.rota.map(f => ({ ...f, altFt: nivelNoTeto(f.altFt, perf.tetoFt) }));
    const p0 = rota[0], p1 = rota[Math.min(1, rota.length - 1)], proa = rumo(p0.x, p0.y, p1.x, p1.y);
    const gs = tasProgramadaKt(perf, 'cruzeiro', p0.altFt, p0.kt) + componenteCauda(this.cfg.vento, proa);
    const a = novaAeronave({
      id: this.indicativo(), x: p0.x, y: p0.y, altFt: p0.altFt, gsKt: gs, proa,
      tipo: t.tipo, esteira: t.est, destino: base.destino, pista: base.pista,
    });
    const dono = setorDono(VOLUMES, a.x, a.y, a.altFt, this.fase, CENTROS_APP)?.orgao ?? EXTERNO;
    return { ...base, rota, a, perf, ho: novoRegistro(dono), proximo: null };
  }

  /** Duração estimada da rota (s): TAS programada no nível de cada fixo, média por perna. */
  private duracao(tr: Trafego) {
    let t = 0, p: Ponto = tr.a, kt = tr.a.gsKt;
    for (let k = tr.i; k < tr.rota.length; k++) {
      const f = tr.rota[k], v = tasProgramadaKt(tr.perf, 'cruzeiro', f.altFt, f.kt);
      t += distancia(p.x, p.y, f.x, f.y) / ((kt + v) / 2) * 3600; p = f; kt = v;
    }
    return t;
  }

  /**
   * Mistura: 50% chegadas (5 aeródromos), 10% ponte aérea, 40% sobrevoos. Cada fluxo é espalhado
   * uniformemente ao longo do seu ciclo (pré-rolagem = ordem/total × duração da rota), para a tela abrir
   * "em regime" e não com todas as aeronaves do fluxo empilhadas no ponto de entrada.
   */
  private popular() {
    const nCh = Math.round(this.cfg.n * 0.5), nPt = Math.round(this.cfg.n * 0.1), nSo = this.cfg.n - nCh - nPt;
    const aeros = Object.keys(PISTAS_EM_USO);
    const lotes: { gerar: () => Omit<Trafego, 'a' | 'perf' | 'ho' | 'proximo'>; fluxo: string }[] = [];
    for (let k = 0; k < nCh; k++) { const ic = aeros[k % aeros.length]; lotes.push({ gerar: () => this.novaChegada(ic), fluxo: ic }); }
    for (let k = 0; k < nPt; k++) { const sp = k % 2 === 0; lotes.push({ gerar: () => this.novaPonte(sp), fluxo: sp ? 'SP-RJ' : 'RJ-SP' }); }
    for (let k = 0; k < nSo; k++) lotes.push({ gerar: () => this.novoSobrevoo(), fluxo: 'sobrevoo' });
    const total = new Map<string, number>(), ordem = new Map<string, number>();
    for (const l of lotes) total.set(l.fluxo, (total.get(l.fluxo) ?? 0) + 1);
    for (const l of lotes) {
      const tr = this.criar(l.gerar()), k = ordem.get(l.fluxo) ?? 0; ordem.set(l.fluxo, k + 1);
      const T = this.duracao(tr);
      const pre = l.fluxo === 'sobrevoo' ? Math.floor(this.rnd() * T) : Math.floor((k / total.get(l.fluxo)!) * T * 0.95 + this.rnd() * 20);
      for (let s = 0; s < pre && !this.terminou(tr); s++) this.guiar(tr, 1);
      if (this.terminou(tr)) Object.assign(tr, this.criar(this.regerar(tr)));
      this.trafegos.push(tr);
    }
    this.atualizarDonos(false);
    // após a pré-rolagem: cada aeronave começa sob controle e na frequência do setor onde está
    for (const tr of this.trafegos) tr.ho = novoRegistro(tr.dono ?? EXTERNO);
    this.varrer();
  }

  private regerar(tr: Trafego): Omit<Trafego, 'a' | 'perf' | 'ho' | 'proximo'> {
    if (tr.fluxo === 'chegada') return this.novaChegada(tr.destino!);
    if (tr.fluxo === 'ponte') return this.novaPonte(tr.destino === 'SBRJ');
    return this.novoSobrevoo();
  }

  private terminou(tr: Trafego) { return tr.i >= tr.rota.length; }

  /** Fase de voo pelo alvo vertical e pela perna (última perna de chegada = aproximação). */
  private faseVoo(tr: Trafego): FaseVoo {
    const a = tr.a;
    if (!tr.manual && tr.thr && tr.i === tr.rota.length - 1) return 'aproximacao';
    return a.altAlvoFt > a.altFt + 50 ? 'subida' : a.altAlvoFt < a.altFt - 50 ? 'descida' : 'cruzeiro';
  }

  /**
   * Guia pela rota (direto ao próximo fixo; nível do fixo; velocidade do programa do tipo, limitada pela
   * restrição do fixo ou pela instrução) e avança 1 passo. Vale também para aeronave sob instrução
   * (manual), exceto a proa e o nível, que ficam como o controle mandou.
   */
  private guiar(tr: Trafego, dt: number) {
    const a = tr.a, perf = tr.perf;
    let limite = tr.velInstruida;
    if (!tr.manual && tr.i < tr.rota.length) {
      const f = tr.rota[tr.i], d = distancia(a.x, a.y, f.x, f.y);
      if (d < Math.max(1, (a.gsKt / 3600) * dt * 1.5)) { tr.i++; if (tr.i >= tr.rota.length) return; }
      const g = tr.rota[tr.i], dg = distancia(a.x, a.y, g.x, g.y);
      a.proaAlvo = norm360(rumo(a.x, a.y, g.x, g.y)); a.sentidoCurva = undefined;
      a.altAlvoFt = g.altFt;
      if (g.kt !== undefined) limite = Math.min(limite ?? Infinity, g.kt);
      // razão para chegar no nível do fixo junto com ele: mín. 300 ft/min, máx. o extremo do perfil na faixa
      if (Math.abs(g.altFt - a.altFt) > 1) {
        const sentido = g.altFt > a.altFt ? 'subida' : 'descida';
        const tMin = dg / Math.max(a.gsKt, 60) * 60;
        a.razaoVerticalFpm = Math.min(razaoVerticalFpm(perf, sentido, a.altFt, 'max'), Math.max(300, Math.abs(g.altFt - a.altFt) / Math.max(tMin, 0.1)));
      }
      a.cfl = Math.round(g.altFt / 100);
    } else if (Math.abs(a.altAlvoFt - a.altFt) > 1) {
      a.razaoVerticalFpm = razaoVerticalFpm(perf, a.altAlvoFt > a.altFt ? 'subida' : 'descida', a.altFt, 'nominal');
    }
    // velocidade: TAS do programa (CAS/Mach) na altitude atual → GS com o vento ao longo da proa
    const tas = tasProgramadaKt(perf, this.faseVoo(tr), a.altFt, limite);
    a.gsAlvoKt = Math.max(60, tas + componenteCauda(this.cfg.vento, a.proa));
    a.razaoCurvaGrausS = razaoCurva(tas);
    passo(a, dt);
    // manual: sai da área (> 260 NM do centro) → termina
    if (tr.manual && Math.hypot(a.x, a.y) > 260) tr.i = tr.rota.length;
  }

  // --- donos, alertas, varredura ---
  private atualizarDonos(registrar = true) {
    for (const tr of this.trafegos) {
      const s = setorDono(VOLUMES, tr.a.x, tr.a.y, tr.a.altFt, this.fase, CENTROS_APP);
      const novo = s?.orgao ?? null;
      if (registrar && novo !== tr.dono && tr.dono && novo)
        this.log.add(this.tS, 'transferencia', `${tr.a.id}: ${tr.dono} → ${novo} (${s!.volume}, ${Math.round(tr.a.altFt / 100).toString().padStart(3, '0')})`,
          { id: tr.a.id, de: tr.dono, para: novo });
      if (registrar && novo !== tr.dono && (novo ?? EXTERNO) !== tr.ho.controle)
        this.log.add(this.tS, 'handoff', `${tr.a.id}: entrou em ${novo ?? 'área externa'} sem handoff aceito (controle com ${tr.ho.controle})`,
          { id: tr.a.id, evidencia: 'limite_sem_handoff', setor: novo ?? EXTERNO, controle: tr.ho.controle });
      tr.dono = novo; tr.volume = s?.volume ?? null;
    }
  }

  private alertas() {
    const donoDe = new Map(this.trafegos.map(t => [t.a.id, t.dono] as const));
    const emAPP = (a: Aeronave) => (donoDe.get(a.id) ?? '').startsWith('APP');
    this.alertasSTCA = stca(this.trafegos.map(t => t.a), (p, q) => (emAPP(p) || emAPP(q) ? STCA_TMA : STCA_ROTA));
    const chegadas = this.trafegos.filter(t => t.thr && t.i >= t.rota.length - 3 && !t.manual)
      .map(t => ({ a: t.a, grupoPista: `${t.destino} ${t.pista}`, distThrNm: distancia(t.a.x, t.a.y, t.thr!.x, t.thr!.y) }))
      .filter(c => c.distThrNm <= 20);
    this.alertasEsteira = esteira(chegadas, STCA_TMA.minHorizNm);
    const f1 = (n: number) => n.toFixed(1).replace('.', ',');
    this.log.alertas(this.tS, 'stca', new Map(this.alertasSTCA.map(x => [`stca:${[x.a, x.b].sort().join('-')}:${x.nivel}`,
      `STCA ${x.nivel === 'perda' ? 'PERDA' : `previsto em ${Math.round(x.emS)} s`}: ${x.a} × ${x.b} (${f1(x.horizNm)} NM, ${Math.round(x.vertFt)} ft)`])));
    this.log.alertas(this.tS, 'esteira', new Map(this.alertasEsteira.map(x => [`esteira:${x.lider}-${x.seguidor}`,
      `Esteira ${x.grupoPista}: ${x.lider} → ${x.seguidor} ${f1(x.espacamentoNm)} NM (exigido ${f1(x.exigidoNm)})`])));
  }

  private varrer() {
    for (const tr of this.trafegos) {
      const a = tr.a, h = this.plotes.get(a.id) ?? [];
      h.push({ x: a.x, y: a.y, altFt: a.altFt, gsKt: a.gsKt, proa: a.proa, vsFpm: a.altAlvoFt === a.altFt ? 0 : Math.sign(a.altAlvoFt - a.altFt) * a.razaoVerticalFpm });
      if (h.length > 6) h.shift();   // 5 plotes de rastro + o atual
      this.plotes.set(a.id, h);
      tr.proximo = this.preverProximo(tr);
    }
    this.proxVarredura = this.tS + this.cfg.periodoVarreduraS;
  }

  /** Um passo de 1 s do motor (cinemática → donos/transferências → alertas → varredura quando vence). */
  passo1s() {
    this.tS += 1;
    for (const tr of this.trafegos) this.guiar(tr, 1);
    for (let k = 0; k < this.trafegos.length; k++) {
      const tr = this.trafegos[k];
      if (this.terminou(tr)) { this.plotes.delete(tr.a.id); this.trafegos[k] = this.criar(this.regerar(tr)); }
    }
    this.atualizarDonos();
    this.handoffAutomatico();
    this.alertas();
    if (this.tS >= this.proxVarredura) this.varrer();
  }

  // --- handoff e transferência de comunicações ---
  /** O setor age sozinho? (todos menos o console do operador). */
  private automatico(orgao: string) { return orgao !== this.cfg.operador; }

  /**
   * Posição prevista daqui a `t` s: pela rota (fixo a fixo, altitude interpolada até o nível do fixo) ou,
   * sob vetoração, em linha reta na proa atual com a razão vertical atual. GS constante (aproximação).
   */
  private prever(tr: Trafego, t: number): { x: number; y: number; alt: number } {
    const a = tr.a; let resto = a.gsKt / 3600 * t;
    if (tr.manual || tr.i >= tr.rota.length) {
      const dh = a.altAlvoFt - a.altFt, mh = a.razaoVerticalFpm / 60 * t;
      return { x: a.x + resto * Math.sin(rad(a.proa)), y: a.y + resto * Math.cos(rad(a.proa)), alt: a.altFt + Math.sign(dh) * Math.min(Math.abs(dh), mh) };
    }
    let x = a.x, y = a.y, alt = a.altFt;
    for (let k = tr.i; k < tr.rota.length; k++) {
      const f = tr.rota[k], d = distancia(x, y, f.x, f.y);
      if (d >= resto) { const q = d > 0 ? resto / d : 0; return { x: x + (f.x - x) * q, y: y + (f.y - y) * q, alt: alt + (f.altFt - alt) * q }; }
      resto -= d; x = f.x; y = f.y; alt = f.altFt;
    }
    return { x, y, alt };
  }

  /** Próximo órgão: o setor geométrico atual, se ainda não tem o controle; senão o primeiro diferente na previsão. */
  private preverProximo(tr: Trafego): { orgao: string; emS: number } | null {
    const atual = tr.dono ?? EXTERNO;
    if (atual !== tr.ho.controle) return { orgao: atual, emS: 0 };
    // chegada na última perna: APP → TWR a twrNm da cabeceira
    if (tr.thr && tr.destino && tr.i === tr.rota.length - 1 && !tr.manual) {
      const d = distancia(tr.a.x, tr.a.y, tr.thr.x, tr.thr.y) - this.cfg.handoff.twrNm;
      return { orgao: `TWR-${tr.destino}`, emS: Math.max(0, d / Math.max(tr.a.gsKt, 60) * 3600) };
    }
    const lim = this.cfg.handoff.antecedenciaS + 60;
    for (let t = 15; t <= lim; t += 15) {
      const p = this.prever(tr, t), o = setorDono(VOLUMES, p.x, p.y, p.alt, this.fase, CENTROS_APP)?.orgao ?? EXTERNO;
      if (o !== atual) return { orgao: o, emS: t };
    }
    return null;
  }

  /** Executa uma ação de handoff e registra (com sucesso ou recusa) na linha do tempo. */
  handoff(id: string, acao: AcaoHandoff, por: string, para?: string): boolean {
    const tr = this.trafegos.find(t => t.a.id === id); if (!tr) return false;
    const r = aplicar(tr.ho, acao, por, this.tS, para);
    this.log.add(this.tS, 'handoff', `${id}: ${r.ok ? r.texto : `${acao} recusado — ${r.texto}`}`,
      { id, acao, por, para: para ?? null, ok: r.ok, automatico: this.automatico(por) });
    return r.ok;
  }

  /** Estado da aeronave vista pelo setor (para a caixa na tela e o painel). */
  estadoHandoff(id: string, setor: string): EstadoSetor | null {
    const tr = this.trafegos.find(t => t.a.id === id); if (!tr) return null;
    return estadoPara(tr.ho, setor, tr.proximo?.orgao);
  }

  /** Setores automáticos oferecem, aceitam e transferem a comunicação; o console do operador só à mão. */
  private handoffAutomatico() {
    const H = this.cfg.handoff;
    for (const tr of this.trafegos) {
      const r = tr.ho, px = tr.proximo;
      if (r.oferta) {
        // setor automático retoma a oferta se a previsão mudou (aeronave vetorada para outro setor)
        if (this.automatico(r.oferta.de) && px?.orgao !== r.oferta.para && this.tS - r.oferta.tS > 30) this.handoff(tr.a.id, 'retomar', r.oferta.de);
        else if (this.automatico(r.oferta.para) && this.tS - r.oferta.tS >= H.aceiteAutoS) this.handoff(tr.a.id, 'aceitar', r.oferta.para);
      } else if (r.aceito) {
        if (this.automatico(r.aceito.de) && this.tS - r.aceito.tS >= H.tocAutoS) this.handoff(tr.a.id, 'transferirCom', r.aceito.de);
      } else if (px && px.orgao !== r.controle && px.emS <= H.antecedenciaS && this.automatico(r.controle)) {
        this.handoff(tr.a.id, 'oferecer', r.controle, px.orgao);
      }
    }
  }

  /** Velocidades da aeronave para o painel: TAS (sem vento), CAS e Mach. */
  velocidades(id: string): { tasKt: number; casKt: number; mach: number } | null {
    const tr = this.trafegos.find(t => t.a.id === id); if (!tr) return null;
    const tas = tr.a.gsKt - componenteCauda(this.cfg.vento, tr.a.proa);
    return { tasKt: tas, casKt: tasParaCasKt(tas, tr.a.altFt), mach: tasKtParaMach(tas, tr.a.altFt) };
  }

  // --- instruções do operador (vão para a linha do tempo) ---
  instruir(id: string, tipo: 'proa' | 'nivel' | 'velocidade' | 'rota', valor?: number, sentido?: 'D' | 'E') {
    const tr = this.trafegos.find(t => t.a.id === id); if (!tr) return;
    const a = tr.a;
    if (tipo === 'rota') { tr.manual = false; tr.velInstruida = undefined; this.log.add(this.tS, 'instrucao', `${id}: retomar navegação`); return; }
    tr.manual = true;
    if (tipo === 'proa') { instruirProa(a, valor!, sentido); this.log.add(this.tS, 'instrucao', `${id}: ${sentido === 'D' ? 'curva à direita ' : sentido === 'E' ? 'curva à esquerda ' : ''}proa ${String(Math.round(valor!)).padStart(3, '0')}`); }
    if (tipo === 'nivel') {
      const fl = (n: number) => String(Math.round(n / 100)).padStart(3, '0');
      const alvo = Math.min(valor!, tr.perf.tetoFt);
      instruirNivel(a, alvo);
      a.razaoVerticalFpm = razaoVerticalFpm(tr.perf, alvo > a.altFt ? 'subida' : 'descida', a.altFt, 'nominal');
      this.log.add(this.tS, 'instrucao', `${id}: nível/altitude ${fl(valor!)}${alvo < valor! ? ` — acima do teto do ${a.tipo} (${fl(tr.perf.tetoFt)}); mantém ${fl(alvo)}` : ''}`);
    }
    if (tipo === 'velocidade') { tr.velInstruida = valor!; this.log.add(this.tS, 'instrucao', `${id}: velocidade ${Math.round(valor!)} kt (IAS)`); }
  }
}
