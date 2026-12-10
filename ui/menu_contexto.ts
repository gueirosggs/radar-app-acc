/**
 * Menu de alterações (botão direito num alvo ou etiqueta da tela 2D).
 *
 * Reúne o que o controlador muda numa aeronave sem ir ao painel: proa (com sentido), nível, velocidade, direto
 * a um fixo da rota, espera, retomar navegação, ações de handoff do console e girar a etiqueta. Cada campo
 * executa com Enter ou com o botão ao lado; Esc ou clique fora fecha. Abre onde cobre menos tráfego (etiquetas e
 * alvos) e pode ser arrastado pelo cabeçalho; depois de arrastado, fica onde foi posto. Autor no log: a posição do operador
 * (ou "instrutor" sem posição), como na linha de comando.
 *
 * Cores por criticidade, as mesmas do painel (docs/view2d.md, "Subtela de comandos"): vermelho = ação sua
 * agora (handoff recebido; limite a ≤ 60 s sem oferta); âmbar = pendente (transferir comunicação).
 */
import { comFrequencia, frequencia, type Simulacao, type TipoInstrucao } from '../core/cenario';
import type { AcaoHandoff } from '../core/handoff';
import type { Tela2D } from '../view2d/tela';
import { MSG_SEM_INSTRUCAO, semInstrucao } from './funcao';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const tres = (n: number) => String(Math.round(((n % 360) + 360) % 360) || 360).padStart(3, '0');

export function montarMenuContexto(tela: Tela2D, obterSim: () => Simulacao, aoMudar: () => void) {
  const m = document.createElement('div');
  m.className = 'menuCtx'; m.hidden = true; m.setAttribute('role', 'dialog');
  document.body.appendChild(m);
  let id: string | null = null;
  /** Posição escolhida pelo controlador (arrastou o menu): mantida enquanto a página estiver aberta. */
  let fixo: { x: number; y: number } | null = null;

  const sobreposicao = (x: number, y: number, w: number, h: number) =>
    tela.ocupado().reduce((s, b) => s + Math.max(0, Math.min(x + w, b.x + b.w) - Math.max(x, b.x)) * Math.max(0, Math.min(y + h, b.y + b.h) - Math.max(y, b.y)), 0);
  const dentro = (x: number, y: number, w: number, h: number) => ({ x: Math.max(8, Math.min(x, innerWidth - w - 8)), y: Math.max(8, Math.min(y, innerHeight - h - 8)) });
  /** Lugar com menos área de tráfego coberta: ao lado do clique (4 quadrantes) e cantos da tela do radar. */
  function melhorLugar(x: number, y: number, w: number, h: number) {
    const c = tela.cv.getBoundingClientRect(), g = 18;
    const cand = [[x + g, y + g], [x - w - g, y + g], [x + g, y - h - g], [x - w - g, y - h - g],
      [c.right - w - 8, c.top + 8], [c.left + 8, c.top + 8], [c.right - w - 8, c.bottom - h - 8], [c.left + 8, c.bottom - h - 8]]
      .map(([a, b]) => dentro(a, b, w, h));
    let melhor = cand[0], ms = Infinity;
    for (const p of cand) { const s = sobreposicao(p.x, p.y, w, h); if (s < ms - 1) { ms = s; melhor = p; } }
    return melhor;
  }

  const fechar = () => { m.hidden = true; id = null; tela.cv.focus(); };
  document.addEventListener('pointerdown', e => { if (!m.hidden && !m.contains(e.target as Node)) fechar(); }, true);
  m.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); fechar(); } });

  function abrir(novo: string, x: number, y: number, manter = false) {
    const sim = obterSim(), tr = sim.trafegos.find(t => t.a.id === novo); if (!tr) return;
    id = novo;
    const a = tr.a, op = sim.cfg.operador, st = op ? sim.estadoHandoff(a.id, op) : null, px = tr.proximo;
    const fixos = [...new Set(tr.rota.slice(tr.i).map(f => f.nome).filter((n): n is string => !!n && !n.startsWith('RW')))];
    const limite = st === 'assumido' && px && px.orgao !== op && px.emS <= 60;
    const ho = !op ? '' : st === 'pendenteEntrada'
      ? '<button data-h="aceitar" class="crit" title="Assume o controle oferecido pelo setor anterior">Aceitar handoff</button><button data-h="recusar" class="sec">Recusar</button>'
      : st === 'assumido' && px && px.orgao !== op
      ? `<button data-h="oferecer" class="${limite ? 'crit' : ''}" title="Oferece ao próximo setor previsto">Oferecer a ${esc(comFrequencia(px.orgao))}${limite ? ` — limite em ${Math.round(px.emS)} s` : ''}</button>`
      : st === 'transferido' && tr.ho.aceito
      ? `<button data-h="transferirCom" class="aviso" title="O outro setor aceitou: mande para a frequência dele">Transferir comunicação → ${esc(frequencia(tr.ho.aceito.para) ?? tr.ho.aceito.para)}</button>` : '';
    m.innerHTML = `
      <header><b>${esc(a.id)}</b> <span>${esc(a.tipo)}/${esc(a.esteira)} · ${tr.destino ? '→ ' + esc(tr.destino) : tr.origem ? esc(tr.origem) + ' ↑' : esc(tr.fluxo)}</span>
        <button data-x class="sec" title="Fechar (Esc)" aria-label="Fechar">×</button></header>
      ${ho ? `<div class="lin">${ho}</div>` : ''}
      <form data-t="proa" title="Proa magnética; Enter executa. Tira a aeronave da rota."><label>Proa</label>
        <input name="v" type="number" min="0" max="360" step="5" value="${tres(Math.round(sim.magnetico(a.proa) / 5) * 5)}">
        <select name="s" aria-label="Sentido"><option value="">menor ângulo</option><option value="D">à direita</option><option value="E">à esquerda</option></select><button>OK</button></form>
      <form data-t="nivel" title="Nível de voo (FL) ou altitude em centenas de pés; Enter executa."><label>Nível</label>
        <input name="v" type="number" min="10" max="450" step="10" value="${Math.round(a.altAlvoFt / 100)}"><button>OK</button></form>
      <form data-t="velocidade" title="Velocidade indicada alvo (kt); Enter executa."><label>Vel. (kt)</label>
        <input name="v" type="number" min="80" max="380" step="10" value="${Math.round((tr.velInstruida?.casKt ?? sim.velocidades(a.id)?.casKt ?? 250) / 10) * 10}"><button>OK</button></form>
      ${fixos.length ? `<form data-t="direto" title="Direto a um fixo da rota"><label>Direto</label><select name="v">${fixos.map(f => `<option>${esc(f)}</option>`).join('')}</select><button>OK</button></form>
      <form data-t="espera" title="Espera à direita no fixo"><label>Espera</label><select name="v">${fixos.map(f => `<option>${esc(f)}</option>`).join('')}</select><button>OK</button></form>` : ''}
      <div class="lin"><button data-r title="Volta ao plano: rota, níveis e velocidades">Retomar navegação</button><button data-g class="sec" title="Muda a posição da etiqueta em volta do alvo (o mesmo que clicar de novo na etiqueta da selecionada)">Girar etiqueta</button></div>
      <p class="res" role="status"></p>`;
    m.hidden = false;
    // fora da zona de conflito (menos tráfego coberto), ou onde o controlador o deixou
    const r = m.getBoundingClientRect();
    const p = manter ? dentro(x, y, r.width, r.height) : fixo ? dentro(fixo.x, fixo.y, r.width, r.height) : melhorLugar(x, y, r.width, r.height);
    m.style.left = `${p.x}px`; m.style.top = `${p.y}px`;
    m.querySelector<HTMLInputElement>('form[data-t="nivel"] input')?.focus();
  }

  const resultado = (ok: boolean, texto: string) => {
    const p = m.querySelector<HTMLElement>('.res'); if (!p) return;
    p.textContent = texto; p.className = `res ${ok ? 'ok' : 'erro'}`;
  };

  m.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target as HTMLFormElement, sim = obterSim(); if (!id) return;
    const t = f.dataset.t as TipoInstrucao, bruto = (f.elements.namedItem('v') as HTMLInputElement | HTMLSelectElement).value;
    const v = t === 'nivel' ? Number(bruto) * 100 : t === 'proa' || t === 'velocidade' ? Number(bruto) : bruto;
    const s = (f.elements.namedItem('s') as HTMLSelectElement | null)?.value as 'D' | 'E' | '' | undefined;
    if (semInstrucao()) { resultado(false, MSG_SEM_INSTRUCAO); return; }
    const r = sim.instruir(id, t, v, s || undefined, sim.cfg.operador ?? 'instrutor');
    resultado(r.ok, r.texto); aoMudar();
  });
  m.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button'); if (!b || !id || b.closest('form')) return;
    const sim = obterSim();
    if (b.hasAttribute('data-x')) return fechar();
    if (b.hasAttribute('data-g')) { tela.girarEtiqueta(id); return; }
    if (b.hasAttribute('data-r')) { if (semInstrucao()) { resultado(false, MSG_SEM_INSTRUCAO); return; } const r = sim.instruir(id, 'rota', undefined, undefined, sim.cfg.operador ?? 'instrutor'); resultado(r.ok, r.texto); aoMudar(); return; }
    const h = b.dataset.h as AcaoHandoff | undefined, op = sim.cfg.operador;
    if (h && op) {
      const tr = sim.trafegos.find(t => t.a.id === id);
      const ok = sim.handoff(id, h, op, h === 'oferecer' ? tr?.proximo?.orgao : undefined);
      aoMudar(); abrir(id, parseFloat(m.style.left), parseFloat(m.style.top), true);   // redesenha com o novo estado
      resultado(ok, ok ? 'handoff registrado' : 'handoff recusado (ver linha do tempo)');
    }
  });

  // arrastar pelo cabeçalho (fora dos botões)
  m.addEventListener('pointerdown', e => {
    const hd = (e.target as HTMLElement).closest('header'); if (!hd || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault(); hd.setPointerCapture(e.pointerId);
    const x0 = e.clientX - m.offsetLeft, y0 = e.clientY - m.offsetTop;
    const mover = (ev: PointerEvent) => { const p = dentro(ev.clientX - x0, ev.clientY - y0, m.offsetWidth, m.offsetHeight); m.style.left = `${p.x}px`; m.style.top = `${p.y}px`; fixo = p; };
    const soltar = () => { hd.removeEventListener('pointermove', mover); hd.removeEventListener('pointerup', soltar); };
    hd.addEventListener('pointermove', mover); hd.addEventListener('pointerup', soltar);
  });

  tela.onMenu = (novo, x, y) => abrir(novo, x, y);
  return { abrir, fechar };
}
