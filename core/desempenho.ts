/**
 * Desempenho das aeronaves: interface ModeloDesempenho e provedor OpenAP (padrão, decisão do idealizador
 * em 08/12/2026). Um provedor BADA poderá implementar a mesma interface lendo arquivos locais da licença
 * (nunca no repositório nem na página publicada).
 *
 * O motor não pergunta "qual a velocidade do A320": pergunta ao perfil do tipo a velocidade e a razão
 * vertical para a fase (subida, cruzeiro, descida, aproximação) e a altitude. A cinemática continua em
 * core/sim.ts (o A5 e a referência rosa_ref.py não mudam).
 *
 * Fontes (conferir edição vigente):
 *  - OpenAP 2.6.2, modelo WRAP (Sun, Ellerbroek & Hoekstra, "WRAP: An open-source kinematic aircraft
 *    performance model", Transportation Research Part C, 2019), dados em public/openap/wrap.json (GPL-3.0,
 *    ver public/openap/LICENSE). Os dados NÃO são embutidos no pacote JavaScript (decisão do idealizador,
 *    08/12/2026): a página os carrega à parte (carregarOpenAP) e os testes, do disco. Usamos o valor "opt" (mais provável) como nominal e o extremo da faixa
 *    como máximo.
 *  - Limite de 250 kt IAS abaixo do FL100: ICA 100-12 (Regras do Ar) / ICAO Anexo 11, Apêndice 4.
 *  - AT76 e C208: o OpenAP não tem WRAP de turboélice (o sinônimo do próprio OpenAP mapeia AT76 → E190,
 *    um jato). Perfis GENÉRICOS ESTIMADOS (valor de projeto), a conferir com a ficha do fabricante.
 */
import { altCrossover, casParaTasKt, FT, KT, machParaTasKt } from './atmosfera';

export type FaseVoo = 'subida' | 'cruzeiro' | 'descida' | 'aproximacao';

/** Perfil de um tipo, em pés, nós (CAS) e ft/min. Faixas por altitude: [baixa, CAS constante, Mach constante]. */
export interface PerfilTipo {
  tipo: string;
  fonte: string;                       // de onde vieram os números (aparece no painel)
  estimado: boolean;                   // true = valor de projeto, não de base de desempenho
  tetoFt: number;
  vmoKt?: number; mmo?: number;
  subida: { casKt: number; mach?: number; hCasFt: number; hMachFt: number; fpm: [number, number, number]; fpmMax: [number, number, number] };
  cruzeiro: { casKt: number; mach?: number };
  descida: { casKt: number; mach?: number; hMachFt: number; hCasFt: number; fpm: [number, number, number]; fpmMax: [number, number, number] };
  aproximacao: { casKt: number; fpm: number };
}

export interface ModeloDesempenho {
  nome: string;
  perfil(tipo: string): PerfilTipo;
}

/** ICA 100-12 / Anexo 11: 250 kt IAS abaixo do FL100 (conferir edição vigente e as classes de espaço aéreo). */
export const LIMITE_FL100 = { altFt: 10000, casKt: 250 };

const MS_FPM = 60 / FT;        // m/s → ft/min (196,85)
const KM_FT = 1000 / FT;       // km → ft
const MS_KT = 1 / KT;          // m/s → kt

// ---------- provedor OpenAP ----------
type VarWrap = Record<string, { opt: number; min: number; max: number }>;
interface TipoWrap { wrap: string; aeronave: { aircraft: string; ceiling: number; vmo: number; mmo: number }; var: VarWrap }
/** Formato de public/openap/wrap.json (gerado por tools/gerar_openap.py). */
export interface DadosOpenAP { fonte: string; licenca: string; tipos: Record<string, TipoWrap> }

function perfilOpenAP(tipo: string, w: TipoWrap): PerfilTipo {
  const v = (k: string) => w.var[k].opt, ext = (k: string) => Math.max(Math.abs(w.var[k].min), Math.abs(w.var[k].max));
  const fpm = (k: string) => Math.abs(v(k)) * MS_FPM, fpmMax = (k: string) => ext(k) * MS_FPM;
  return {
    tipo, fonte: `OpenAP WRAP ${w.wrap.toUpperCase()} (${w.aeronave.aircraft})`, estimado: false,
    tetoFt: w.aeronave.ceiling / FT, vmoKt: w.aeronave.vmo, mmo: w.aeronave.mmo,
    subida: {
      casKt: v('cl_v_cas_const') * MS_KT, mach: v('cl_v_mach_const'),
      hCasFt: v('cl_h_cas_const') * KM_FT, hMachFt: v('cl_h_mach_const') * KM_FT,
      fpm: [fpm('cl_vs_avg_pre_cas'), fpm('cl_vs_avg_cas_const'), fpm('cl_vs_avg_mach_const')],
      fpmMax: [fpmMax('cl_vs_avg_pre_cas'), fpmMax('cl_vs_avg_cas_const'), fpmMax('cl_vs_avg_mach_const')],
    },
    // cruzeiro: CAS da subida abaixo do crossover (ex.: ponte no FL150), Mach médio de cruzeiro acima
    cruzeiro: { casKt: v('cl_v_cas_const') * MS_KT, mach: v('cr_v_mach_mean') },
    descida: {
      casKt: v('de_v_cas_const') * MS_KT, mach: v('de_v_mach_const'),
      hMachFt: v('de_h_mach_const') * KM_FT, hCasFt: v('de_h_cas_const') * KM_FT,
      fpm: [fpm('de_vs_avg_after_cas'), fpm('de_vs_avg_cas_const'), fpm('de_vs_avg_mach_const')],
      fpmMax: [fpmMax('de_vs_avg_after_cas'), fpmMax('de_vs_avg_cas_const'), fpmMax('de_vs_avg_mach_const')],
    },
    // fa_va_avg é velocidade média na aproximação final (baixa altitude: TAS ≈ CAS)
    aproximacao: { casKt: v('fa_va_avg') * MS_KT, fpm: fpm('fa_vs_avg') },
  };
}

/**
 * Turboélices sem WRAP: perfis genéricos ESTIMADOS (valor de projeto, a conferir com ATR e Textron).
 * Sem Mach (voam CAS até o teto). Faixas de altitude sem efeito (mesma razão nas três).
 */
const GENERICOS: Record<string, PerfilTipo> = {
  AT76: {
    tipo: 'AT76', fonte: 'Genérico turboélice (estimado; conferir ficha ATR 72-600)', estimado: true, tetoFt: 25000,
    subida: { casKt: 170, hCasFt: 0, hMachFt: 99999, fpm: [1500, 1300, 1000], fpmMax: [2000, 1800, 1400] },
    cruzeiro: { casKt: 200 },
    descida: { casKt: 230, hMachFt: 99999, hCasFt: 0, fpm: [1500, 1500, 1500], fpmMax: [2500, 2500, 2500] },
    aproximacao: { casKt: 115, fpm: 650 },
  },
  C208: {
    tipo: 'C208', fonte: 'Genérico monomotor turboélice (estimado; conferir ficha Cessna 208)', estimado: true, tetoFt: 25000,
    subida: { casKt: 110, hCasFt: 0, hMachFt: 99999, fpm: [900, 800, 600], fpmMax: [1200, 1100, 900] },
    cruzeiro: { casKt: 150 },
    descida: { casKt: 150, hMachFt: 99999, hCasFt: 0, fpm: [800, 800, 800], fpmMax: [1500, 1500, 1500] },
    aproximacao: { casKt: 85, fpm: 450 },
  },
};

export class ProvedorOpenAP implements ModeloDesempenho {
  readonly nome = 'OpenAP 2.6.2 (WRAP)';
  private cache = new Map<string, PerfilTipo>();
  constructor(private dados: DadosOpenAP) {
    if (!dados?.tipos?.A320) throw new Error('Dados do OpenAP inválidos: falta o tipo A320 (referência de fallback).');
  }
  perfil(tipo: string): PerfilTipo {
    let p = this.cache.get(tipo);
    if (!p) {
      const W = this.dados.tipos, w = W[tipo];
      p = w ? perfilOpenAP(tipo, w) : GENERICOS[tipo] ?? { ...perfilOpenAP('A320', W.A320), tipo, fonte: `Tipo ${tipo} sem dados: usado A320 (OpenAP)`, estimado: true };
      this.cache.set(tipo, p);
    }
    return p;
  }
}

// ---------- modelo padrão (definido em tempo de execução) ----------
let padrao: ModeloDesempenho | null = null;
/** Define o modelo usado quando o cenário não recebe um (a página chama após carregar os dados). */
export function definirDesempenhoPadrao(m: ModeloDesempenho) { padrao = m; }
export function desempenhoPadrao(): ModeloDesempenho {
  if (!padrao) throw new Error('Modelo de desempenho não carregado: chame carregarOpenAP() (página) ou definirDesempenhoPadrao() (testes).');
  return padrao;
}
/** Busca public/openap/wrap.json (arquivo separado do pacote, GPL-3.0) e define o OpenAP como padrão. */
export async function carregarOpenAP(url = './openap/wrap.json'): Promise<ProvedorOpenAP> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Não foi possível carregar ${url} (HTTP ${r.status}).`);
  const m = new ProvedorOpenAP(await r.json() as DadosOpenAP);
  definirDesempenhoPadrao(m);
  return m;
}

// ---------- perguntas do motor ao perfil ----------
/** CAS e Mach programados para a fase, já com o limite de 250 kt abaixo do FL100 e uma restrição opcional (kt CAS). */
export function programaVelocidade(p: PerfilTipo, fase: FaseVoo, altFt: number, limiteCasKt?: number): { casKt: number; mach?: number } {
  let cas: number, mach: number | undefined;
  if (fase === 'aproximacao') { cas = p.aproximacao.casKt; mach = undefined; }
  else ({ casKt: cas, mach } = fase === 'subida' ? p.subida : fase === 'descida' ? p.descida : p.cruzeiro);
  if (altFt < LIMITE_FL100.altFt) cas = Math.min(cas, LIMITE_FL100.casKt);
  if (limiteCasKt !== undefined) cas = Math.min(cas, limiteCasKt);
  if (p.vmoKt) cas = Math.min(cas, p.vmoKt);
  if (mach !== undefined && p.mmo) mach = Math.min(mach, p.mmo);
  return { casKt: cas, mach };
}

/** TAS (kt) resultante: a menor entre a TAS da CAS e a TAS do Mach (acima do crossover manda o Mach). */
export function tasProgramadaKt(p: PerfilTipo, fase: FaseVoo, altFt: number, limiteCasKt?: number): number {
  const { casKt, mach } = programaVelocidade(p, fase, altFt, limiteCasKt);
  const tCas = casParaTasKt(casKt, altFt);
  return mach === undefined ? tCas : Math.min(tCas, machParaTasKt(mach, altFt));
}

/** Razão vertical (ft/min, módulo) nominal ou máxima para subir/descer a partir da altitude dada. */
export function razaoVerticalFpm(p: PerfilTipo, sentido: 'subida' | 'descida', altFt: number, qual: 'nominal' | 'max' = 'nominal'): number {
  if (sentido === 'subida') {
    const s = p.subida, r = qual === 'max' ? s.fpmMax : s.fpm;
    return altFt < s.hCasFt ? r[0] : altFt < s.hMachFt ? r[1] : r[2];
  }
  const d = p.descida, r = qual === 'max' ? d.fpmMax : d.fpm;
  return altFt > d.hMachFt ? r[2] : altFt > d.hCasFt ? r[1] : r[0];
}

/** Maior nível de cruzeiro do sentido (ímpar/par em milhares de pés, como no cenário) que cabe no teto. */
export function nivelNoTeto(nivelFt: number, tetoFt: number): number {
  if (nivelFt <= tetoFt) return nivelFt;
  const impar = Math.round(nivelFt / 1000) % 2 === 1;
  let n = Math.floor(tetoFt / 1000) * 1000;
  if ((Math.round(n / 1000) % 2 === 1) !== impar) n -= 1000;
  return n;
}

/** Altitude de crossover CAS/Mach do perfil (ft), para exibição. */
export const crossoverFt = (casKt: number, mach: number) => altCrossover(casKt * KT, mach) / FT;

// ---------- velocidade instruída pelo controle (passo 4) ----------
/** Velocidade que o controle mandou manter: IAS/CAS (kt) ou Mach. É ALVO, não teto. */
export interface VelocidadeInstruida { casKt?: number; mach?: number }

/**
 * Ajusta a instrução aos limites do tipo: CAS entre a velocidade de aproximação do perfil (piso
 * aproximado; o perfil não traz a velocidade mínima limpa) e a VMO; Mach até a MMO. Devolve o valor
 * aplicado e, se mudou, o motivo — que vai para a linha do tempo (o piloto informaria "unable").
 *
 * A limitação de 250 kt abaixo do FL100 (ICA 100-12 / Anexo 11 App. 4) NÃO é aplicada aqui: a velocidade
 * instruída é decisão do controle. Conferir na ICA 100-12 vigente em que casos o ATC pode autorizar
 * velocidade acima de 250 kt abaixo do FL100 — a avaliação fica com o instrutor, não com o simulador.
 */
export function limitarInstrucao(p: PerfilTipo, v: VelocidadeInstruida): VelocidadeInstruida & { nota?: string } {
  if (v.mach !== undefined) {
    if (p.mmo && v.mach > p.mmo) return { mach: p.mmo, nota: `acima da MMO do tipo (M${p.mmo.toFixed(2)})` };
    return { mach: v.mach };
  }
  const cas = v.casKt!, min = p.aproximacao.casKt;
  if (p.vmoKt && cas > p.vmoKt) return { casKt: p.vmoKt, nota: `acima da VMO do tipo (${p.vmoKt} kt)` };
  if (cas < min) return { casKt: min, nota: `abaixo da velocidade de aproximação do tipo (${min} kt)` };
  return { casKt: cas };
}

/** TAS (kt) da velocidade instruída na altitude dada. */
export function tasInstruidaKt(v: VelocidadeInstruida, altFt: number): number {
  return v.mach !== undefined ? machParaTasKt(v.mach, altFt) : casParaTasKt(v.casKt!, altFt);
}

// ---------- espera (passo 4) ----------
/**
 * Velocidade máxima na espera por faixa de altitude e tempo da perna de afastamento.
 * Fonte: ICAO Doc 8168 (PANS-OPS) Vol. I/II, seção de espera — 230 kt até 14.000 ft, 240 kt até
 * FL200, 265 kt até FL340, M0,83 acima; perna de 1 min até 14.000 ft e 1,5 min acima.
 * Edição: Doc 8168 Vol. I, 6ª ed. (2018), Amdt 11 (28/11/2024). A tabela foi conferida só em fonte
 * secundária (SKYbrary); outra fonte cita 280 kt acima do FL340 (provável condição de turbulência).
 * Conferir edição vigente e as velocidades publicadas na AIP Brasil para cada espera.
 */
export const ESPERA_FAIXAS = [
  { ateFt: 14000, casKt: 230, pernaS: 60 },
  { ateFt: 20000, casKt: 240, pernaS: 90 },
  { ateFt: 34000, casKt: 265, pernaS: 90 },
] as const;
export const ESPERA_MACH_ACIMA = 0.83;

/** Limite de velocidade (CAS ou Mach) e tempo da perna de afastamento na altitude dada. */
export function parametrosEspera(altFt: number): { casKt?: number; mach?: number; pernaS: number } {
  const f = ESPERA_FAIXAS.find(x => altFt <= x.ateFt);
  return f ? { casKt: f.casKt, pernaS: f.pernaS } : { mach: ESPERA_MACH_ACIMA, pernaS: 90 };
}
