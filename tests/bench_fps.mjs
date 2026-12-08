/**
 * Medição de fps da tela 2D (INDICATIVA: Chromium headless no container, renderização por software,
 * sem GPU — não representa o console). Critério de aceite do prompt principal: 60 fps com 150 aeronaves.
 * Uso: npm run build && node tests/bench_fps.mjs [n=150] [segundos=15] [png]
 * Serve dist/ num servidor estático local, abre ?n=N, espera aquecimento, coleta window.__metricas.
 */
import { createRequire } from 'node:module';
// Playwright pré-instalado no ambiente (global); em máquina própria: npm i -D playwright
const { chromium } = createRequire(import.meta.url)('playwright');
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const n = Number(process.argv[2] ?? 150), seg = Number(process.argv[3] ?? 15), png = process.argv[4];
const raiz = new URL('../dist/', import.meta.url).pathname;
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = createServer(async (req, res) => {
  try { const p = join(raiz, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    res.writeHead(200, { 'content-type': tipos[extname(p)] ?? 'application/octet-stream' }); res.end(await readFile(p)); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const porta = srv.address().port;
const nav = await chromium.launch();
const pg = await nav.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const erros = []; pg.on('pageerror', e => erros.push(String(e)));
await pg.goto(`http://127.0.0.1:${porta}/?n=${n}`);
await pg.waitForTimeout(3000);                                    // aquecimento
await pg.evaluate(() => { const m = window.__metricas; m.motorMs.length = 0; m.desenhoMs.length = 0; m.passoMs.length = 0; window.__fpsAm = []; setInterval(() => window.__fpsAm.push(m.fps), 1000); });
await pg.waitForTimeout(seg * 1000);
const r = await pg.evaluate(() => { const m = window.__metricas, q = (v, p) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(p * (s.length - 1))]; };
  return { fps: window.__fpsAm, desenhoMed: q(m.desenhoMs, .5), desenhoP95: q(m.desenhoMs, .95), motorMed: q(m.motorMs, .5), motorP95: q(m.motorMs, .95), passoMed: q(m.passoMs, .5), passoP95: q(m.passoMs, .95), passos: m.passoMs.length, quadros: m.desenhoMs.length }; });
if (png) await pg.screenshot({ path: png });
await nav.close(); srv.close();
const f = r.fps.sort((a, b) => a - b), med = f[Math.floor(f.length / 2)];
console.log(`n=${n} | fps por segundo: mín ${f[0]}, mediana ${med}, máx ${f.at(-1)} (${f.length} amostras) | quadros ${r.quadros}`);
console.log(`desenho por quadro: mediana ${r.desenhoMed.toFixed(2)} ms, p95 ${r.desenhoP95.toFixed(2)} ms | passo de 1 s do motor (${r.passos}): mediana ${r.passoMed.toFixed(2)} ms, p95 ${r.passoP95.toFixed(2)} ms | motor+desenho no pior quadro ≈ ${(r.passoP95 + r.desenhoP95).toFixed(2)} ms | orçamento 60 fps: 16,7 ms`);
console.log(erros.length ? `ERROS NA PÁGINA: ${erros.join(' | ')}` : 'sem erros na página');
