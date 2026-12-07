/**
 * lat/lon → NM locais. Projeção azimutal equidistante na esfera (raio médio), centrada num ponto de
 * referência: distâncias e rumos a partir do centro são exatos na esfera; o erro cresce com a distância
 * ao centro (medido em tests/projection.test.ts contra Vincenty/WGS-84 na área SP–RJ).
 * Convenção do núcleo: x = leste, y = norte, em NM.
 */
import { graus, rad } from './geo';

export const RAIO_TERRA_NM = 3440.065; // raio médio (6.371.008,8 m / 1.852 m)

export interface Projecao { lat0: number; lon0: number }

export function paraNM(p: Projecao, lat: number, lon: number): { x: number; y: number } {
  const f0 = rad(p.lat0), f = rad(lat), dl = rad(lon - p.lon0);
  const cosc = Math.sin(f0) * Math.sin(f) + Math.cos(f0) * Math.cos(f) * Math.cos(dl);
  const c = Math.acos(Math.max(-1, Math.min(1, cosc)));
  const k = c < 1e-12 ? 1 : c / Math.sin(c);
  return {
    x: RAIO_TERRA_NM * k * Math.cos(f) * Math.sin(dl),
    y: RAIO_TERRA_NM * k * (Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(dl)),
  };
}

export function paraLatLon(p: Projecao, x: number, y: number): { lat: number; lon: number } {
  const f0 = rad(p.lat0), rho = Math.hypot(x, y), c = rho / RAIO_TERRA_NM;
  if (rho < 1e-12) return { lat: p.lat0, lon: p.lon0 };
  const lat = Math.asin(Math.cos(c) * Math.sin(f0) + (y * Math.sin(c) * Math.cos(f0)) / rho);
  const lon = rad(p.lon0) + Math.atan2(x * Math.sin(c), rho * Math.cos(f0) * Math.cos(c) - y * Math.sin(f0) * Math.sin(c));
  return { lat: graus(lat), lon: graus(lon) };
}

/** Centro padrão da área CRCEA-SE (ponto médio aproximado SBSP–SBGL). Valor de projeto. */
export const PROJ_CRCEA_SE: Projecao = { lat0: -23.2, lon0: -44.9 };
