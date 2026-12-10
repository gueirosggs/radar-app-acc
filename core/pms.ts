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
 * GEOMETRIA ILUSTRATIVA: os pontos reais (merge point SANPA e pernas da STAR) estão nas cartas da AIP e nas
 * figuras da AIC, que não foram digitalizados. Os nomes aqui são SINTÉTICOS (com dígito), como os demais
 * fixos do simulador, e as posições, altitudes, raio e espaçamento são VALORES DE PROJETO (ver
 * docs/manual_tecnico.md, seção 17). Não servem para navegação real.
 */
import { distancia, norm360, rad } from './geo';

export interface ParametrosPms {
  /** Distância (NM) do merge point à cabeceira, no prolongamento do eixo. */
  mergeNm: number;
  /** Raio (NM) dos arcos de sequenciamento, centrados no merge point. */
  raioNm: number;
  /** Ângulos (°) do início e do fim de cada perna, medidos do prolongamento do eixo (lado oposto à pista). */
  anguloInicio: number;
  anguloFim: number;
  /** Passo angular (°) entre pontos da perna (a perna é voada como polilinha). */
  passoGraus: number;
  /** Altitudes acima da cabeceira (ft): perna A, perna B (1.000 ft abaixo) e merge point. */
  altPernaA: number;
  altPernaB: number;
  altMerge: number;
  /** Velocidades (kt IAS) — AIC N 50/2024, 5.2.2. */
  ktPerna: number;
  ktMerge: number;
  /** Espaçamento (NM) mínimo à frente, medido na distância ao merge point, para o sequenciador automático. */
  espacamentoNm: number;
}

export const PMS_PADRAO: ParametrosPms = {
  mergeNm: 25, raioNm: 18, anguloInicio: 80, anguloFim: 20, passoGraus: 10,
  altPernaA: 9000, altPernaB: 8000, altMerge: 7000,
  ktPerna: 250, ktMerge: 230,
  espacamentoNm: 7,
};

export interface PontoPms { x: number; y: number; nome: string; altFt: number; kt: number }
export interface GeometriaPms {
  merge: PontoPms;
  /** Perna A (lado dos portões de azimute negativo) e perna B (lado oposto). */
  pernaA: PontoPms[];
  pernaB: PontoPms[];
}

/** Nomes sintéticos: `<aa>M1` (merge), `<aa>A1..n` e `<aa>B1..n` (pernas), aa = 2 últimas letras do ICAO. */
export const nomesPms = (icao: string) => ({ merge: `${icao.slice(2)}M1`, a: (k: number) => `${icao.slice(2)}A${k}`, b: (k: number) => `${icao.slice(2)}B${k}` });

/** Monta merge point e pernas a partir da cabeceira em uso (rumo verdadeiro de pouso). */
export function geometriaPms(icao: string, thr: { x: number; y: number; rumo: number; elev: number }, p: ParametrosPms = PMS_PADRAO): GeometriaPms {
  const n = nomesPms(icao), atras = norm360(thr.rumo + 180);
  const m = { x: thr.x + p.mergeNm * Math.sin(rad(atras)), y: thr.y + p.mergeNm * Math.cos(rad(atras)) };
  const perna = (lado: 1 | -1, alt: number, nome: (k: number) => string): PontoPms[] => {
    const pts: PontoPms[] = [];
    const passos = Math.round(Math.abs(p.anguloInicio - p.anguloFim) / p.passoGraus);
    for (let k = 0; k <= passos; k++) {
      const ang = p.anguloInicio + (p.anguloFim - p.anguloInicio) * (k / passos), az = norm360(atras + lado * ang);
      pts.push({ x: m.x + p.raioNm * Math.sin(rad(az)), y: m.y + p.raioNm * Math.cos(rad(az)), nome: nome(k + 1), altFt: thr.elev + alt, kt: p.ktPerna });
    }
    return pts;
  };
  return {
    merge: { ...m, nome: n.merge, altFt: thr.elev + p.altMerge, kt: p.ktMerge },
    pernaA: perna(-1, p.altPernaA, n.a),
    pernaB: perna(1, p.altPernaB, n.b),
  };
}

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
 * do merge point (a da perna está a `raio` dele). Uma autorização por chamada. Devolve o id ou null.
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
