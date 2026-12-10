/**
 * Point Merge System (PMS) das chegadas de SBGR na TMA-SP.
 *
 * Fonte operacional: AIC N 50/2024 (TMA-SP NEO, republica a AIC N 16/21; vigência 20 MAIO 2021) —
 *  - 4.2.1.1: as chegadas de SBGR vão a setores dedicados de alimentação (T13 e T6); o T6 sequencia com Point Merge;
 *  - 5.1.3: pernas de sequenciamento (arcos) antes do merge point; "direto para" o merge point encurta, manter na perna alonga;
 *  - 5.2.1: sequenciamento sem vetores, predominantemente com "voe direto para..."; o piloto mantém a STAR até a autorização;
 *  - 5.2.2: 250 kt compulsórios nas pernas de sequenciamento e 230 kt no merge point.
 * Conferir edição vigente.
 *
 * Princípio do método (EUROCONTROL, "Point Merge Integration of Arrival Flows Enabling Extensive RNAV
 * Application and Continuous Descent — Operational Services and Environment Definition", 2010): cada ponto
 * da perna fica à MESMA distância do merge point (arco centrado nele), de modo que a distância a percorrer
 * depois do "direto" não depende do momento da autorização; pernas sobrepostas, separadas verticalmente.
 *
 * GEOMETRIA: a do PMS publicado — merge point SANPA, a ~14 NM ao norte-noroeste de SBGR, e dois arcos ao
 * norte dele, voados em sentidos opostos. DERIVADA das cartas da AIP Brasil, AIRAC AMDT 2609A1 (03 SEP 26):
 * STAR RNAV MOLLE 1A, VUNOX 1A, VUNOX 1C e SANPA 1A; IAC RNP Y RWY 10R. As cartas não trazem coordenadas em
 * texto: cada ponto sai do encadeamento de rumo magnético e distância das cartas a partir de pontos com
 * coordenadas publicadas no ENR 4.4 (BUXUK e VUNOX), com a VAR 22°W (2025) impressa nas cartas. Os
 * fechamentos entre caminhos independentes ficam em tests/pms.test.ts e no manual (docs/manual_tecnico.md,
 * seção 17): erro estimado ≤ 0,7 NM. NÃO serve para navegação. Conferir edição vigente.
 *
 * Nomes SINTÉTICOS (com dígito), como os demais fixos do simulador: STAR reais com designadores ficam para a
 * Fase 2 (decisão do idealizador, 08/12/2026). O designador real de cada ponto fica no campo `real`.
 */
import { distancia, graus, paraVerdadeiro, rad } from './geo';
import { RAIO_TERRA_NM } from './projection';

export interface LatLon { lat: number; lon: number }

/** Variação magnética impressa nas cartas (VAR 22°W 2025). Conferir edição vigente. */
export const VAR_CARTAS_W = 22;

/** Graus, minutos e segundos sul ou oeste (negativos). */
const sw = (g: number, m: number, s: number) => -(g + m / 60 + s / 3600);
/** Pontos de ancoragem com coordenadas publicadas (AIP Brasil, ENR 4.4). ZARES só confere o fechamento. */
export const ANCORAS: Record<'BUXUK' | 'ZARES' | 'VUNOX', LatLon> = {
  BUXUK: { lat: sw(23, 45, 50), lon: sw(47, 48, 57) },
  ZARES: { lat: sw(22, 45, 59), lon: sw(47, 57, 17) },
  VUNOX: { lat: sw(22, 19, 4), lon: sw(46, 12, 48) },
};

/** Papel do ponto: só para a derivação (fora da rota), transição de entrada, arco de sequenciamento, após o merge point. */
export type Papel = 'derivacao' | 'entrada' | 'arco' | 'apos';
/**
 * Perna de carta, do ponto anterior até `real`: rumo magnético e distância (NM) impressos na carta.
 * `nome` é o fixo sintético do simulador ('' nos pontos só de derivação); altitude (ft) e velocidade (kt IAS)
 * são as restrições publicadas, salvo os valores de projeto marcados no manual (seção 17).
 */
export interface PernaCarta { real: string; nome: string; papel: Papel; rumoMag: number; nm: number; altFt?: number; kt?: number }

/** Fluxo OESTE → arco EXTERNO (FL140, voado de oeste para leste). STAR RNAV MOLLE 1A, transição BUXUK. */
export const CARTA_OESTE: PernaCarta[] = [
  { real: 'GR071', nome: '', papel: 'derivacao', rumoMag: 66, nm: 9.5 },
  { real: 'GR072', nome: '', papel: 'derivacao', rumoMag: 66, nm: 22.1 },
  { real: 'MOLLE', nome: 'GRW1', papel: 'entrada', rumoMag: 66, nm: 20.0, altFt: 19000, kt: 250 },
  { real: 'GR249', nome: 'GRW2', papel: 'entrada', rumoMag: 69, nm: 6.4, altFt: 19000 },
  { real: 'GR076', nome: 'GRW3', papel: 'entrada', rumoMag: 69, nm: 8.6, altFt: 16000 },
  { real: 'GR077', nome: 'GRW4', papel: 'entrada', rumoMag: 69, nm: 6.3, altFt: 14000, kt: 250 },
  { real: 'GR252', nome: 'GRA1', papel: 'arco', rumoMag: 69, nm: 3.1, altFt: 14000, kt: 250 },
  { real: 'GR272', nome: 'GRA2', papel: 'arco', rumoMag: 83, nm: 6.9, altFt: 14000, kt: 250 },
  { real: 'GR273', nome: 'GRA3', papel: 'arco', rumoMag: 96, nm: 6.0, altFt: 14000, kt: 250 },
  { real: 'GR274', nome: 'GRA4', papel: 'arco', rumoMag: 109, nm: 6.0, altFt: 14000, kt: 250 },
  { real: 'GR276', nome: 'GRA5', papel: 'arco', rumoMag: 122, nm: 6.0, altFt: 14000, kt: 250 },
  { real: 'GR277', nome: 'GRA6', papel: 'arco', rumoMag: 136, nm: 6.6, altFt: 14000, kt: 250 },
];
/** Fluxo NORTE → arco INTERNO (FL150, voado de leste para oeste). STAR RNAV VUNOX 1C (RWY 28) e 1A (RWY 10). */
export const CARTA_NORTE: PernaCarta[] = [
  { real: 'GR259', nome: 'GRN1', papel: 'entrada', rumoMag: 210, nm: 13.7, altFt: 18000, kt: 250 },
  { real: 'GR262', nome: 'GRN2', papel: 'entrada', rumoMag: 210, nm: 14.4, altFt: 16000 },
  { real: 'GR263', nome: 'GRB1', papel: 'arco', rumoMag: 233, nm: 6.6, altFt: 15000, kt: 250 },
  { real: 'GR264', nome: 'GRB2', papel: 'arco', rumoMag: 316, nm: 5.2, altFt: 15000, kt: 250 },
  { real: 'GR266', nome: 'GRB3', papel: 'arco', rumoMag: 301, nm: 5.8, altFt: 15000, kt: 250 },
  { real: 'GR267', nome: 'GRB4', papel: 'arco', rumoMag: 287, nm: 5.0, altFt: 15000, kt: 250 },
  { real: 'GR268', nome: 'GRB5', papel: 'arco', rumoMag: 274, nm: 5.4, altFt: 15000, kt: 250 },
  { real: 'GR271', nome: 'GRB6', papel: 'arco', rumoMag: 260, nm: 6.0, altFt: 15000, kt: 250 },
];
/** STAR RNAV SANPA 1A: GR262 → 232° 29,4 NM → SANPA (merge point). */
export const MERGE_DE_GR262 = { rumoMag: 232, nm: 29.4 };
/** Pernas publicadas do fim de cada arco ao merge point (MOLLE 1A e VUNOX 1C). Servem para conferir o fechamento. */
export const PARA_MERGE = { externo: { rumoMag: 234, nm: 25.8 }, interno: { rumoMag: 163, nm: 22.8 } };
/** Transição ZARES da MOLLE 1A (ZARES → MOLLE). Serve para conferir o fechamento em MOLLE. */
export const ZARES_A_MOLLE: PernaCarta[] = [
  { real: 'GR073', nome: '', papel: 'derivacao', rumoMag: 139, nm: 7.1 },
  { real: 'GR327', nome: '', papel: 'derivacao', rumoMag: 139, nm: 22.4 },
  { real: 'GR074', nome: '', papel: 'derivacao', rumoMag: 139, nm: 5.8 },
  { real: 'MOLLE', nome: '', papel: 'derivacao', rumoMag: 139, nm: 13.5 },
];
/**
 * Merge point SANPA, 230 kt (AIC 5.2.2). Janelas publicadas: fluxo externo 8.000 ft–FL090 (MOLLE 1A);
 * interno FL090–FL100 (VUNOX 1C). O simulador usa o centro de cada janela, 1.000 ft entre os fluxos.
 */
export const MERGE = { real: 'SANPA', nome: 'GRM1', altA: 8500, altB: 9500, kt: 230 };
export type Sentido = '10' | '28';
/** Do merge point ao IAF, conforme o sentido de pouso: pistas 10 → LOMEN (oeste); pistas 28 → UTKUG (leste). */
export const APOS_MERGE: Record<Sentido, PernaCarta[]> = {
  '10': [
    { real: 'GR283', nome: 'GR10A', papel: 'apos', rumoMag: 235, nm: 4.0, altFt: 8000 },
    { real: 'LOMEN', nome: 'GR10B', papel: 'apos', rumoMag: 235, nm: 11.6, altFt: 6000, kt: 180 },
  ],
  '28': [
    { real: 'GR253', nome: 'GR28A', papel: 'apos', rumoMag: 144, nm: 6.9, altFt: 8000 },
    { real: 'GR254', nome: 'GR28B', papel: 'apos', rumoMag: 113, nm: 7.6, altFt: 7000 },
    { real: 'UTKUG', nome: 'GR28C', papel: 'apos', rumoMag: 139, nm: 4.0, altFt: 6000, kt: 180 },
  ],
};
/** Sentido de pouso pela pista em uso (10L/10R → '10'; 28L/28R → '28'). */
export const sentidoPista = (pista: string): Sentido => (Number(pista.slice(0, 2)) < 19 ? '10' : '28');

/** Ponto a `nm` NM de `p` no rumo VERDADEIRO `rumoV`, sobre a esfera de raio médio (problema direto). */
export function destinoGeo(p: LatLon, rumoV: number, nm: number): LatLon {
  const f1 = rad(p.lat), t = rad(rumoV), d = nm / RAIO_TERRA_NM;
  const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(t));
  const dl = Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
  return { lat: graus(f2), lon: p.lon + graus(dl) };
}
/** Perna de carta: rumo magnético convertido em verdadeiro com a VAR das cartas. */
export const porCarta = (p: LatLon, rumoMag: number, nm: number): LatLon => destinoGeo(p, paraVerdadeiro(rumoMag, VAR_CARTAS_W), nm);

export interface PontoCarta extends LatLon { real: string; nome: string; papel: Papel; altFt?: number; kt?: number }
/** Encadeia as pernas a partir de `de`: um ponto por perna, na ordem de voo. */
export function encadear(de: LatLon, pernas: PernaCarta[]): PontoCarta[] {
  const out: PontoCarta[] = [];
  let p = de;
  for (const k of pernas) {
    p = porCarta(p, k.rumoMag, k.nm);
    out.push({ lat: p.lat, lon: p.lon, real: k.real, nome: k.nome, papel: k.papel, ...(k.altFt !== undefined && { altFt: k.altFt }), ...(k.kt !== undefined && { kt: k.kt }) });
  }
  return out;
}

/** Pontos do PMS de SBGR em latitude e longitude. */
export interface PmsGeo { oeste: PontoCarta[]; norte: PontoCarta[]; merge: LatLon; aposMerge: Record<Sentido, PontoCarta[]> }
export function pmsSbgrGeo(): PmsGeo {
  const oeste = encadear(ANCORAS.BUXUK, CARTA_OESTE), norte = encadear(ANCORAS.VUNOX, CARTA_NORTE);
  const gr262 = norte.find(p => p.real === 'GR262')!;
  const merge = porCarta(gr262, MERGE_DE_GR262.rumoMag, MERGE_DE_GR262.nm);
  return { oeste, norte, merge, aposMerge: { '10': encadear(merge, APOS_MERGE['10']), '28': encadear(merge, APOS_MERGE['28']) } };
}

export interface PontoPms { x: number; y: number; nome: string; real: string; altFt: number; kt?: number }
export interface GeometriaPms {
  merge: PontoPms;
  /** Transição de entrada até o início de cada arco, na ordem de voo; o primeiro ponto é onde a chegada aparece. */
  entradaA: PontoPms[];
  entradaB: PontoPms[];
  /** Arco externo (A, fluxo oeste, FL140) e interno (B, fluxo norte, FL150), na ordem de voo. */
  pernaA: PontoPms[];
  pernaB: PontoPms[];
  /** Do merge point ao IAF, por sentido de pouso. */
  aposMerge: Record<Sentido, PontoPms[]>;
}

/** Monta a geometria no plano do simulador; `proj` converte latitude e longitude em NM. */
export function geometriaPms(proj: (lat: number, lon: number) => { x: number; y: number }, geo: PmsGeo = pmsSbgrGeo()): GeometriaPms {
  const pt = (p: PontoCarta): PontoPms => ({ ...proj(p.lat, p.lon), nome: p.nome, real: p.real, altFt: p.altFt ?? NaN, ...(p.kt !== undefined && { kt: p.kt }) });
  const de = (v: PontoCarta[], papel: Papel) => v.filter(p => p.papel === papel).map(pt);
  return {
    merge: { ...proj(geo.merge.lat, geo.merge.lon), nome: MERGE.nome, real: MERGE.real, altFt: MERGE.altA, kt: MERGE.kt },
    entradaA: de(geo.oeste, 'entrada'), pernaA: de(geo.oeste, 'arco'),
    entradaB: de(geo.norte, 'entrada'), pernaB: de(geo.norte, 'arco'),
    aposMerge: { '10': geo.aposMerge['10'].map(pt), '28': geo.aposMerge['28'].map(pt) },
  };
}

/** Rota da chegada pelo PMS (cópias): entrada → arco → merge point (altitude do fluxo) → até o IAF do sentido de pouso. */
export function rotaPms(g: GeometriaPms, lado: 'A' | 'B', sentido: Sentido): PontoPms[] {
  const entrada = lado === 'A' ? g.entradaA : g.entradaB, perna = lado === 'A' ? g.pernaA : g.pernaB;
  return [...entrada, ...perna, { ...g.merge, altFt: lado === 'A' ? MERGE.altA : MERGE.altB }, ...g.aposMerge[sentido]].map(p => ({ ...p }));
}

/** Parâmetros do sequenciador automático. */
export interface ParametrosPms {
  /** Espaçamento (NM) mínimo à frente, medido na distância ao merge point. */
  espacamentoNm: number;
}
export const PMS_PADRAO: ParametrosPms = { espacamentoNm: 7 };

/** Situação de uma chegada em relação ao PMS, para o sequenciador. */
export interface SituacaoPms {
  id: string;
  /** 'perna' = voando a perna sem autorização; 'direto' = autorizada ao merge point (ainda antes dele); 'passou' = depois do merge point; 'fora' = ainda não chegou à perna. */
  estado: 'fora' | 'perna' | 'direto' | 'passou';
  /** Distância (NM) ao merge point (negativa depois dele, medida ao longo da rota). */
  distMergeNm: number;
  /** Instante (s) em que entrou na perna (ordem de chegada). */
  entrouS: number;
  /** O setor que controla é automático (sem humano)? */
  automatico: boolean;
}

/**
 * Sequenciador automático (só para setores sem humano): autoriza o "direto" ao merge point para a aeronave
 * que está há mais tempo na perna, quando a última autorizada já está pelo menos `espacamentoNm` mais perto
 * do merge point (a da perna está a um raio dele). Uma autorização por chamada. Devolve o id ou null.
 * Regra de projeto inspirada no método da EUROCONTROL (2010): o controlador emite o "direto" quando o
 * espaçamento à frente, medido no merge point, está atingido. Não é critério de avaliação.
 */
export function proximaAutorizacao(sit: SituacaoPms[], p: ParametrosPms = PMS_PADRAO): string | null {
  const naPerna = sit.filter(s => s.estado === 'perna').sort((a, b) => a.entrouS - b.entrouS);
  if (!naPerna.length) return null;
  const vez = naPerna[0];
  if (!vez.automatico) return null;
  const frente = sit.filter(s => s.estado === 'direto' || s.estado === 'passou');
  const ultima = frente.length ? Math.max(...frente.map(s => s.distMergeNm)) : -Infinity;
  return vez.distMergeNm - ultima >= p.espacamentoNm ? vez.id : null;
}

export const distanciaAoMerge = (x: number, y: number, g: GeometriaPms) => distancia(x, y, g.merge.x, g.merge.y);
