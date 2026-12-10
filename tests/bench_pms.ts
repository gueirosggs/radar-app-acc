/**
 * Medição do Point Merge de SBGR (antes = pms desligado, depois = ligado). Todos os setores automáticos.
 * Valor INDICATIVO do simulador, não do sistema real. Uso: npx vite-node tests/bench_pms.ts [horas=2] [seed=7]
 */
import './setup';
import { Simulacao, GEOMETRIA_PMS, distancia } from '../core';

const horas = Number(process.argv[2] ?? 2), seed = Number(process.argv[3] ?? 7);

function medir(pms: boolean) {
  const sim = new Simulacao({ n: 60, seed, pms, operador: null });
  const milhas = new Map<string, number>(), ultimo = new Map<string, { x: number; y: number }>();
  const pousos: { id: string; t: number; nm: number }[] = [];
  const vivos = new Map<string, { tr: (typeof sim.trafegos)[0] }>();
  const passagensMerge: number[] = [];
  let stcaSbgr = 0;
  for (let s = 0; s < horas * 3600; s++) {
    const antes = new Map(sim.trafegos.filter(t => t.destino === 'SBGR').map(t => [t.a.id, { i: t.i, n: t.rota.length, iM: t.rota.findIndex(f => f.nome === GEOMETRIA_PMS.merge.nome) }]));
    sim.passo1s();
    for (const t of sim.trafegos) {
      if (t.destino !== 'SBGR') continue;
      const p = ultimo.get(t.a.id);
      if (p) milhas.set(t.a.id, (milhas.get(t.a.id) ?? 0) + distancia(p.x, p.y, t.a.x, t.a.y));
      ultimo.set(t.a.id, { x: t.a.x, y: t.a.y });
      vivos.set(t.a.id, { tr: t });
      const a = antes.get(t.a.id);
      if (a && a.iM >= 0 && a.i <= a.iM && t.i > a.iM) passagensMerge.push(s);
    }
    // quem estava e sumiu pousou (a chegada termina na cabeceira e é regerada com outro indicativo)
    for (const [id, a] of antes) if (!sim.trafegos.some(t => t.a.id === id) && a.i >= a.n - 1) pousos.push({ id, t: s, nm: milhas.get(id) ?? 0 });
    const ids = new Set(sim.trafegos.filter(t => t.destino === 'SBGR').map(t => t.a.id));
    stcaSbgr += sim.alertasSTCA.filter(x => ids.has(x.a) || ids.has(x.b)).length;
  }
  const ts = pousos.map(p => p.t).sort((a, b) => a - b), dif = ts.slice(1).map((t, k) => t - ts[k]);
  const dm = passagensMerge.sort((a, b) => a - b).slice(1).map((t, k) => t - passagensMerge[k]);
  const med = (v: number[]) => v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
  return {
    pousos: pousos.length,
    milhasMedias: med(pousos.map(p => p.nm)).toFixed(1),
    intervaloPousoMin: dif.length ? Math.min(...dif) : NaN,
    intervaloPousoMedio: med(dif).toFixed(0),
    passagensMerge: passagensMerge.length,
    intervaloMergeMin: dm.length ? Math.min(...dm) : NaN,
    stcaParSegundoComSbgr: stcaSbgr,
  };
}

console.log(`Point Merge SBGR — n=60, seed=${seed}, ${horas} h simuladas, todos os setores automáticos`);
console.log('antes (pms desligado):', JSON.stringify(medir(false)));
console.log('depois (pms ligado):  ', JSON.stringify(medir(true)));
