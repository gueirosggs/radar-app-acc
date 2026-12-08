/**
 * Seção "Cenários prontos" do painel do instrutor: escolhe um roteiro (FO-01 a FO-06, `core/roteiro.ts`),
 * reinicia a simulação com ele e com o console sugerido, e mostra as métricas do exercício ao vivo
 * (`assessment/metricas_roteiro.ts`). As métricas também saem no arquivo de evidências (seção Ficha).
 * Evidência para o instrutor; nenhum número reprova sozinho.
 */
import type { Simulacao } from '../core/cenario';
import { ROTEIROS, roteiro, type Roteiro } from '../core/roteiro';
import { metricasRoteiro, resumoMetricas } from '../assessment/metricas_roteiro';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function montarSecaoRoteiro(painel: HTMLElement, aplicar: (r: Roteiro | null) => void, obterSim: () => Simulacao) {
  const s = document.createElement('section'); s.className = 'grp';
  s.innerHTML = `<h2>Cenários prontos</h2>
    <div class="lin"><label for="rotSel">Exercício</label><select id="rotSel"><option value="">— mistura livre —</option>
      ${ROTEIROS.map(r => `<option value="${r.id}">${r.id} · ${esc(r.nome)}</option>`).join('')}</select></div>
    <div class="lin"><span class="btns"><button id="rotIni" type="button">Iniciar</button><button id="rotLivre" type="button">Mistura livre</button></span></div>
    <p class="fonte" id="rotInfo">Tráfego fictício e geometria ilustrativa (Fase 1). Conflito anunciado pelo aluno: <code>CF &lt;indicativo&gt;</code>.</p>
    <table class="tab" id="rotMet"></table>`;
  painel.insertBefore(s, painel.querySelector('#sel'));
  const sel = s.querySelector<HTMLSelectElement>('#rotSel')!, info = s.querySelector('#rotInfo')!, tab = s.querySelector('#rotMet')!;
  const mostrarInfo = (r: Roteiro | null) => {
    info.innerHTML = r
      ? `<b>${esc(r.fo)}</b> passo ${r.passo} · console ${esc(r.console ?? 'nenhum (observação)')} · ~${Math.round(r.duracaoS / 60)} min<br>${esc(r.objetivo)}<br>Observar: ${esc(r.observar.join('; '))}.`
      : 'Tráfego fictício e geometria ilustrativa (Fase 1). Conflito anunciado pelo aluno: <code>CF &lt;indicativo&gt;</code>.';
  };
  sel.addEventListener('change', () => mostrarInfo(roteiro(sel.value)));
  s.querySelector('#rotIni')!.addEventListener('click', () => { const r = roteiro(sel.value); aplicar(r); mostrarInfo(r); });
  s.querySelector('#rotLivre')!.addEventListener('click', () => { sel.value = ''; aplicar(null); mostrarInfo(null); });
  setInterval(() => {
    const m = metricasRoteiro(obterSim());
    tab.innerHTML = m ? resumoMetricas(m).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('') : '';
  }, 2000);
}
