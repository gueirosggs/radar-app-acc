import { AREAS, PAPEIS, areasDoPapel, resumoEstados, AVISO_AREAS } from '../core/areas';
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const sel = document.getElementById('papel') as HTMLSelectElement;
sel.innerHTML = PAPEIS.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
sel.value = new URLSearchParams(location.search).get('papel') ?? 'ADMIN';
function desenhar() {
  const lista = areasDoPapel(sel.value);
  document.getElementById('areas')!.innerHTML = lista.map(a => `<section id="${a.id}"><h2>${esc(a.nome)}</h2><p>${esc(a.porque)}</p>
    <p class="mut">Fonte: ${esc(a.fonte)} — conferir edição vigente</p><ul>${a.itens.map(i => `<li><span>${i.link ? `<a href="${i.link}">${esc(i.nome)}</a>` : esc(i.nome)}</span><span class="e ${i.estado}">${i.estado}</span></li>`).join('')}</ul></section>`).join('');
  const r = resumoEstados(lista);
  document.getElementById('resumo')!.textContent = `${lista.length} de ${AREAS.length} áreas para este papel · itens: ${r.pronto} prontos, ${r.parcial} parciais, ${r.planejado} planejados.`;
}
document.getElementById('aviso')!.textContent = AVISO_AREAS;
sel.addEventListener('change', desenhar); desenhar();
