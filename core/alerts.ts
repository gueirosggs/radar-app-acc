/**
 * Alertas: STCA e esteira. Toda regra numérica com fonte (conferir edição vigente; ver data/normas.json).
 *
 * Mínimos (configuráveis por setor):
 * - Horizontal radar: 3 NM (TMA) ou 5 NM (rota) — ICA 100-37 (Portaria DECEA/DNOR1 nº 1.537/2024,
 *   2ª alteração em vigor desde 26/11/2026).
 * - Vertical: 1.000 ft (RVSM até FL410) — ICA 100-37.
 * STCA em dois níveis (o prompt define só o 1º; o 2º é o que dá antecedência ao controlador):
 * - 'perda': agora abaixo do mínimo horizontal E abaixo do mínimo vertical (definição do prompt principal);
 * - 'previsto': a extrapolação linear (proa, GS e razão vertical atuais) entra nessa condição dentro do
 *   horizonte de previsão. Horizonte padrão 120 s = valor de projeto, a validar com os instrutores e com a
 *   especificação de STCA da EUROCONTROL.
 */
import { rad } from './geo';
import { razaoVerticalAtual, type Aeronave, type CategoriaEsteira } from './sim';

export interface ParamSTCA { minHorizNm: number; minVertFt: number; horizontePrevisaoS: number; passoPrevisaoS: number }
export const STCA_TMA: ParamSTCA = { minHorizNm: 3, minVertFt: 1000, horizontePrevisaoS: 120, passoPrevisaoS: 5 };
export const STCA_ROTA: ParamSTCA = { ...STCA_TMA, minHorizNm: 5 };

export interface AlertaSTCA { a: string; b: string; nivel: 'perda' | 'previsto'; emS: number; horizNm: number; vertFt: number }

function estado(p: Aeronave, t: number) {
  const k = (p.gsKt / 3600) * t;
  return { x: p.x + k * Math.sin(rad(p.proa)), y: p.y + k * Math.cos(rad(p.proa)), z: p.altFt + (razaoVerticalAtual(p) / 60) * t };
}

/** Avalia um par. Retorna o alerta mais grave (perda > previsto) ou null. */
export function stcaPar(p: Aeronave, q: Aeronave, prm: ParamSTCA): AlertaSTCA | null {
  for (let t = 0; t <= prm.horizontePrevisaoS; t += prm.passoPrevisaoS) {
    const s = estado(p, t), r = estado(q, t);
    const h = Math.hypot(s.x - r.x, s.y - r.y), v = Math.abs(s.z - r.z);
    if (h < prm.minHorizNm && v < prm.minVertFt)
      return { a: p.id, b: q.id, nivel: t === 0 ? 'perda' : 'previsto', emS: t, horizNm: h, vertFt: v };
  }
  return null;
}

/**
 * Todos os pares, com filtro grosso: só avalia pares que podem se aproximar dentro do horizonte
 * (distância atual ≤ mínimo + soma do que as duas voam no horizonte). Mantém O(n²) barato com 150 aeronaves.
 */
export function stca(lista: Aeronave[], prm: (a: Aeronave, b: Aeronave) => ParamSTCA): AlertaSTCA[] {
  const out: AlertaSTCA[] = [];
  for (let i = 0; i < lista.length; i++)
    for (let j = i + 1; j < lista.length; j++) {
      const p = lista[i], q = lista[j], m = prm(p, q);
      const alcance = m.minHorizNm + ((p.gsKt + q.gsKt) / 3600) * m.horizontePrevisaoS;
      if (Math.abs(p.x - q.x) > alcance || Math.abs(p.y - q.y) > alcance) continue;
      const al = stcaPar(p, q, m);
      if (al) out.push(al);
    }
  return out;
}

/**
 * Esteira radar na aproximação — ICAO Doc 4444 (PANS-ATM) 8.7.3.4, conferir edição vigente.
 * H→H 4, H→M 5, H→L 6, M→L 5 NM (prompt principal). Categoria Super (J, A380): J→H 6, J→M 7, J→L 8 NM —
 * mesmo item do Doc 4444; NÃO consta do prompt principal: validar antes de usar em avaliação.
 * Pares sem valor na tabela: vale o mínimo radar do setor.
 */
export const ESTEIRA_NM: Partial<Record<`${CategoriaEsteira}${CategoriaEsteira}`, number>> = {
  HH: 4, HM: 5, HL: 6, ML: 5, JH: 6, JM: 7, JL: 8,
};

export interface AlertaEsteira { lider: string; seguidor: string; grupoPista: string; espacamentoNm: number; exigidoNm: number; faltaNm: number }

/**
 * Chegadas no mesmo grupo de pista (pista única, ou paralelas < 760 m tratadas como uma — ver airports.json),
 * ordenadas pela distância até a cabeceira. Compara cada par consecutivo com o exigido.
 */
export function esteira(
  chegadas: { a: Aeronave; grupoPista: string; distThrNm: number }[], minRadarNm: number,
): AlertaEsteira[] {
  const grupos = new Map<string, typeof chegadas>();
  for (const c of chegadas) (grupos.get(c.grupoPista) ?? grupos.set(c.grupoPista, []).get(c.grupoPista)!).push(c);
  const out: AlertaEsteira[] = [];
  for (const [g, lista] of grupos) {
    lista.sort((u, v) => u.distThrNm - v.distThrNm);
    for (let i = 1; i < lista.length; i++) {
      const L = lista[i - 1], S = lista[i];
      const exigido = Math.max(minRadarNm, ESTEIRA_NM[`${L.a.esteira}${S.a.esteira}`] ?? 0);
      const esp = Math.hypot(L.a.x - S.a.x, L.a.y - S.a.y);
      if (esp < exigido) out.push({ lider: L.a.id, seguidor: S.a.id, grupoPista: g, espacamentoNm: esp, exigidoNm: exigido, faltaNm: exigido - esp });
    }
  }
  return out;
}
