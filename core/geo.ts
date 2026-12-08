/**
 * Geometria plana do motor. Convenção: x = leste, y = norte, em NM; ângulos em graus
 * verdadeiros (0 = norte, sentido horário), como a referência `tests/ref/rosa_ref.py`.
 */
export const rad = (g: number): number => (g * Math.PI) / 180;
export const graus = (r: number): number => (r * 180) / Math.PI;

/** Normaliza um ângulo para [0, 360). */
export const norm360 = (a: number): number => ((a % 360) + 360) % 360;

/**
 * Diferença assinada b - a em [-180, 180). Mesma fórmula da referência:
 * (b - a + 540) % 360 - 180. Positivo = curva à direita.
 */
export const difAngular = (a: number, b: number): number => ((((b - a + 540) % 360) + 360) % 360) - 180;

/** Rumo verdadeiro de (x1,y1) para (x2,y2), em [0, 360). */
export const rumo = (x1: number, y1: number, x2: number, y2: number): number =>
  norm360(graus(Math.atan2(x2 - x1, y2 - y1)));

/**
 * Declinação magnética da simulação: 22° W (decisão do idealizador, 08/12/2026). Valor único para toda a
 * área (simplificação). Coerente com as pistas da área: SBSP 17R/35L e SBRJ 02L/20R dão 22,6–23,1° W pela
 * diferença entre designador e rumo verdadeiro (data/airports.json); o valor real varia na área e no tempo
 * — conferir a carta/AIP e o modelo geomagnético vigente (WMM, NOAA).
 * Convenção: declinação W → magnético = verdadeiro + declinação.
 */
export const DECLINACAO_W_PADRAO = 22;
/** Verdadeiro → magnético (declinação em graus W; E negativo). */
export const paraMagnetico = (verdadeiro: number, declW = DECLINACAO_W_PADRAO): number => norm360(verdadeiro + declW);
/** Magnético → verdadeiro (declinação em graus W; E negativo). */
export const paraVerdadeiro = (magnetico: number, declW = DECLINACAO_W_PADRAO): number => norm360(magnetico - declW);

export const distancia = (x1: number, y1: number, x2: number, y2: number): number =>
  Math.hypot(x2 - x1, y2 - y1);
