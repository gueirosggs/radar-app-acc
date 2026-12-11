/** Bench da grade SIROS: tempo portão→pouso medido no motor, carga simultânea e custo do passo. `npx vite-node tests/bench_grade.ts` */
import { readFileSync } from 'node:fs';
import gradeJson from '../data/siros_grade.json';
import { gradeParaRoteiro, type Grade } from '../core/grade';
import { Simulacao } from '../core/cenario';
import { definirDesempenhoPadrao, ProvedorOpenAP } from '../core/desempenho';

definirDesempenhoPadrao(new ProvedorOpenAP(JSON.parse(readFileSync('public/openap/wrap.json', 'utf8'))));
const G = gradeJson as unknown as Grade;
for (const [ini, dur] of [[600, 60], [600, 90]] as const) {
  const { roteiro, linhas } = gradeParaRoteiro(G, { perfil: 'UTIL', inicioMinUtc: ini, duracaoMin: dur });
  const s = new Simulacao({ roteiro, seed: 1 });
  const ms: number[] = []; let maxN = 0;
  for (let k = 0; k < (dur + 30) * 60; k++) { const t = performance.now(); s.passo1s(); ms.push(performance.now() - t); maxN = Math.max(maxN, s.trafegos.length); }
  const ent = new Map([...s.acomp!.aeronaves].filter(([, a]) => a.fluxo === 'chegada').map(([id, a]) => [id, a.entrouS]));
  const pousos = s.acomp!.pousos.filter(p => ent.has(p.id));
  const pp = pousos.map(p => (p.tS - ent.get(p.id)!) / 60).sort((a, b) => a - b);
  const porAero = new Map<string, number[]>();
  for (const p of pousos) { const g = p.grupo.split(' ')[0]; porAero.set(g, [...(porAero.get(g) ?? []), (p.tS - ent.get(p.id)!) / 60]); }
  ms.sort((a, b) => a - b);
  const q = (v: number[], f: number) => v[Math.floor((v.length - 1) * f)];
  console.log(`janela ${ini / 60}h UTC ${dur} min: itens ${roteiro.itens.length} (${['ARR', 'DEP', 'PTE', 'SOB'].map(m => `${m} ${linhas.filter(l => l.mov === m).length}`).join(', ')}); simultâneas máx ${maxN}`);
  const perdas = new Set(s.log.lista('stca').map(e => String(e.dados?.chave)).filter(c => c.endsWith(':perda')));
  console.log(`  pares STCA com perda de separação (sem controle humano): ${perdas.size}`);
  console.log(`  portão→pouso (min): n ${pp.length}, mediana ${q(pp, 0.5).toFixed(1)}, p10 ${q(pp, 0.1).toFixed(1)}, p90 ${q(pp, 0.9).toFixed(1)}; por aeródromo: ${[...porAero].map(([a, v]) => `${a} ${q(v.sort((x, y) => x - y), 0.5).toFixed(1)}`).join(', ')}`);
  console.log(`  passo1s (ms): mediana ${q(ms, 0.5).toFixed(2)}, p95 ${q(ms, 0.95).toFixed(2)}, máx ${ms[ms.length - 1].toFixed(2)}`);
}
