/**
 * Cinemática do motor único (radar, 2D, 3D e exercícios do anexo usam este arquivo).
 * Modelo de ponto: proa com razão de curva limitada, velocidade no solo (GS) com aceleração limitada,
 * altitude com razão vertical. Sem vento na F1 (GS = velocidade de deslocamento).
 *
 * Ordem de cada passo (igual à referência tests/ref/rosa_ref.py, para o A5 reproduzir exatamente):
 *   1) curva em direção à proa-alvo (limitada pela razão de curva);  2) avanço na nova proa;
 *   3) velocidade e altitude em direção aos alvos.
 */
import { difAngular, norm360, rad, rumo } from './geo';

export type CategoriaEsteira = 'J' | 'H' | 'M' | 'L';

export interface Aeronave {
  id: string;
  indicativo: string;          // fictício na Fase 1
  tipo: string;                // ex.: A320 (ilustrativo)
  esteira: CategoriaEsteira;
  x: number; y: number;        // NM
  altFt: number;
  gsKt: number;
  proa: number;                // ° verdadeiros
  proaAlvo: number;
  sentidoCurva?: 'D' | 'E';    // força o lado da curva (instrução "curva à direita/esquerda"); senão, menor ângulo
  razaoCurvaGrausS: number;    // padrão 3°/s (curva padrão)
  altAlvoFt: number;
  razaoVerticalFpm: number;    // módulo da razão usada para subir/descer
  gsAlvoKt: number;
  aceleracaoKtS: number;       // módulo
  voadaNm: number;
  cfl?: number;                // nível autorizado (centenas de pés) para a etiqueta estendida
  destino?: string;            // ICAO
  pista?: string;              // cabeceira de pouso (ex.: '17R')
}

export const PADRAO_DESEMPENHO = { razaoCurvaGrausS: 3, razaoVerticalFpm: 1500, aceleracaoKtS: 1 };

export function novaAeronave(p: Partial<Aeronave> & Pick<Aeronave, 'id' | 'x' | 'y' | 'altFt' | 'gsKt' | 'proa'>): Aeronave {
  return {
    indicativo: p.id, tipo: 'A320', esteira: 'M', voadaNm: 0,
    proaAlvo: p.proa, altAlvoFt: p.altFt, gsAlvoKt: p.gsKt, ...PADRAO_DESEMPENHO, ...p,
  } as Aeronave;
}

/** Curva + avanço (passos 1 e 2). dtS em segundos. */
export function passoHorizontal(a: Aeronave, dtS: number): void {
  const passoCurva = a.razaoCurvaGrausS * dtS;
  let d = difAngular(a.proa, a.proaAlvo);
  if (a.sentidoCurva === 'D' && d < 0 && Math.abs(d) > passoCurva) d += 360;
  if (a.sentidoCurva === 'E' && d > 0 && Math.abs(d) > passoCurva) d -= 360;
  a.proa = norm360(a.proa + Math.max(-passoCurva, Math.min(passoCurva, d)));
  if (a.proa === a.proaAlvo) a.sentidoCurva = undefined;
  const dtH = dtS / 3600;
  a.x += a.gsKt * dtH * Math.sin(rad(a.proa));
  a.y += a.gsKt * dtH * Math.cos(rad(a.proa));
  a.voadaNm += a.gsKt * dtH;
}

/** Velocidade e altitude (passo 3). */
export function passoVertical(a: Aeronave, dtS: number): void {
  const dv = a.gsAlvoKt - a.gsKt, mv = a.aceleracaoKtS * dtS;
  a.gsKt += Math.max(-mv, Math.min(mv, dv));
  const dh = a.altAlvoFt - a.altFt, mh = (a.razaoVerticalFpm / 60) * dtS;
  a.altFt += Math.max(-mh, Math.min(mh, dh));
}

export function passo(a: Aeronave, dtS: number): void { passoHorizontal(a, dtS); passoVertical(a, dtS); }

/** Razão vertical atual (ft/min) para a etiqueta e para a previsão do STCA. */
export const razaoVerticalAtual = (a: Aeronave): number =>
  a.altAlvoFt === a.altFt ? 0 : Math.sign(a.altAlvoFt - a.altFt) * a.razaoVerticalFpm;

// ---- instruções ATC ----
export const instruirProa = (a: Aeronave, proa: number, sentido?: 'D' | 'E') => { a.proaAlvo = norm360(proa); a.sentidoCurva = sentido; };
export const instruirCurva = (a: Aeronave, grausRel: number) =>
  instruirProa(a, a.proa + grausRel, grausRel >= 0 ? 'D' : 'E');
export const instruirDireto = (a: Aeronave, x: number, y: number) => instruirProa(a, rumo(a.x, a.y, x, y));
export const instruirNivel = (a: Aeronave, ft: number) => { a.altAlvoFt = ft; a.cfl = Math.round(ft / 100); };
export const instruirVelocidade = (a: Aeronave, kt: number) => { a.gsAlvoKt = kt; };
