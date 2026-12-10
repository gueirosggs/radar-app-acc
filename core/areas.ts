/** Áreas do sistema e quem vê cada uma (data/areas.json). No servidor, o login aplica os papéis; aqui é demonstração. */
import dados from '../data/areas.json';
export type Estado = 'pronto' | 'parcial' | 'planejado';
export interface Item { nome: string; estado: Estado; link?: string }
export interface Area { id: string; nome: string; papeis: string[]; porque: string; fonte: string; itens: Item[] }
export const PAPEIS = dados.papeis as { id: string; nome: string }[];
export const AREAS = dados.areas as Area[];
export const AVISO_AREAS = dados._aviso;
export const areasDoPapel = (papel: string) => AREAS.filter(a => a.papeis.includes(papel));
export function resumoEstados(lista: Area[]) {
  const r = { pronto: 0, parcial: 0, planejado: 0 };
  for (const a of lista) for (const i of a.itens) r[i.estado]++;
  return r;
}
