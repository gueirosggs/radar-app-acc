/**
 * Conteúdo da etiqueta (data block). Fonte única para o 2D e para o sprite do 3D (prompt principal:
 * "Etiqueta como sprite com o mesmo conteúdo do 2D").
 * L1 = indicativo; L2 = altitude em centenas de pés (3 dígitos) + GS em dezenas de nós (ex.: "040 21").
 * Estendida (opcional): CFL, seta de subida/descida, tipo e categoria de esteira.
 */
export interface DadosEtiqueta { indicativo: string; altFt: number; gsKt: number; vsFpm: number; cfl?: number; tipo: string; esteira: string }

export const altCentenas = (ft: number) => String(Math.max(0, Math.round(ft / 100))).padStart(3, '0');
export const gsDezenas = (kt: number) => String(Math.max(0, Math.round(kt / 10))).padStart(2, '0');
/** ↑ subindo, ↓ descendo, vazio nivelado. Limiar de 100 ft/min para não piscar com ruído. */
export const seta = (vsFpm: number) => (vsFpm > 100 ? '↑' : vsFpm < -100 ? '↓' : '');

export function linhasEtiqueta(d: DadosEtiqueta, estendida: boolean): string[] {
  const l = [d.indicativo, `${altCentenas(d.altFt)} ${gsDezenas(d.gsKt)}`];
  // L3 estendida: "110↓ A320/M" (CFL + seta + tipo/esteira)
  if (estendida) l.push(`${d.cfl !== undefined ? String(d.cfl).padStart(3, '0') : '---'}${seta(d.vsFpm) || ' '} ${d.tipo}/${d.esteira}`);
  return l;
}
