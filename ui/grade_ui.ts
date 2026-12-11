/**
 * Seção "Grade de voos (SIROS/ANAC)" do painel: carrega o tráfego programado do dia e da hora escolhidos,
 * com indicativos reais, como o simulador de torre faz com a grade HOTRAN (simulador-twr-mpsa v5.20.0).
 * Hora de início em hora LOCAL (UTC−3) ou UTC; a tabela mostra as duas. A base embutida (data/siros_grade.json)
 * é carregada sob demanda (chunk separado). O instrutor pode importar um arquivo novo do SIROS (resposta de
 * api/voos): fica só neste navegador (localStorage), por perfil de dia. Ver docs/grade_siros.md.
 */
import type { Roteiro } from '../core/roteiro';
import {
  gradeParaRoteiro, importarSiros, perfilDoDia, localParaUtc, utcParaLocal, hhmm, NOME_PERFIL, OPCOES_GRADE_PADRAO,
  type Grade, type PerfilDia, type RegistroSiros,
} from '../core/grade';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const CHAVE = 'radar_grade_siros';
const MOV: Record<string, string> = { ARR: 'Chegada', DEP: 'Partida', PTE: 'Ponte', SOB: 'Sobrevoo' };

let base: Grade | null = null;
async function grade(): Promise<Grade> {
  if (!base) base = (await import('../data/siros_grade.json')).default as unknown as Grade;
  let g = base;
  try {
    const loc = JSON.parse(localStorage.getItem(CHAVE) || 'null') as Partial<Grade['dias']> | null;
    if (loc) g = { ...base, dias: { ...base.dias, ...loc } as Grade['dias'] };
  } catch { /* armazenamento indisponível: fica a base embutida */ }
  return g;
}

export function montarSecaoGrade(painel: HTMLElement, aplicar: (r: Roteiro | null) => void) {
  const s = document.createElement('section'); s.className = 'grp';
  const o = OPCOES_GRADE_PADRAO;
  s.innerHTML = `<h2>Grade de voos (SIROS/ANAC)</h2>
    <div class="lin"><label for="grDia">Dia</label><select id="grDia"><option value="AUTO">automático (hoje)</option>
      ${(Object.keys(NOME_PERFIL) as PerfilDia[]).map(p => `<option value="${p}">${NOME_PERFIL[p]}</option>`).join('')}</select></div>
    <div class="lin"><label for="grHora">Início</label><span class="btns"><input id="grHora" type="time" value="${hhmm(utcParaLocal(o.inicioMinUtc))}" aria-label="Hora de início">
      <select id="grFuso" aria-label="Fuso da hora de início"><option value="L">hora local (UTC−3)</option><option value="Z">UTC</option></select></span></div>
    <div class="lin"><label for="grDur">Duração (min)</label><input id="grDur" type="number" min="10" max="240" step="5" value="${o.duracaoMin}"></div>
    <div class="lin"><label for="grTxo">Táxi (min)</label><span class="btns">saída <input id="grTxo" type="number" min="0" max="60" value="${o.taxiOutMin}" aria-label="Táxi de saída (min)">
      chegada <input id="grTxi" type="number" min="0" max="30" value="${o.taxiInMin}" aria-label="Táxi de chegada (min)"></span></div>
    <div class="lin"><span class="btns"><button id="grCarregar" type="button">Carregar grade</button><button id="grSair" type="button">Tráfego sintético</button></span></div>
    <div class="lin"><label for="grArq">Importar SIROS</label><input id="grArq" type="file" accept=".json,application/json"></div>
    <div id="grRes" class="fonte"></div>
    <div id="grTab" class="grade-tab"></div>`;
  const sel = painel.querySelector('#sel'); painel.insertBefore(s, sel);
  const $ = <T extends HTMLElement>(id: string) => s.querySelector<T>('#' + id)!;
  const inicioUtc = () => {
    const [h, m] = $<HTMLInputElement>('grHora').value.split(':').map(Number), min = (h || 0) * 60 + (m || 0);
    return $<HTMLSelectElement>('grFuso').value === 'L' ? localParaUtc(min) : min;
  };
  // trocar o fuso mantém o instante: converte o valor mostrado
  $('grFuso').addEventListener('change', () => {
    const [h, m] = $<HTMLInputElement>('grHora').value.split(':').map(Number), min = (h || 0) * 60 + (m || 0);
    $<HTMLInputElement>('grHora').value = hhmm($<HTMLSelectElement>('grFuso').value === 'L' ? utcParaLocal(min) : localParaUtc(min));
  });

  async function previa(carregar: boolean) {
    const g = await grade();
    const op = {
      perfil: $<HTMLSelectElement>('grDia').value as PerfilDia | 'AUTO', inicioMinUtc: inicioUtc(),
      duracaoMin: Math.max(10, Number($<HTMLInputElement>('grDur').value) || 60),
      taxiOutMin: Number($<HTMLInputElement>('grTxo').value) || 0, taxiInMin: Number($<HTMLInputElement>('grTxi').value) || 0,
    };
    const { roteiro, linhas, perfil, avisos } = gradeParaRoteiro(g, op);
    const conta = (m: string) => linhas.filter(l => l.mov === m).length;
    $('grRes').innerHTML = `${esc(g.dias[perfil]?.rotulo ?? perfil)} · ${hhmm(op.inicioMinUtc)} UTC (${hhmm(utcParaLocal(op.inicioMinUtc))} local) · ${op.duracaoMin} min<br>
      ${linhas.length} voos: ${['ARR', 'DEP', 'PTE', 'SOB'].map(m => `${MOV[m].toLowerCase()} ${conta(m)}`).join(' · ')}<br>
      Fonte: ${esc(g.fonte)}. A área começa vazia: para pegar o pico já carregado, comece 20–30 min antes.
      ${avisos.slice(0, 5).map(a => `<br>⚠ ${esc(a)}`).join('')}`;
    $('grTab').innerHTML = `<table class="ls-tab"><thead><tr><th>Local</th><th>UTC</th><th>Mov.</th><th>Indicativo</th><th>Equip.</th><th>Origem/destino</th></tr></thead><tbody>
      ${linhas.slice().sort((a, b) => a.minUtc - b.minUtc).map(l => `<tr><td>${hhmm(utcParaLocal(l.minUtc))}</td><td>${hhmm(l.minUtc)}</td><td>${MOV[l.mov]}</td><td>${esc(l.ind)}</td><td>${esc(l.eq)}</td><td>${esc(l.outro)}</td></tr>`).join('')}</tbody></table>`;
    if (carregar) aplicar(roteiro);
  }
  for (const id of ['grDia', 'grHora', 'grFuso', 'grDur', 'grTxo', 'grTxi']) $(id).addEventListener('change', () => { void previa(false); });
  $('grCarregar').addEventListener('click', () => { void previa(true); });
  $('grSair').addEventListener('click', () => aplicar(null));
  $<HTMLInputElement>('grArq').addEventListener('change', async ev => {
    const f = (ev.target as HTMLInputElement).files?.[0]; if (!f) return;
    try {
      let j: unknown = JSON.parse(await f.text());
      if (typeof j === 'string') j = JSON.parse(j);   // a API devolve o JSON dentro de uma string
      const { perfil, dia, semCoord } = importarSiros(j as RegistroSiros[], (await grade()).aerodromos);
      const loc = JSON.parse(localStorage.getItem(CHAVE) || '{}');
      loc[perfil] = dia; localStorage.setItem(CHAVE, JSON.stringify(loc));
      $<HTMLSelectElement>('grDia').value = perfil;
      await previa(false);
      $('grRes').insertAdjacentHTML('afterbegin', `Importado ${esc(f.name)}: ${dia.voos.length} voos na grade de ${NOME_PERFIL[perfil].toLowerCase()} (fica neste navegador).${semCoord.length ? ` Sem coordenada (fora): ${esc(semCoord.slice(0, 8).join(', '))}${semCoord.length > 8 ? '…' : ''}.` : ''}<br>`);
    } catch (e) { $('grRes').className = 'fonte erro'; $('grRes').textContent = `Arquivo não lido: ${(e as Error).message}`; }
  });
  $('grDia').title = `Automático = ${NOME_PERFIL[perfilDoDia('AUTO')]} (dia de hoje na hora local)`;
  void previa(false);
}
