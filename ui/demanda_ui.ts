/**
 * Seção "Demanda (VRA/SIROS)" do painel: o instrutor escolhe o arquivo CSV da ANAC no próprio navegador,
 * vê o resumo e aplica ao cenário. O arquivo não sai do navegador e não é guardado; só o perfil agregado
 * (taxas e mistura, sem indicativos) fica no cenário e pode ser baixado em JSON. Ver docs/demanda.md.
 */
import { perfilDemanda, OPCOES_DEMANDA_PADRAO, type PerfilDemanda } from '../core/demanda';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export function montarSecaoDemanda(painel: HTMLElement, aplicar: (d: PerfilDemanda | null) => void) {
  const s = document.createElement('section'); s.className = 'grp';
  const dias = DIAS.map((d, i) => `<option value="${i}"${i === 1 ? ' selected' : ''}>${d}</option>`).join('');
  s.innerHTML = `<h2>Demanda (VRA/SIROS)</h2>
    <div class="lin"><label for="dmArq">Arquivo</label><input id="dmArq" type="file" accept=".csv,text/csv"></div>
    <div class="lin"><label for="dmDia">Janela UTC</label><span class="btns"><select id="dmDia"><option value="">todos</option>${dias}</select>
      <input id="dmIni" type="number" min="0" max="23" value="${OPCOES_DEMANDA_PADRAO.horaIni}" aria-label="Hora inicial UTC">–<input id="dmFim" type="number" min="1" max="24" value="${OPCOES_DEMANDA_PADRAO.horaFim}" aria-label="Hora final UTC"></span></div>
    <div class="lin"><label for="dmFuso">Fuso do arquivo</label><select id="dmFuso"><option value="0">UTC</option><option value="-3">Brasília (UTC−3)</option></select></div>
    <div class="lin"><span class="btns"><button id="dmAplicar" type="button" disabled>Aplicar ao cenário</button><button id="dmPadrao" type="button">Mistura padrão</button><button id="dmBaixar" type="button" disabled>Baixar perfil</button></span></div>
    <div id="dmRes" class="fonte"></div>`;
  const sel = painel.querySelector('#sel'); painel.insertBefore(s, sel);
  const $ = <T extends HTMLElement>(id: string) => s.querySelector<T>('#' + id)!;
  let texto = '', nome = '', perfil: PerfilDemanda | null = null;

  function calcular() {
    if (!texto) return;
    const dia = $<HTMLSelectElement>('dmDia').value;
    try {
      perfil = perfilDemanda(texto, {
        fonte: nome, diaSemana: dia === '' ? null : Number(dia), fusoH: Number($<HTMLSelectElement>('dmFuso').value),
        horaIni: Number($<HTMLInputElement>('dmIni').value), horaFim: Number($<HTMLInputElement>('dmFim').value),
      });
      const tab = (r: Record<string, number>) => Object.entries(r).map(([k, v]) => `${esc(k)} ${v}`).join(' · ') || '—';
      $('dmRes').className = 'fonte';
      $('dmRes').innerHTML = `${perfil.contagem.aproveitados} voos em ${perfil.dias} dia(s) de ${perfil.contagem.linhas} linhas (cancelados ${perfil.contagem.cancelados}).<br>
        Chegadas/h: ${tab(perfil.chegadasH)}<br>Ponte/h: ${tab(perfil.ponteH)}<br>Partidas/h (ainda não geradas): ${tab(perfil.partidasH)}<br>
        Tipos: ${perfil.tipos.slice(0, 6).map(t => `${esc(t.tipo)} ${t.p}%`).join(' · ') || '—'}
        ${perfil.avisos.map(a => `<br>⚠ ${esc(a)}`).join('')}`;
    } catch (e) { perfil = null; $('dmRes').className = 'fonte erro'; $('dmRes').textContent = (e as Error).message; }
    $<HTMLButtonElement>('dmAplicar').disabled = $<HTMLButtonElement>('dmBaixar').disabled = !perfil?.contagem.aproveitados;
  }
  $<HTMLInputElement>('dmArq').addEventListener('change', async ev => {
    const f = (ev.target as HTMLInputElement).files?.[0]; if (!f) return;
    // VRA/SIROS costumam vir em UTF-8 ou Latin-1: tenta UTF-8 e cai para Latin-1 se houver caractere inválido
    const buf = await f.arrayBuffer();
    texto = new TextDecoder('utf-8').decode(buf);
    if (texto.includes('�')) texto = new TextDecoder('windows-1252').decode(buf);
    nome = `${f.name}, lido em ${new Date().toISOString().slice(0, 10)}`;
    calcular();
  });
  for (const id of ['dmDia', 'dmIni', 'dmFim', 'dmFuso']) $(id).addEventListener('change', calcular);
  $('dmAplicar').addEventListener('click', () => { if (perfil) aplicar(perfil); });
  $('dmPadrao').addEventListener('click', () => aplicar(null));
  $('dmBaixar').addEventListener('click', () => {
    if (!perfil) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(perfil, null, 1)], { type: 'application/json' }));
    a.download = 'perfil_demanda.json'; a.click(); URL.revokeObjectURL(a.href);
  });
}
