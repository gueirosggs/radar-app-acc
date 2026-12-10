/**
 * Espaço aéreo: aeronave dentro de polígono E da faixa de altitude → setor dono.
 * Fonte única para 2D e 3D (critério de aceite: o setor dono no 2D é igual ao do 3D).
 * GeoJSON com propriedades {nome, orgao, piso_ft, teto_ft, fonte, vigencia} (+ prioridade, ilustrativo, delegavel).
 * Quando volumes se sobrepõem, vence a maior `prioridade` (ex.: TMA sobre ACC).
 */
import { paraNM, type Projecao } from './projection';

export interface PropsVolume {
  nome: string; orgao: string; piso_ft: number; teto_ft: number; fonte: string; vigencia: string;
  prioridade: number; ilustrativo: boolean; delegavel?: boolean;
}
export interface Volume { props: PropsVolume; aneis: { x: number; y: number }[][] }

interface GeoFeature { properties: PropsVolume; geometry: { type: 'Polygon'; coordinates: number[][][] } }

export function carregarVolumes(features: GeoFeature[], proj: Projecao): Volume[] {
  return features.map(f => ({
    props: f.properties,
    aneis: f.geometry.coordinates.map(anel => anel.map(([lon, lat]) => paraNM(proj, lat, lon))),
  }));
}

/** Ray casting (par-ímpar) com furos: dentro do anel externo e fora dos internos. */
export function dentroPoligono(x: number, y: number, aneis: { x: number; y: number }[][]): boolean {
  let dentro = false;
  for (const anel of aneis)
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const a = anel[i], b = anel[j];
      if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) dentro = !dentro;
    }
  return dentro;
}

export interface Delegacao { fase: string; descricao: string; inicio: string | null; fim: string | null; delegado: string[]; fonte?: string }

/**
 * Setor dono. Volume `delegavel` (corredor da ponte aérea, do ACC-CW) passa ao APP da fase escolhida
 * (data/delegacao.json). Com dois APPs na fase, fica com o mais próximo (premissa a confirmar).
 */
export function setorDono(
  vols: Volume[], x: number, y: number, altFt: number, fase?: Delegacao, centros?: Record<string, { x: number; y: number }>,
): { volume: string; orgao: string } | null {
  let melhor: Volume | null = null;
  for (const v of vols)
    if (altFt >= v.props.piso_ft && altFt < v.props.teto_ft && dentroPoligono(x, y, v.aneis))
      if (!melhor || v.props.prioridade > melhor.props.prioridade) melhor = v;
  if (!melhor) return null;
  let orgao = melhor.props.orgao;
  if (melhor.props.delegavel && fase && fase.delegado.length) {
    orgao = fase.delegado.length === 1 || !centros ? fase.delegado[0]
      : fase.delegado.reduce((m, o) => Math.hypot(x - centros[o].x, y - centros[o].y) < Math.hypot(x - centros[m].x, y - centros[m].y) ? o : m);
  }
  return { volume: melhor.props.nome, orgao };
}
