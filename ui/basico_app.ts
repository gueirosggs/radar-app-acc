/**
 * Tela do bloco básico ATM002 (basico.html): exercícios de valores estimados (A1–A4, velocidade, ETO) e
 * A5 rosa dos ventos interativo. Lógica e limiares: training/basico.ts; A5: training/a5_rosa.ts (mesmo motor
 * e mesma ordem de operações da referência). Saída: evidências para a ficha eletrônica (ficha.html).
 * Documentação: docs/bloco_basico_atm002.md. Evidência formativa: não reprova sozinho.
 */
import {
  BASICO, NOMES_TIPO, UNIDADE, corrigir, evidenciasBasico, gerarItens, nivelCurva, resumir,
  type Item, type NivelN, type Resposta, type TipoItem,
} from '../training/basico';
import {
  CONFIG_A5_PADRAO, iniciarA5, instruirA5, limiteA5S, passoA5, resultadoA5, terminouA5,
  type AeronaveA5, type EstadoA5,
} from '../training/a5_rosa';
import { avaliarA5 } from '../assessment/a5_avaliacao';
import { difAngular, distancia, norm360, rad, rumo } from '../core/geo';

const cv = document.querySelector<HTMLCanvasElement>('#cv')!;
const ctx = cv.getContext('2d')!;
const painel = document.querySelector<HTMLElement>('#painel')!;
const fmt = (v: number, c = 1) => v.toFixed(c).replace('.', ',');
const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));

type Modo = TipoItem | 'a5';
const st = {
  modo: 'proa' as Modo, itens: [] as Item[], i: 0, respostas: [] as Resposta[], inicioMs: 0, itemMs: 0,
  semente: 1, ultimo: null as Resposta | null, clique: null as { x: number; y: number } | null,
  estudoAte: 0,
  a5: null as EstadoA5 | null, a5sel: null as AeronaveA5 | null, a5mult: 4, a5acum: 0, a5angulos: [] as number[],
  a5linhas: [] as [string, string][], ultimoQuadro: 0,
};

painel.innerHTML = `<h1>Bloco básico ATM002</h1>
<p class="fonte">Valores estimados e vetoração. Tela norte magnético em cima, anéis a cada ${BASICO.aneisNm} NM, alcance ${BASICO.raioTelaNm} NM. Itens fictícios.</p>
<h2>Exercício</h2>
<div class="lin"><label for="modo">Tipo</label><select id="modo">
  ${(['proa', 'distancia', 'rumo', 'velocidade', 'eto', 'mapa'] as TipoItem[]).map(t => `<option value="${t}">${NOMES_TIPO[t]}</option>`).join('')}
  <option value="a5">A5 Rosa dos ventos (vetoração)</option></select></div>
<div id="cfgItens"><div class="lin"><label for="qtd">Itens</label><input id="qtd" type="number" min="1" max="50" value="10"></div>
<div class="lin"><label for="sem">Semente</label><input id="sem" type="number" min="1" value="1"><span class="fonte">mesma semente = mesmos itens</span></div></div>
<div id="cfgA5" hidden>
  <div class="lin"><label for="a5n">Aeronaves</label><select id="a5n"><option>4</option><option>8</option></select></div>
  <div class="lin"><label for="a5r">Distância</label><select id="a5r"><option value="50">50 NM</option><option value="30">30 NM</option></select></div>
  <div class="lin"><label for="a5m">Mínimo</label><select id="a5m"><option value="5">5 NM</option><option value="3">3 NM</option></select></div>
  <div class="lin"><label for="a5x">Ritmo</label><select id="a5x"><option value="1">tempo real</option><option value="4" selected>4×</option><option value="8">8×</option><option value="16">16×</option></select></div>
</div>
<div class="lin"><button id="ini" class="pri" type="button">Iniciar</button><button id="fim" type="button">Encerrar</button></div>
<div id="q" hidden>
  <div id="prog" class="fonte"></div><div id="pergunta"></div>
  <div class="lin" id="linResp"><input id="resp" type="text" inputmode="decimal" autocomplete="off" aria-label="Resposta"><span id="uni"></span><button id="ok" class="pri" type="button">Responder</button></div>
  <div id="a5cmd" hidden>
    <div class="lin"><span id="a5selTxt" class="fonte">Clique numa aeronave.</span></div>
    <div class="lin"><input id="a5in" type="text" placeholder="090 · D30 · E20" aria-label="Instrução: proa (3 dígitos) ou curva D/E graus"><button id="a5ok" type="button">Instruir</button><button id="a5gate" type="button">Direto ao gate</button></div>
    <div id="a5info" class="fb"></div>
  </div>
  <div id="fb" class="fb" aria-live="polite"></div>
</div>
<h2>Resultado da sessão</h2><div id="res" class="fb">—</div>
<div class="lin"><button id="exp" type="button">Exportar evidências</button><button id="limpar" type="button">Limpar resultados</button><a class="botao" href="./ficha.html" target="_blank" rel="noopener">Abrir ficha</a><a class="botao" href="./index.html">Simulador</a></div>
<p class="fonte">Limiares: ICEA ATM002 (Manual do Instrutor 2015, do Aluno 2021), conferir edição vigente. Proa/rumo N1 &lt; 5°, N2 5–10°, N3 ≥ 10°; distância até 15 NM N1 &lt; 2, N2 2–4, N3 ≥ 4 NM; acima de 15 NM N1 &lt; 3, N2 3–6, N3 ≥ 6 NM; velocidade N1 ≤ 10%, N2 ≤ 20%; ETO N1 &lt; 1 min, N2 1–2 min, N3 ≥ 3 min. Evidência formativa: não reprova sozinho; decide o instrutor.</p>`;

const $ = <T extends HTMLElement>(s: string) => painel.querySelector<T>(s)!;
const modoSel = $<HTMLSelectElement>('#modo');
modoSel.addEventListener('change', () => { $('#cfgA5').hidden = modoSel.value !== 'a5'; $('#cfgItens').hidden = modoSel.value === 'a5'; });

// ---------- geometria da tela ----------
function escala() {
  const w = cv.clientWidth, h = cv.clientHeight, r = Math.min(w, h) / 2 - 24;
  return { cx: w / 2, cy: h / 2, k: r / BASICO.raioTelaNm };
}
const px = (x: number, y: number) => { const e = escala(); return [e.cx + x * e.k, e.cy - y * e.k] as const; };
const nm = (X: number, Y: number) => { const e = escala(); return { x: (X - e.cx) / e.k, y: (e.cy - Y) / e.k }; };

function fundo() {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0a0c0e'; ctx.fillRect(0, 0, w, h);
  const e = escala();
  ctx.strokeStyle = '#26303a'; ctx.lineWidth = 1; ctx.fillStyle = '#5d6b78'; ctx.font = '11px ui-monospace,Menlo,monospace';
  for (let r = BASICO.aneisNm; r <= BASICO.raioTelaNm; r += BASICO.aneisNm) {
    ctx.beginPath(); ctx.arc(e.cx, e.cy, r * e.k, 0, 2 * Math.PI); ctx.stroke();
    ctx.fillText(String(r), e.cx + 3, e.cy - r * e.k + 12);
  }
  ctx.beginPath(); ctx.moveTo(e.cx - 6, e.cy); ctx.lineTo(e.cx + 6, e.cy); ctx.moveTo(e.cx, e.cy - 6); ctx.lineTo(e.cx, e.cy + 6); ctx.stroke();
  ctx.fillStyle = '#9aa3ab'; ctx.fillText('N(M)', e.cx - 12, e.cy - BASICO.raioTelaNm * e.k - 8);
}
function alvo(x: number, y: number, proa: number, gsKt: number, rotulo: string, cor = '#7fe0ff', historico = true) {
  const [X, Y] = px(x, y);
  if (historico && gsKt > 0) {
    ctx.fillStyle = '#4a7f93';
    for (let i = 1; i <= BASICO.pontosHistorico; i++) {
      const d = gsKt * BASICO.historicoS * i / 3600;
      const [hx, hy] = px(x - d * Math.sin(rad(proa)), y - d * Math.cos(rad(proa)));
      ctx.beginPath(); ctx.arc(hx, hy, 2, 0, 2 * Math.PI); ctx.fill();
    }
  }
  ctx.strokeStyle = cor; ctx.lineWidth = 1.5; ctx.strokeRect(X - 4, Y - 4, 8, 8);
  ctx.fillStyle = cor; ctx.font = '12px ui-monospace,Menlo,monospace'; ctx.fillText(rotulo, X + 8, Y - 8);
}
function fixo(x: number, y: number, nome: string, cor = '#c9c27a') {
  const [X, Y] = px(x, y);
  ctx.strokeStyle = cor; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X, Y - 6); ctx.lineTo(X + 5, Y + 4); ctx.lineTo(X - 5, Y + 4); ctx.closePath(); ctx.stroke();
  if (nome) { ctx.fillStyle = cor; ctx.font = '11px ui-monospace,Menlo,monospace'; ctx.fillText(nome, X + 7, Y + 4); }
}

function desenharItem(it: Item) {
  if (it.tipo === 'rumo') {
    const [a, b] = it.fixos; const [ax, ay] = px(a.x, a.y), [bx, by] = px(b.x, b.y);
    ctx.strokeStyle = '#8a8f60'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    fixo(a.x, a.y, ''); fixo(b.x, b.y, '');
    const mx = (ax + bx) / 2, my = (ay + by) / 2, ang = Math.atan2(by - ay, bx - ax);
    ctx.fillStyle = '#d8d27f'; ctx.beginPath(); ctx.moveTo(mx + 10 * Math.cos(ang), my + 10 * Math.sin(ang));
    ctx.lineTo(mx + 7 * Math.cos(ang + 2.5), my + 7 * Math.sin(ang + 2.5)); ctx.lineTo(mx + 7 * Math.cos(ang - 2.5), my + 7 * Math.sin(ang - 2.5)); ctx.fill();
  } else if (it.tipo === 'mapa') {
    const estudando = performance.now() < st.estudoAte;
    if (estudando) for (const f of it.fixos) fixo(f.x, f.y, f.nome);
  } else {
    for (const f of it.fixos) fixo(f.x, f.y, f.nome);
    for (const a of it.alvos) alvo(a.x, a.y, a.proa, a.gsKt, it.tipo === 'eto' ? `${a.rotulo} ${a.gsKt}kt` : a.rotulo, '#7fe0ff', a.gsKt > 0);
  }
  // retorno visual da última resposta do mapa
  if (st.ultimo && st.ultimo.item === it && it.tipo === 'mapa' && st.clique) {
    const f = it.fixos.find(f => f.nome === it.alvoMapa)!;
    fixo(f.x, f.y, f.nome, '#5fd38d');
    const [X, Y] = px(st.clique.x, st.clique.y); ctx.strokeStyle = '#ff8c00'; ctx.beginPath(); ctx.arc(X, Y, 5, 0, 2 * Math.PI); ctx.stroke();
  }
}

function desenharA5(e: EstadoA5) {
  const meia = e.cfg.meiaLarguraGateNm;
  for (const a of e.ac) {
    // gate: segmento perpendicular ao curso inicial, centrado em (gx, gy)
    const ux = Math.sin(rad(a.cursoInicial)), uy = Math.cos(rad(a.cursoInicial));
    const [g1x, g1y] = px(a.gx - uy * meia, a.gy + ux * meia), [g2x, g2y] = px(a.gx + uy * meia, a.gy - ux * meia);
    ctx.strokeStyle = a.gate === true ? '#5fd38d' : a.gate === false ? '#ff5a4f' : '#6d7a3a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(g1x, g1y); ctx.lineTo(g2x, g2y); ctx.stroke();
    ctx.fillStyle = '#6d7a3a'; ctx.font = '10px ui-monospace,Menlo,monospace'; ctx.fillText(a.id, (g1x + g2x) / 2 + 4, (g1y + g2y) / 2 - 4);
  }
  for (const a of e.ac) {
    if (a.gate !== null) continue;
    const sel = a === st.a5sel;
    alvo(a.x, a.y, a.proa, a.gsKt, `${a.id} ${String(Math.round(norm360(a.proa))).padStart(3, '0')}`, sel ? '#ff8c00' : '#7fe0ff');
    // vetor de 1 min
    const d = a.gsKt / 60, [X, Y] = px(a.x, a.y), [vx, vy] = px(a.x + d * Math.sin(rad(a.proa)), a.y + d * Math.cos(rad(a.proa)));
    ctx.strokeStyle = sel ? '#ff8c00' : '#4fa3bf'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(vx, vy); ctx.stroke();
  }
}

function quadro(t: number) {
  fundo();
  if (st.modo === 'a5' && st.a5) {
    const dt = st.ultimoQuadro ? Math.min(0.25, (t - st.ultimoQuadro) / 1000) : 0;
    st.a5acum += dt * st.a5mult;
    while (st.a5acum >= st.a5.cfg.passoS && !fimA5()) { passoA5(st.a5); st.a5acum -= st.a5.cfg.passoS; }
    desenharA5(st.a5); infoA5();
    if (fimA5()) concluirA5();
  } else if (st.itens[st.i]) desenharItem(st.itens[st.i]);
  st.ultimoQuadro = t;
  requestAnimationFrame(quadro);
}

// ---------- sessão de itens ----------
function iniciar() {
  st.modo = modoSel.value as Modo; st.ultimo = null; st.clique = null;
  if (!st.inicioMs) st.inicioMs = performance.now();
  $('#q').hidden = false; $('#fb').textContent = '';
  st.semente = Math.max(1, Math.floor(Number($<HTMLInputElement>('#sem').value) || 1));
  if (st.modo === 'a5') { iniciarA5Tela(); return; }
  st.a5 = null; $('#a5cmd').hidden = true; $('#linResp').hidden = st.modo === 'mapa';
  const qtd = Math.min(50, Math.max(1, Math.floor(Number($<HTMLInputElement>('#qtd').value) || 10)));
  st.itens = gerarItens(st.modo, qtd, st.semente); st.i = 0;
  if (st.modo === 'mapa') st.estudoAte = performance.now() + BASICO.estudoMapaS * 1000;
  mostrar();
}
function mostrar() {
  const it = st.itens[st.i];
  if (!it) { concluir(); return; }
  st.itemMs = performance.now();
  $('#prog').textContent = `${NOMES_TIPO[it.tipo]} · item ${it.n} de ${st.itens.length}`;
  const estudo = it.tipo === 'mapa' && performance.now() < st.estudoAte;
  $('#pergunta').textContent = estudo ? `Memorize os fixos (${BASICO.estudoMapaS} s)…` : it.pergunta;
  if (estudo) setTimeout(mostrar, st.estudoAte - performance.now() + 50);
  $('#uni').textContent = UNIDADE[it.tipo];
  const r = $<HTMLInputElement>('#resp'); r.value = ''; if (it.tipo !== 'mapa') r.focus();
}
function linhaFb(r: Resposta) {
  const u = UNIDADE[r.item.tipo];
  const real = r.item.tipo === 'proa' || r.item.tipo === 'rumo' ? String(Math.round(r.item.real)).padStart(3, '0') : fmt(r.item.real);
  return r.item.tipo === 'mapa'
    ? `Item ${r.item.n}: ${r.item.alvoMapa} — erro ${fmt(r.erro)} NM`
    : `Item ${r.item.n}: real ${real} ${u} · resposta ${fmt(r.valor, r.item.tipo === 'eto' ? 1 : 0)} · erro ${fmt(r.erro)} ${u} → ${r.nivel}${r.semFaixa ? ' (2–3 min: sem faixa no manual)' : ''}`;
}
function responder(valor: number) {
  const it = st.itens[st.i]; if (!it || !Number.isFinite(valor)) return;
  const r = corrigir(it, valor, (performance.now() - st.itemMs) / 1000);
  st.respostas.push(r); st.ultimo = r;
  const fb = $('#fb'); fb.innerHTML = `<span class="${r.nivel}">${esc(linhaFb(r))}</span>`;
  st.i++;
  setTimeout(() => { st.clique = null; mostrar(); }, it.tipo === 'mapa' ? 1500 : 400);
}
$('#ok').addEventListener('click', () => responder(Number($<HTMLInputElement>('#resp').value.replace(',', '.'))));
$('#resp').addEventListener('keydown', ev => { if ((ev as KeyboardEvent).key === 'Enter') $('#ok').click(); });

function concluir() {
  $('#pergunta').textContent = 'Sessão concluída.'; $('#prog').textContent = '';
  mostrarResultado();
}
/** Resultado acumulado de todos os exercícios desde a última limpeza (é o que vai para a exportação). */
function mostrarResultado() {
  const s = resumir(st.respostas);
  $('#res').innerHTML = (st.respostas.length ? `<table><thead><tr><th>Tipo</th><th>Itens</th><th class="N1">N1</th><th class="N2">N2</th><th class="N3">N3</th><th>Erro médio</th></tr></thead><tbody>${
    s.porTipo.map(t => `<tr><td>${esc(NOMES_TIPO[t.tipo])}</td><td>${t.itens}</td><td>${t.tipo === 'mapa' ? '—' : t.n1}</td><td>${t.tipo === 'mapa' ? '—' : t.n2}</td><td>${t.tipo === 'mapa' ? '—' : t.n3}</td><td>${fmt(t.erroMedioAbs)} ${UNIDADE[t.tipo]}</td></tr>`).join('')
  }</tbody></table><p>${s.n3Total} N3${s.objetivoNaoAtingidoIndicativo ? ' — 4 ou mais: objetivo não atingido (indicativo; decide o instrutor)' : ''}</p>
  <details><summary>Itens</summary>${st.respostas.map(r => `<div class="${r.nivel}">${esc(linhaFb(r))}</div>`).join('')}</details>` : '')
    + st.a5linhas.map(([, l]) => `<div>${esc(l)}</div>`).join('') || '—';
}

// ---------- A5 interativo ----------
function iniciarA5Tela() {
  const n = Number($<HTMLSelectElement>('#a5n').value) as 4 | 8, R = Number($<HTMLSelectElement>('#a5r').value);
  st.a5 = iniciarA5({ ...CONFIG_A5_PADRAO, n, distanciaNm: R, minimoSeparacaoNm: Number($<HTMLSelectElement>('#a5m').value) });
  st.a5mult = Number($<HTMLSelectElement>('#a5x').value); st.a5acum = 0; st.a5sel = null; st.a5angulos = []; st.itens = [];
  $('#linResp').hidden = true; $('#a5cmd').hidden = false;
  $('#prog').textContent = `A5 · ${n} aeronaves a ${R} NM · FL${CONFIG_A5_PADRAO.nivelFL} · ${CONFIG_A5_PADRAO.velocidadeKt} kt`;
  $('#pergunta').textContent = 'Leve todas ao gate oposto sem perder a separação.';
}
const fimA5 = () => !!st.a5 && (terminouA5(st.a5) || st.a5.passos * st.a5.cfg.passoS >= limiteA5S(st.a5.cfg));
function infoA5() {
  const e = st.a5!; const t = e.passos * e.cfg.passoS;
  $('#a5info').textContent = `t ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} · menor separação ${Number.isFinite(e.sepMin) ? fmt(e.sepMin) : '—'} NM (mín. ${e.cfg.minimoSeparacaoNm}) · instruções ${e.ac.reduce((s, a) => s + a.instrucoesRecebidas, 0)}`;
}
function instruir(texto: string | 'gate') {
  const a = st.a5sel; if (!st.a5 || !a || a.gate !== null) return;
  let alvo: number;
  if (texto === 'gate') { alvo = rumo(a.x, a.y, a.gx, a.gy); instruirA5(a, { tipo: 'direto_gate' }); }
  else {
    const m = texto.trim().toUpperCase().match(/^([DE])\s*(\d{1,3})$|^(\d{3})$/);
    if (!m) { $('#fb').textContent = 'Use 3 dígitos para proa (ex.: 090) ou D/E e graus para curva (ex.: D30).'; return; }
    if (m[3]) { alvo = norm360(Number(m[3])); instruirA5(a, { tipo: 'proa', proa: alvo }); }
    else { const g = Number(m[2]) * (m[1] === 'D' ? 1 : -1); alvo = norm360(a.proa + g); instruirA5(a, { tipo: 'curva', graus: g }); }
  }
  const ang = Math.abs(difAngular(a.proa, alvo)); st.a5angulos.push(ang);
  const nv = nivelCurva(ang);
  $('#fb').innerHTML = `<span class="${nv}">${a.id}: proa ${String(Math.round(alvo)).padStart(3, '0')} · curva ${fmt(ang, 0)}° → ${nv}</span>`;
  $<HTMLInputElement>('#a5in').value = '';
}
$('#a5ok').addEventListener('click', () => instruir($<HTMLInputElement>('#a5in').value));
$('#a5in').addEventListener('keydown', ev => { if ((ev as KeyboardEvent).key === 'Enter') $('#a5ok').click(); });
$('#a5gate').addEventListener('click', () => instruir('gate'));
function concluirA5() {
  const e = st.a5!; st.a5 = null; const completo = terminouA5(e);
  const r = resultadoA5(e), av = avaliarA5(r, e.cfg);
  const cont = (n: NivelN) => st.a5angulos.filter(g => nivelCurva(g) === n).length;
  const linha = `${e.cfg.n} anv ${e.cfg.distanciaNm} NM, mín. ${e.cfg.minimoSeparacaoNm} NM: ${completo ? '' : 'encerrado antes do fim · '}${av.sucesso ? 'sucesso' : 'não atingido'} · no gate ${r.noGate}/${r.total} · menor separação ${fmt(r.separacaoMinimaNm)} NM${av.perdaSeparacao ? ' (PERDA)' : ''} · instruções/anv ${fmt(av.instrucoesPorAeronave)} (${av.classificacaoInstrucoes.replace(/_/g, ' ')}) · curvas N1 ${cont('N1')} · N2 ${cont('N2')} · N3 ${cont('N3')}`;
  st.a5linhas.push(['A5 Rosa dos ventos', linha]);
  $('#pergunta').textContent = 'A5 concluído.'; $('#a5cmd').hidden = true;
  mostrarResultado();
}

// ---------- cliques na tela ----------
cv.addEventListener('click', ev => {
  const b = cv.getBoundingClientRect(), p = nm(ev.clientX - b.left, ev.clientY - b.top);
  if (st.modo === 'a5' && st.a5) {
    const vivo = st.a5.ac.filter(a => a.gate === null);
    const perto = vivo.sort((a, c) => distancia(p.x, p.y, a.x, a.y) - distancia(p.x, p.y, c.x, c.y))[0];
    if (perto && distancia(p.x, p.y, perto.x, perto.y) * escala().k < 20) {
      st.a5sel = perto; $('#a5selTxt').textContent = `Selecionada: ${perto.id} (proa ${String(Math.round(norm360(perto.proa))).padStart(3, '0')})`;
      $<HTMLInputElement>('#a5in').focus();
    }
    return;
  }
  const it = st.itens[st.i];
  if (it?.tipo === 'mapa' && performance.now() >= st.estudoAte && !st.clique) {
    const f = it.fixos.find(f => f.nome === it.alvoMapa)!;
    st.clique = p; responder(distancia(p.x, p.y, f.x, f.y));
  }
});

$('#ini').addEventListener('click', iniciar);
$('#limpar').addEventListener('click', () => { st.respostas = []; st.a5linhas = []; st.inicioMs = 0; mostrarResultado(); });
$('#fim').addEventListener('click', () => { if (st.a5) concluirA5(); else if (st.itens.length) { st.i = st.itens.length; concluir(); } });
$('#exp').addEventListener('click', () => {
  const ev = evidenciasBasico(st.respostas, (performance.now() - st.inicioMs) / 1000, st.semente);
  ev.resumo.push(...st.a5linhas);
  if (st.a5linhas.length) ev.contagem.a5_tentativas = st.a5linhas.length;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(ev, null, 1)], { type: 'application/json' }));
  a.download = `evidencias_basico_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}.json`; a.click(); URL.revokeObjectURL(a.href);
});
requestAnimationFrame(quadro);
