/**
 * Revisualização radar de uma ocorrência (pacote de ui/ocorrencias_ui.ts): reproduz as varreduras gravadas, uma a
 * uma (como a gravação radar do órgão), com o par envolvido em destaque, a distância entre eles, os setores do
 * espaço usado e a transcrição da fonia sincronizada. Também abre um pacote baixado (JSON).
 */
import { ESPACOS } from '../core/cenario';
import { CATEGORIA_ICAO, type Quadro } from '../core/acas';
import { hhmm, utcParaLocal } from '../core/grade';
import { CHAVE_REVIS, type PacoteRevisualizacao } from './ocorrencias_ui';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const cv = $<HTMLCanvasElement>('cv'), ctx = cv.getContext('2d')!;
let P: PacoteRevisualizacao | null = null, k = 0, tocando = false, ultimo = 0;

function hora(tS: number) {
  const t = `T+${String(Math.floor(tS / 60)).padStart(2, '0')}:${String(Math.floor(tS % 60)).padStart(2, '0')}`;
  if (P?.inicioUtcMin == null) return t;
  const m = P.inicioUtcMin + tS / 60;
  return `${t} · ${hhmm(m)}:${String(Math.floor(tS % 60)).padStart(2, '0')}Z (${hhmm(utcParaLocal(m))}L)`;
}

function carregar(p: PacoteRevisualizacao) {
  P = p; k = 0; tocando = false;
  const o = p.ocorrencia, cls = o.classificacao === 'risco crítico' ? 'crit' : o.classificacao === 'risco potencial' ? 'pot' : '';
  $('cab').innerHTML = `<h1>Revisualização radar — ${esc(o.id)}: ${esc(o.par.join(' × '))}</h1>
    <span class="${cls}">${esc(o.classificacao)}</span> (preliminar, ICA 81-4/2026 art. 4º; OACI ${esc(CATEGORIA_ICAO[o.classificacao])}) ·
    aviso ${o.aviso ?? 'nenhum (perda de separação)'} · menor ${o.menor.hNm.toFixed(2).replace('.', ',')} NM / ${Math.round(o.menor.vFt)} ft em ${esc(hora(o.menor.tS))} ·
    mínimo ${o.minimoNm} NM / ${o.minimoFt} ft · órgãos ${esc(o.orgaos.join(', ') || '—')}<br>
    <span class="mut">Sensor: ${esc(o.sensor?.tipo ?? 'radar')} (varredura ${o.sensor?.periodoVarreduraS ?? '—'} s). ${esc(o.sensor?.adsb ?? '')}. Cenário ${esc(p.cenario)}, espaço ${esc(p.espaco)}.
    Gerado ${esc(p.geradoEm)}. Evidência para a apuração — não é veredito.</span>
    <div id="fonia" style="max-height:110px;overflow:auto;margin-top:4px;font-size:12px"></div>`;
  $<HTMLInputElement>('tl').max = String(Math.max(0, (o.quadros?.length ?? 1) - 1));
  desenhar();
}

function desenhar() {
  const r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0d0f11'; ctx.fillRect(0, 0, r.width, r.height);
  if (!P?.ocorrencia.quadros?.length) { ctx.fillStyle = '#9aa3ab'; ctx.fillText('Sem pacote: abra pela lista de ocorrências do simulador ou escolha um arquivo.', 20, 30); return; }
  const o = P.ocorrencia, Q = o.quadros!, q: Quadro = Q[k];
  // enquadramento: trajetória do par em toda a janela + 8 NM
  const pts = Q.flatMap(x => x.p.filter(p => o.par.includes(p[0])));
  const xs = pts.map(p => p[1]), ys = pts.map(p => p[2]);
  const x0 = Math.min(...xs) - 8, x1 = Math.max(...xs) + 8, y0 = Math.min(...ys) - 8, y1 = Math.max(...ys) + 8;
  const esc_ = Math.min(r.width / (x1 - x0), r.height / (y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const T = (x: number, y: number) => [r.width / 2 + (x - cx) * esc_, r.height / 2 - (y - cy) * esc_] as const;
  // setores do espaço usado
  const esp = ESPACOS.find(e => e.id === P!.espaco) ?? ESPACOS[0];
  ctx.strokeStyle = '#2f4a5a'; ctx.lineWidth = 1;
  for (const v of esp.volumes) for (const an of v.aneis) { ctx.beginPath(); an.forEach((p, i) => { const [a, b] = T(p.x, p.y); if (i) ctx.lineTo(a, b); else ctx.moveTo(a, b); }); ctx.closePath(); ctx.stroke(); }
  // escala 5 NM
  ctx.strokeStyle = '#9aa3ab'; const [ex, ey] = [20, r.height - 20]; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + 5 * esc_, ey); ctx.stroke();
  ctx.fillStyle = '#9aa3ab'; ctx.font = '11px system-ui'; ctx.fillText('5 NM', ex, ey - 4);
  // rastro (5 varreduras anteriores) e plotes
  for (let j = Math.max(0, k - 5); j <= k; j++) for (const p of Q[j].p) {
    const env = o.par.includes(p[0]), [a, b] = T(p[1], p[2]);
    ctx.fillStyle = env ? '#ff5a4f' : '#c8d0d8'; ctx.globalAlpha = j === k ? 1 : 0.25 + 0.1 * (j - k + 5);
    ctx.beginPath(); ctx.arc(a, b, j === k ? 3.5 : 2, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.font = '12px ui-monospace,monospace';
  for (const p of q.p) {
    const env = o.par.includes(p[0]), [a, b] = T(p[1], p[2]);
    ctx.fillStyle = env ? '#ff5a4f' : '#e6e9ec';
    ctx.fillText(`${p[0]} ${p[7] ?? 'R'}`, a + 6, b - 14); ctx.fillText(`${String(Math.round(p[3] / 100)).padStart(3, '0')} ${Math.round(p[4] / 10)}`, a + 6, b - 2);
  }
  const A = q.p.find(p => p[0] === o.par[0]), B = q.p.find(p => p[0] === o.par[1]);
  if (A && B) {
    const [a1, b1] = T(A[1], A[2]), [a2, b2] = T(B[1], B[2]), h = Math.hypot(A[1] - B[1], A[2] - B[2]), v = Math.abs(A[3] - B[3]);
    const perda = h < o.minimoNm && v < o.minimoFt;
    ctx.strokeStyle = perda ? '#ff5a4f' : '#ffd60a'; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(a1, b1); ctx.lineTo(a2, b2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = ctx.strokeStyle; ctx.fillText(`${h.toFixed(2).replace('.', ',')} NM / ${Math.round(v)} ft${perda ? ' — abaixo do mínimo' : ''}`, (a1 + a2) / 2 + 8, (b1 + b2) / 2);
  }
  $('hora').textContent = `${hora(q.tS)} · varredura ${k + 1}/${Q.length}`;
  $<HTMLInputElement>('tl').value = String(k);
  // fonia até o instante
  const f = (o.comunicacoes ?? []).filter(c => c.tS <= q.tS);
  const fo = $('fonia');
  if (fo) fo.innerHTML = f.length ? f.map(c => `<div class="${c.envolve ? '' : 'mut'}">${esc(hora(c.tS))} — ${esc(c.texto)}</div>`).join('') : '<span class="mut">Fonia: nada registrado até aqui.</span>';
  if (fo) fo.scrollTop = fo.scrollHeight;
}

function laco(t: number) {
  if (tocando && P?.ocorrencia.quadros) {
    const per = (P.ocorrencia.sensor?.periodoVarreduraS ?? 4.5) * 1000 / Number($<HTMLSelectElement>('vel').value);
    if (t - ultimo >= per) { ultimo = t; if (k < P.ocorrencia.quadros.length - 1) { k++; desenhar(); } else { tocando = false; $('play').textContent = '▶ Reproduzir'; } }
  }
  requestAnimationFrame(laco);
}
$('play').addEventListener('click', () => { tocando = !tocando; $('play').textContent = tocando ? '⏸ Pausar' : '▶ Reproduzir'; });
$('ant').addEventListener('click', () => { k = Math.max(0, k - 1); desenhar(); });
$('prox').addEventListener('click', () => { k = Math.min((P?.ocorrencia.quadros?.length ?? 1) - 1, k + 1); desenhar(); });
$('tl').addEventListener('input', () => { k = Number($<HTMLInputElement>('tl').value); desenhar(); });
$<HTMLInputElement>('arq').addEventListener('change', async ev => {
  const f = (ev.target as HTMLInputElement).files?.[0]; if (!f) return;
  try { carregar(JSON.parse(await f.text()) as PacoteRevisualizacao); } catch (e) { $('cab').textContent = `Arquivo não lido: ${(e as Error).message}`; }
});
addEventListener('resize', desenhar);
try { const j = localStorage.getItem(CHAVE_REVIS); if (j) carregar(JSON.parse(j)); else desenhar(); } catch { desenhar(); }
Object.assign(window, { __revis: { obter: () => ({ k, n: P?.ocorrencia.quadros?.length ?? 0, id: P?.ocorrencia.id }) } });
requestAnimationFrame(laco);
