/**
 * Medição do núcleo (valor INDICATIVO: container de nuvem, Node, sem GPU; não representa o console).
 * Um "tick" = passo cinemático de todas + STCA de todos os pares + setor dono de cada aeronave.
 * Orçamento de referência: 60 fps → 16,7 ms por quadro para TUDO (núcleo + desenho).
 * Uso: npx vite-node tests/bench_core.ts [n=150] [arquivo.geojson em data/, ex.: variantes/aip_vigente.geojson]
 * Sem arquivo: todos os volumes de data/airspace/ (espaço Padrão).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { PROJ_CRCEA_SE, carregarVolumes, novaAeronave, passo, setorDono, stca, STCA_TMA, STCA_ROTA } from '../core';

const n = Number(process.argv[2] ?? 150);
const dir = new URL('../data/airspace/', import.meta.url);
const arq = process.argv[3];
const vols = carregarVolumes(arq ? JSON.parse(readFileSync(new URL(`../data/${arq}`, import.meta.url), 'utf8')).features
  : readdirSync(dir).flatMap(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')).features), PROJ_CRCEA_SE);
// tráfego sintético reprodutível: área ~ 300 × 200 NM, níveis de 3.000 ft a FL390
let s = 42; const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const ac = Array.from({ length: n }, (_, i) => novaAeronave({
  id: `F${i}`, x: -150 + 300 * rnd(), y: -100 + 200 * rnd(), altFt: 3000 + Math.floor(rnd() * 37) * 1000, gsKt: 180 + 300 * rnd(), proa: 360 * rnd(),
}));
const prm = (a: typeof ac[0], b: typeof ac[0]) => (Math.min(a.altFt, b.altFt) < 19500 ? STCA_TMA : STCA_ROTA);
const tick = () => { for (const a of ac) passo(a, 1); const al = stca(ac, prm); let k = 0; for (const a of ac) if (setorDono(vols, a.x, a.y, a.altFt)) k++; return al.length + k; };
for (let i = 0; i < 50; i++) tick();                 // aquecimento do JIT
const ts: number[] = [];
for (let i = 0; i < 300; i++) { const t0 = performance.now(); tick(); ts.push(performance.now() - t0); }
ts.sort((a, b) => a - b);
const q = (p: number) => ts[Math.floor(p * (ts.length - 1))].toFixed(3);
console.log(`${arq ?? 'airspace/ (Padrão)'}: ${vols.length} volumes | n=${n} aeronaves | tick do núcleo: mediana ${q(0.5)} ms, p95 ${q(0.95)} ms, máx ${q(1)} ms | orçamento 60 fps: 16,7 ms`);
