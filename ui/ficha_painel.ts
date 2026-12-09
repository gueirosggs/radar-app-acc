/**
 * Elo simulador ↔ ficha eletrônica: abre a ficha (ficha.html, para o tablet) e exporta as evidências do
 * exercício em JSON, que a ficha importa. Tablet é outro aparelho: a troca é por arquivo; ao vivo, só com
 * servidor WebSocket (Fase 2), como o pseudopiloto em outra máquina.
 */
import type { Simulacao } from '../core/cenario';
import { evidencias } from '../assessment/evidencias';

export function montarSecaoFicha(painel: HTMLElement, obterSim: () => Simulacao) {
  const s = document.createElement('section'); s.className = 'grp';
  s.innerHTML = `<h2>Ficha de instrução</h2>
    <div class="lin"><span class="btns"><a class="botao" href="./ficha.html" target="_blank" rel="noopener">Abrir ficha (tablet)</a>
    <a class="botao" href="./basico.html" target="_blank" rel="noopener">Bloco básico ATM002</a>
    <button id="fiEvid" type="button">Exportar evidências</button></span></div>
    <p class="fonte">A ficha roda no tablet e guarda os dados nele. As evidências (contagens do log, sem indicativos) entram na ficha por arquivo.</p>`;
  painel.insertBefore(s, painel.querySelector('#sel'));
  s.querySelector('#fiEvid')!.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(evidencias(obterSim()), null, 1)], { type: 'application/json' }));
    a.download = `evidencias_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}.json`; a.click(); URL.revokeObjectURL(a.href);
  });
}
