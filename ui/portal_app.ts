import '@govbr-ds/core/dist/core-lite.min.css';
import './portal.css';
import { AREAS, PAPEIS, areasDoPapel, resumoEstados, AVISO_AREAS } from '../core/areas';
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
/** Estado → classe de etiqueta (br-tag) com texto escrito, nunca só a cor (gov.br DS, acessibilidade). */
const TAG: Record<string, string> = { pronto: 'bg-success', parcial: 'bg-warning text-gray-80', planejado: 'bg-gray-20 text-gray-80' };
const sel = document.getElementById('papel') as HTMLSelectElement;
sel.innerHTML = PAPEIS.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
sel.value = new URLSearchParams(location.search).get('papel') ?? 'ADMIN';
function desenhar() {
  const lista = areasDoPapel(sel.value);
  document.getElementById('areas')!.innerHTML = lista.map(a => `<div class="col-md-6 col-lg-4 mb-4"><section class="br-card h-100" id="${a.id}" aria-labelledby="t-${a.id}">
    <div class="card-header"><h2 class="text-up-02 text-weight-semi-bold my-0" id="t-${a.id}">${esc(a.nome)}</h2></div>
    <div class="card-content"><p class="mb-2">${esc(a.porque)}</p><p class="text-down-01 fonte">Fonte: ${esc(a.fonte)} — conferir edição vigente</p>
    <ul class="itens">${a.itens.map(i => `<li><span>${i.link ? `<a href="${i.link}">${esc(i.nome)}</a>` : esc(i.nome)}</span><span class="br-tag small ${TAG[i.estado]}">${i.estado}</span></li>`).join('')}</ul></div></section></div>`).join('');
  const r = resumoEstados(lista);
  document.getElementById('resumo')!.textContent = `${lista.length} de ${AREAS.length} áreas para este papel · itens: ${r.pronto} prontos, ${r.parcial} parciais, ${r.planejado} planejados.`;
}
document.getElementById('aviso')!.textContent = AVISO_AREAS;
sel.addEventListener('change', desenhar); desenhar();
