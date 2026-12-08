/**
 * Seção "Telas de setor" (tela do instrutor): abre outra janela/aba com um console (setor de ACC ou de
 * APP) do espaço aéreo ativo. A nova tela é uma réplica da simulação desta (core/espelho.ts): mesmo
 * tráfego, mesmo relógio; o setor aberto passa a ser humano (deixa de ser automático) enquanto a tela
 * estiver aberta. Funciona entre abas/janelas do mesmo navegador (BroadcastChannel); vários monitores
 * do mesmo computador servem — basta arrastar a janela. Rede (outro computador) não é coberta.
 */
import { ESPACO_ATIVO, comFrequencia } from '../core/cenario';
import type { MestreEspelho } from '../core/espelho';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Endereço da tela de setor: mesma página, modo réplica no fragmento. */
export const urlSetor = (c: string) => `${location.pathname}${location.search}#setor?c=${encodeURIComponent(c)}`;

export function montarSecaoTelas(raiz: HTMLElement, espelho: MestreEspelho | null) {
  const s = document.createElement('section'); s.className = 'grp';
  s.innerHTML = `<h2>Telas de setor</h2>
    <div class="lin"><label for="telaSetor">Setor</label><span>
      <select id="telaSetor" title="Console (setor de ACC ou APP) do espaço aéreo ativo"></select>
      <button id="telaAbrir" type="button" title="Abre o setor em outra janela; arraste-a para outro monitor">Abrir em nova tela</button></span></div>
    <ul class="lst" id="telasAbertas"></ul>
    <p class="fonte" id="telasNota"></p>`;
  raiz.appendChild(s);
  const sel = s.querySelector<HTMLSelectElement>('#telaSetor')!, lista = s.querySelector('#telasAbertas')!, nota = s.querySelector('#telasNota')!;
  const opcoes = () => {
    const v = sel.value;
    sel.innerHTML = ESPACO_ATIVO.consoles.map(c => `<option value="${esc(c)}">${esc(comFrequencia(c))}</option>`).join('');
    if (ESPACO_ATIVO.consoles.includes(v)) sel.value = v;
  };
  opcoes(); sel.addEventListener('focus', opcoes); sel.addEventListener('pointerdown', opcoes);
  const listar = () => {
    if (!espelho) return;
    const abertas = [...espelho.replicas.values()].map(r => r.console ?? '(sem posição)');
    lista.innerHTML = abertas.length ? abertas.map(c => `<li>${esc(c)} — tela aberta</li>`).join('') : '<li>nenhuma tela de setor aberta</li>';
  };
  if (!espelho) {
    s.querySelector<HTMLButtonElement>('#telaAbrir')!.disabled = true;
    nota.textContent = 'Este navegador não oferece BroadcastChannel: telas de setor indisponíveis.';
    return { atualizar: () => {} };
  }
  nota.textContent = 'Cada tela aberta torna o setor humano (sai do automático). Ações feitas lá passam por esta tela. Mesmo navegador apenas.';
  s.querySelector('#telaAbrir')!.addEventListener('click', () => {
    const c = sel.value; if (!c) return;
    window.open(urlSetor(c), `setor-${c}`);
  });
  espelho.aoMudarReplicas = listar; listar();
  return { atualizar: () => { opcoes(); listar(); } };
}
