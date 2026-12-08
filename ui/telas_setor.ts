/**
 * Seção "Telas de setor" (tela do instrutor): abre outra janela/aba com um console (setor de ACC ou de
 * APP) do espaço aéreo ativo. A nova tela é uma réplica da simulação desta (core/espelho.ts): mesmo
 * tráfego, mesmo relógio; o setor aberto passa a ser humano (deixa de ser automático) enquanto a tela
 * estiver aberta. Funciona entre abas/janelas do mesmo navegador (BroadcastChannel); vários monitores
 * do mesmo computador servem — basta arrastar a janela.
 *
 * Rede (outros computadores): com a página servida por `npm run servidor` (tools/servidor_rede.ts), o instrutor
 * liga "Rede" com uma sala e a chave combinada; cada participante abre o link do setor no navegador dele e
 * digita a chave. O diário passa a sair também pelo WebSocket (core/espelho_rede.ts).
 */
import { ESPACO_ATIVO, comFrequencia, juntarConsole } from '../core/cenario';
import type { MestreEspelho } from '../core/espelho';
import { canalRede, urlRedeMesmaOrigem, type CanalRede } from '../core/espelho_rede';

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
    <details id="redeBox"><summary>Rede (outros computadores)</summary>
      <div class="lin"><label for="redeSala">Sala</label><input id="redeSala" maxlength="40" pattern="[A-Za-z0-9_-]{1,40}" title="Letras, números, - e _ (até 40)" value="treino"></div>
      <div class="lin"><label for="redeChave">Chave</label><input id="redeChave" type="password" autocomplete="off" title="Chave combinada fora do sistema (a mesma de RADAR_CHAVE no servidor)"></div>
      <div class="lin"><label></label><span><button id="redeLigar" type="button">Ligar rede</button> <span id="redeEstado" class="fonte">desligada</span></span></div>
      <p class="fonte" id="redeLink"></p>
    </details>
    <p class="fonte" id="telasNota"></p>`;
  raiz.appendChild(s);
  const sel = s.querySelector<HTMLSelectElement>('#telaSetor')!, lista = s.querySelector('#telasAbertas')!, nota = s.querySelector('#telasNota')!;
  const opcoes = () => {
    const v = sel.value;
    const grupos = (ESPACO_ATIVO.agrupamentos ?? []).map(g => ({ v: juntarConsole(g.setores), t: g.nome }));
    sel.innerHTML = `<optgroup label="Um setor">${ESPACO_ATIVO.consoles.map(c => `<option value="${esc(c)}">${esc(comFrequencia(c))}</option>`).join('')}</optgroup>`
      + (grupos.length ? `<optgroup label="Setores agrupados num console">${grupos.map(g => `<option value="${esc(g.v)}">${esc(g.t)}</option>`).join('')}</optgroup>` : '');
    if ([...sel.options].some(o => o.value === v)) sel.value = v;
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
  nota.textContent = 'Cada tela aberta torna o setor humano (sai do automático). Ações feitas lá passam por esta tela. Sem rede: mesmo navegador; com rede: outros computadores.';
  s.querySelector('#telaAbrir')!.addEventListener('click', () => {
    const c = sel.value; if (!c) return;
    window.open(urlSetor(c), `setor-${c}`);
  });
  espelho.aoMudarReplicas = listar; listar();

  // ---- rede
  let rede: CanalRede | null = null;
  const $ = <T extends HTMLElement>(q: string) => s.querySelector<T>(q)!;
  const linkSetor = () => {
    const sala = encodeURIComponent($<HTMLInputElement>('#redeSala').value), c = encodeURIComponent(sel.value);
    return `${location.origin}${location.pathname}#setor?c=${c}&sala=${sala}`;
  };
  const mostrarLink = () => {
    if (!rede) { $('#redeLink').textContent = ''; return; }
    const l = linkSetor(), aviso = /localhost|127\.0\.0\.1/.test(location.host) ? ' — troque "localhost" pelo IP desta máquina (o servidor mostra ao iniciar)' : '';
    $('#redeLink').innerHTML = `Link do setor ${esc(sel.value)}: <code>${esc(l)}</code>${esc(aviso)}. Passe a chave em separado.`;
  };
  sel.addEventListener('change', mostrarLink);
  $('#redeLigar').addEventListener('click', async () => {
    if (rede) { espelho.removerCanal(rede); rede.fechar(); rede = null; $('#redeLigar').textContent = 'Ligar rede'; $('#redeEstado').textContent = 'desligada'; mostrarLink(); return; }
    const sala = $<HTMLInputElement>('#redeSala').value, chave = $<HTMLInputElement>('#redeChave').value;
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(sala)) { $('#redeEstado').textContent = 'sala inválida'; return; }
    // rede só existe com a página servida por tools/servidor_rede.ts (que responde rede.json)
    const temServidor = await fetch('rede.json', { cache: 'no-store' }).then(r => r.ok && r.json()).then(j => j?.servidor === 'radar-app-acc').catch(() => false);
    if (!temServidor) { $('#redeEstado').textContent = 'sem servidor: abra a página pelo endereço do npm run servidor'; $('#redeEstado').className = 'fonte aviso'; return; }
    const c = canalRede(urlRedeMesmaOrigem(), sala, chave);
    c.aoEstado = (e, motivo) => {
      $('#redeEstado').textContent = e === 'conectado' ? `ligada (sala ${sala})` : e === 'recusado' ? `recusada: ${motivo ?? ''}` : e === 'conectando' ? 'conectando…' : 'sem conexão; tentando de novo…';
      $('#redeEstado').className = `fonte ${e === 'conectado' ? '' : e === 'recusado' ? 'crit' : 'aviso'}`;
      if (e === 'recusado' && rede === c) { espelho.removerCanal(c); rede = null; $('#redeLigar').textContent = 'Ligar rede'; }
    };
    espelho.adicionarCanal(c); rede = c; $('#redeLigar').textContent = 'Desligar rede'; mostrarLink();
  });
  return { atualizar: () => { opcoes(); listar(); } };
}
