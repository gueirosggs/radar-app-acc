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

export const distancia = (x1: number, y1: number, x2: number, y2: number): number =>
  Math.hypot(x2 - x1, y2 - y1);
