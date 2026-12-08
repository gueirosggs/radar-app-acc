/**
 * Atmosfera-padrão ISA e conversões de velocidade (CAS ↔ TAS ↔ Mach) e vento.
 *
 * Fontes (conferir edição vigente):
 *  - ICAO Doc 7488/3, Manual of the ICAO Standard Atmosphere: constantes e troposfera até 11.000 m
 *    (gradiente −0,0065 K/m), tropopausa isotérmica 216,65 K de 11.000 a 20.000 m.
 *  - EUROCONTROL, BADA 3 User Manual, seção 3.1 (atmosfera e conversões; conferir a revisão vigente):
 *    fórmulas de conversão CAS/TAS (escoamento compressível) e Mach. Usadas aqui só as fórmulas públicas
 *    do manual; nenhum dado de aeronave do BADA está neste repositório (licença do BADA proíbe redistribuir).
 *
 * Unidades internas SI (m, m/s, K, Pa); funções com sufixo Ft/Kt para o resto do motor.
 * ISA sem desvio de temperatura (ΔT = 0) e sem desvio de pressão na F1.
 */

export const G0 = 9.80665;          // m/s²
export const R_AR = 287.05287;      // J/(kg·K)
export const KAPPA = 1.4;           // razão de calores específicos do ar
export const T0 = 288.15;           // K, nível do mar
export const P0 = 101325;           // Pa
export const RHO0 = 1.225;          // kg/m³
export const A0 = 340.294;          // m/s, velocidade do som ao nível do mar
export const GRAD_T = -0.0065;      // K/m, troposfera
export const H_TROP = 11000;        // m
export const T_TROP = T0 + GRAD_T * H_TROP;   // 216,65 K

export const FT = 0.3048;           // m
export const KT = 1852 / 3600;      // m/s
const MU = (KAPPA - 1) / KAPPA;

const P_TROP = P0 * (T_TROP / T0) ** (-G0 / (GRAD_T * R_AR));

export interface EstadoISA { T: number; p: number; rho: number; a: number }

/** Temperatura, pressão, densidade e velocidade do som na altitude-pressão h (m), até 20 km. */
export function isa(hM: number): EstadoISA {
  let T: number, p: number;
  if (hM <= H_TROP) { T = T0 + GRAD_T * hM; p = P0 * (T / T0) ** (-G0 / (GRAD_T * R_AR)); }
  else { T = T_TROP; p = P_TROP * Math.exp(-G0 / (R_AR * T_TROP) * (hM - H_TROP)); }
  const rho = p / (R_AR * T);
  return { T, p, rho, a: Math.sqrt(KAPPA * R_AR * T) };
}

/** CAS → TAS (m/s): escoamento compressível isentrópico (BADA 3 User Manual, seção 3.1). */
export function casParaTas(cas: number, hM: number): number {
  const { p, rho } = isa(hM);
  const dentro = 1 + (P0 / p) * ((1 + (MU / 2) * (RHO0 / P0) * cas * cas) ** (1 / MU) - 1);
  return Math.sqrt((2 / MU) * (p / rho) * (dentro ** MU - 1));
}

/** TAS → CAS (m/s): inversa da anterior (mesma fonte). */
export function tasParaCas(tas: number, hM: number): number {
  const { p, rho } = isa(hM);
  const dentro = 1 + (p / P0) * ((1 + (MU / 2) * (rho / p) * tas * tas) ** (1 / MU) - 1);
  return Math.sqrt((2 / MU) * (P0 / RHO0) * (dentro ** MU - 1));
}

export const machParaTas = (m: number, hM: number) => m * isa(hM).a;
export const tasParaMach = (tas: number, hM: number) => tas / isa(hM).a;

/**
 * Altitude de transição CAS/Mach (crossover, m): onde a CAS e o Mach dados resultam na mesma TAS.
 * Acima dela a aeronave voa Mach constante; abaixo, CAS constante (BADA 3 §3.1, "transition altitude").
 * Bissecção (a TAS da CAS sobe e a TAS do Mach cai com a altitude até a tropopausa).
 */
export function altCrossover(cas: number, mach: number): number {
  let lo = 0, hi = 20000;
  const f = (h: number) => casParaTas(cas, h) - machParaTas(mach, h);
  if (f(lo) >= 0) return lo;
  if (f(hi) <= 0) return hi;
  for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// ---------- atalhos em pés e nós ----------
export const casParaTasKt = (casKt: number, altFt: number) => casParaTas(casKt * KT, altFt * FT) / KT;
export const tasParaCasKt = (tasKt: number, altFt: number) => tasParaCas(tasKt * KT, altFt * FT) / KT;
export const machParaTasKt = (m: number, altFt: number) => machParaTas(m, altFt * FT) / KT;
export const tasKtParaMach = (tasKt: number, altFt: number) => tasParaMach(tasKt * KT, altFt * FT);

// ---------- vento ----------
/** Vento meteorológico: direção DE ONDE sopra (° verdadeiros) e intensidade (kt). */
export interface Vento { deGraus: number; kt: number }
export const SEM_VENTO: Vento = { deGraus: 0, kt: 0 };

/**
 * Componente do vento ao longo da proa (kt; positivo = cauda). Aproximação do motor F1: a GS é
 * TAS + componente longitudinal; a deriva (componente lateral) não desloca a trajetória.
 */
export function componenteCauda(v: Vento, proaGraus: number): number {
  return -v.kt * Math.cos((v.deGraus - proaGraus) * Math.PI / 180);
}

// ---------- razão de curva ----------
/** Inclinação padrão para a razão de curva (25°), valor de projeto usual (ICAO Doc 8168, Vol. I; conferir). */
export const INCLINACAO_PADRAO_GRAUS = 25;
/** Curva padrão (taxa 1): 3°/s — limite superior da razão de curva no motor. */
export const RAZAO_CURVA_MAX_GRAUS_S = 3;

/** Razão de curva (°/s) para a TAS e inclinação dadas: ω = g·tan φ / V, limitada a 3°/s. */
export function razaoCurva(tasKt: number, inclinacaoGraus = INCLINACAO_PADRAO_GRAUS): number {
  const w = (G0 * Math.tan(inclinacaoGraus * Math.PI / 180)) / Math.max(tasKt * KT, 1) * 180 / Math.PI;
  return Math.min(RAZAO_CURVA_MAX_GRAUS_S, w);
}

/**
 * Alternativa por exercício: "razão padrão" como no simulador do curso ATM002 (ICEA, Manual do Aluno
 * ATM002, 28/05/2021): curva padrão (3°/s; raio ≈ 0,5% da TAS em NM) até 14.000 ft e meia curva padrão
 * (1,5°/s; raio ≈ 1% da TAS) acima. O padrão do motor continua sendo o desempenho (25° de inclinação,
 * máx. 3°/s); esta opção só vale quando o exercício pedir.
 */
export function razaoCurvaPadrao(altFt: number): number { return altFt <= 14000 ? 3 : 1.5; }
