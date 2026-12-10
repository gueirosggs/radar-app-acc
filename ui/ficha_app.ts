/**
 * Ficha eletrônica de instrução (ficha.html), feita para tablet. Guarda as fichas no próprio aparelho
 * (localStorage), funciona sem rede depois de aberta e exporta JSON, CSV e impressão/PDF.
 * Lógica em training/fichas.ts; documento em docs/fichas_eletronicas.md.
 */
import '@govbr-ds/core/dist/core-lite.min.css';
import './ficha.css';
import catalogo from '../training/exercicios_catalogo.json';
import type { Catalogo, Competencia } from '../training/catalogo';
import { COMPETENCIAS } from '../training/catalogo';
import {
  MODELOS, ESCALAS, NOMES_COMPETENCIA, TIPOS_INTERVENCAO, type TipoIntervencao, type RegistroFicha, type ModeloFicha,
  novoRegistro, codigoValido, decorridoS, registrarIntervencao, avaliar, lerEvidencias, paraCsv,
} from '../training/fichas';
import { ORGAOS, SETORES, desenharMapa, htmlDesenho } from './ficha_desenho';

const CHAVE = 'radar-app-acc/fichas/v1';
const CAT = catalogo as unknown as Catalogo;
/** Consoles: órgão inteiro, setores da AIP vigente e os nomes da setorização ilustrativa (fichas antigas). */
const CONSOLES_ILUSTRATIVOS = ['APP-SP S1', 'APP-SP S2', 'APP-SP S3', 'APP-SP S4', 'APP-SP S5', 'APP-SP VFR', 'outro'];
/** Finalidade (cabeçalho do Anexo C). Texto livre também aceito pelo registro. */
const FINALIDADES = ['Estágio operacional', 'Avaliação operacional (PAELS)', 'Recheque / reciclagem', 'Instrução', 'Perfil'];
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const mmss = (s: number) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? h + ':' : ''}${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const modeloDe = (r: RegistroFicha) => MODELOS.find(m => m.id === r.modelo) ?? MODELOS[0];

// ---------- armazenamento ----------
function carregar(): RegistroFicha[] { try { return JSON.parse(localStorage.getItem(CHAVE) ?? '[]'); } catch { return []; } }
let fichas = carregar();
let salvarT = 0;
function salvar() { clearTimeout(salvarT); salvarT = window.setTimeout(() => localStorage.setItem(CHAVE, JSON.stringify(fichas)), 150); }
function baixar(nome: string, conteudo: string, tipo: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome; a.click(); URL.revokeObjectURL(a.href);
}

const app = document.querySelector<HTMLElement>('#app')!, barra = document.querySelector<HTMLElement>('#barra')!;
let atual: RegistroFicha | null = null;
let compSel: Competencia | null = null;

// ---------- lista ----------
function telaLista() {
  atual = null; history.replaceState(null, '', '#');
  barra.innerHTML = `<h1>Fichas de instrução</h1><span class="acoes"><button id="exp" type="button">Exportar todas</button>
    <label class="botao" for="imp">Importar</label><input id="imp" type="file" accept="application/json" hidden></span>`;
  const modelos = MODELOS.map(m => `<button type="button" class="pri" data-novo="${m.id}">${esc(m.nome)}</button>`).join('');
  const lista = [...fichas].reverse().map(f => `<div class="cartao"><div><b>${esc(f.codigoAluno || '(sem código)')}</b> · ${esc(f.exercicio || 'exercício ?')} · ${esc(f.console)}<br>
      <span class="fonte">${esc(modeloDe(f).nome)} · ${new Date(f.criadoEm).toLocaleString('pt-BR')}</span></div>
      <span class="acoes"><span class="estado${f.encerradoEm ? ' fim' : ''}">${f.encerradoEm ? 'concluída' : 'em andamento'}</span><button type="button" data-abrir="${f.id}">Abrir</button></span></div>`).join('');
  app.innerHTML = `<section><h2>Nova ficha</h2><div class="acoes">${modelos}</div>
      <p class="fonte">Formativa: registra o que foi observado, sem nota. Somativa: escala A–E com nota e conceito <b>indicativos</b>; quem decide é o instrutor.</p></section>
    <section class="aviso"><b>Sem dados pessoais.</b> Use só códigos (ex.: AL-023, INS07). Nome, CPF, SARAM e contato ficam no cadastro do curso, fora desta ficha. As fichas ficam neste aparelho: exporte e guarde.</section>
    <section><h2>Fichas neste aparelho (${fichas.length})</h2>${lista || '<p class="fonte">Nenhuma ainda.</p>'}</section>`;
  app.querySelectorAll<HTMLButtonElement>('[data-novo]').forEach(b => b.onclick = () => {
    const r = novoRegistro(MODELOS.find(m => m.id === b.dataset.novo)!); fichas.push(r); salvar(); telaFicha(r);
  });
  app.querySelectorAll<HTMLButtonElement>('[data-abrir]').forEach(b => b.onclick = () => telaFicha(fichas.find(f => f.id === b.dataset.abrir)!));
  barra.querySelector<HTMLButtonElement>('#exp')!.onclick = () => baixar(`fichas_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(fichas, null, 1), 'application/json');
  barra.querySelector<HTMLInputElement>('#imp')!.onchange = async e => {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
    try {
      const novas = JSON.parse(await f.text()) as RegistroFicha[];
      if (!Array.isArray(novas) || novas.some(x => x.versao !== 1 || !x.id)) throw new Error('formato');
      const ids = new Set(fichas.map(x => x.id)); fichas.push(...novas.filter(x => !ids.has(x.id))); salvar(); telaLista();
    } catch { alert('Arquivo não é um export de fichas.'); }
  };
}

// ---------- ficha ----------
function telaFicha(r: RegistroFicha) {
  atual = r; history.replaceState(null, '', '#' + r.id);
  const m = modeloDe(r), e = ESCALAS[m.escala], so = !!r.encerradoEm;
  const opEx = ['<option value="">— escolher —</option>', ...CAT.exercicios.map(x => `<option value="${x.id}"${x.id === r.exercicio ? ' selected' : ''}>${x.id} · ${esc(x.nome)}</option>`)].join('');
  const o = (c: string, t = c) => `<option value="${esc(c)}"${c === r.console ? ' selected' : ''}>${esc(t)}</option>`;
  const conhecidos = new Set(['', ...ORGAOS, ...SETORES.map(x => x.nome), ...CONSOLES_ILUSTRATIVOS]);
  const opCo = ['<option value="">—</option>', `<optgroup label="Órgão inteiro (console único)">${ORGAOS.map(x => o(x)).join('')}</optgroup>`,
    ...ORGAOS.map(g => `<optgroup label="${g}: um setor">${SETORES.filter(x => x.orgao === g).map(x => o(x.nome)).join('')}</optgroup>`),
    `<optgroup label="Setorização ilustrativa">${CONSOLES_ILUSTRATIVOS.map(x => o(x)).join('')}</optgroup>`,
    conhecidos.has(r.console) ? '' : o(r.console)].join('');
  const opFi = ['<option value="">—</option>', ...FINALIDADES.map(f => `<option${f === r.finalidade ? ' selected' : ''}>${f}</option>`),
    r.finalidade && !FINALIDADES.includes(r.finalidade) ? `<option selected>${esc(r.finalidade)}</option>` : ''].join('');
  const anexoC = m.escala === 'OBR';
  barra.innerHTML = `<button type="button" id="voltar" aria-label="Voltar à lista">←</button><h1>${esc(r.codigoAluno || 'Ficha')}</h1>
    <span class="relogio" id="relogio" aria-live="off">${mmss(decorridoS(r))}</span>
    <span class="acoes"><button type="button" id="crono" class="pri"${so ? ' disabled' : ''}>${r.inicioMs !== null ? 'Pausar' : 'Iniciar'}</button></span>`;
  const itens = m.itens.map((it, i) => {
    const x = r.respostas[it.id];
    const cab = it.area && it.area !== m.itens[i - 1]?.area ? `<h3 class="area">${esc(it.area)}</h3>` : '';
    return `${cab}<div class="item" data-item="${it.id}"><div class="tit"><b>${it.area ? `<span class="cod">${it.id}</span> ` : ''}${esc(it.texto)}</b>${it.criterio ? `<span class="crit">${esc(it.criterio)}</span>` : ''}</div>
      <div class="niveis" role="group" aria-label="${esc(it.texto)}">${e.niveis.map(n => `<button type="button" data-n="${n.id}" aria-pressed="${x.nivel === n.id}" title="${esc(n.dica ?? '')}"${so ? ' disabled' : ''}>${n.rotulo}</button>`).join('')}
      ${e.maximo !== null ? `<label class="campo nao-imprime">peso<input class="peso" type="number" min="0" max="10" step="1" value="${x.peso}" inputmode="numeric"${so ? ' disabled' : ''}></label>` : ''}</div>
      <textarea class="obs${anexoC && !x.obs ? ' curta' : ''}" placeholder="Comportamento observado (o que fez, quando)"${so ? ' disabled' : ''}>${esc(x.obs)}</textarea></div>`;
  }).join('');
  app.innerHTML = `<div class="pagina"><div class="form">
    <section><h2>${esc(m.nome)} <span class="estado${so ? ' fim' : ''}">${m.uso}${so ? ' · concluída' : ''}</span></h2>
      <div class="grade">
        <label class="campo">Código do aluno<input id="cAl" value="${esc(r.codigoAluno)}" autocapitalize="characters" autocomplete="off" placeholder="AL-023"${so ? ' disabled' : ''}><span class="msg" id="mAl"></span></label>
        <label class="campo">Código do instrutor<input id="cIn" value="${esc(r.codigoInstrutor)}" autocapitalize="characters" autocomplete="off" placeholder="INS07"${so ? ' disabled' : ''}><span class="msg" id="mIn"></span></label>
        <label class="campo">Exercício (catálogo)<select id="cEx"${so ? ' disabled' : ''}>${opEx}</select></label>
        <label class="campo">${anexoC ? 'Órgão / setor' : 'Console'}<select id="cCo"${so ? ' disabled' : ''}>${opCo}</select></label>
        ${anexoC ? `<label class="campo">Finalidade<select id="cFi"${so ? ' disabled' : ''}>${opFi}</select></label>
        <label class="campo">Local<input id="cLo" value="${esc(r.local ?? '')}" placeholder="ex.: simulador CRCEA-SE" autocomplete="off"${so ? ' disabled' : ''}></label>` : ''}
      </div><p class="fonte">${esc(m.fonte)}. ${esc(m.aviso)}</p></section>
    <section class="nao-imprime"><h2>Intervenções do instrutor</h2>
      <div class="chips" role="group" aria-label="Competência da próxima intervenção">${COMPETENCIAS.map(c => `<button type="button" data-c="${c}" aria-pressed="${compSel === c}">${esc(NOMES_COMPETENCIA[c])}</button>`).join('')}</div>
      <div class="interv">${(Object.keys(TIPOS_INTERVENCAO) as TipoIntervencao[]).map(t => `<button type="button" data-t="${t}"${so ? ' disabled' : ''}>${TIPOS_INTERVENCAO[t]}</button>`).join('')}</div>
      <p class="fonte">Toque a competência (opcional) e depois o tipo. A hora é a do cronômetro do exercício. Indicador principal do estágio: intervenções por hora, por tipo e por competência (módulo, seção 5).</p>
      <ol class="log" id="log"></ol><div class="acoes"><button type="button" id="desfazer"${so ? ' disabled' : ''}>Desfazer a última</button></div></section>
    <section><h2>${anexoC ? 'Itens (conceito por item; NA = não avaliado)' : 'Itens'}</h2>${itens}</section>
    ${anexoC ? `<section><h2>Tempos avaliados</h2><div class="grade">
      <label class="campo">Posição controle (min)<input id="cTc" type="number" min="0" step="1" inputmode="numeric" value="${r.tempoControleMin ?? ''}"${so ? ' disabled' : ''}></label>
      <label class="campo">Posição assistente (min)<input id="cTa" type="number" min="0" step="1" inputmode="numeric" value="${r.tempoAssistenteMin ?? ''}"${so ? ' disabled' : ''}></label></div>
      <p class="fonte">Rodapé do Anexo C. O cronômetro da ficha (${mmss(decorridoS(r))}) serve de referência.</p></section>` : ''}
    <section><h2>${anexoC ? 'Rendimento' : 'Resultado'}</h2><div id="res"></div></section>
    <section><h2>Evidências do simulador</h2><div id="evid"></div>
      <div class="acoes nao-imprime"><label class="botao" for="cEv">Importar arquivo de evidências</label><input id="cEv" type="file" accept="application/json" hidden></div>
      <p class="fonte">No simulador: painel → Ficha de instrução → Exportar evidências. Só contagens, sem indicativos.</p></section>
    <section><h2>${anexoC ? 'Comentários do avaliador' : 'Parecer do instrutor'}</h2><textarea id="cPa" placeholder="Pontos fortes, pontos a melhorar, orientação para o próximo exercício"${so ? ' disabled' : ''}>${esc(r.parecer)}</textarea>
      <label class="campo" style="flex-direction:row;align-items:center;gap:10px;margin-top:8px"><input type="checkbox" id="cCi" style="min-height:28px;width:28px"${r.cienciaAluno ? ' checked' : ''}${so ? ' disabled' : ''}> Aluno tomou ciência</label></section>
    <section class="nao-imprime"><div class="acoes">
      ${so ? '<button type="button" id="reabrir">Reabrir</button>' : '<button type="button" id="concluir" class="pri">Concluir ficha</button>'}
      <button type="button" id="imprimir">Imprimir / PDF</button><button type="button" id="json">Exportar JSON</button><button type="button" id="csv">Exportar CSV</button>
      <button type="button" id="excluir" class="perigo">Excluir</button></div></section>
    </div><aside class="desenho"><section id="desenho"></section></aside></div>`;
  ligarFicha(r, m);
  desenharLog(r); desenharResultado(r, m); desenharEvid(r); desenharExercicio(r);
}

/** Painel à direita: mapa dos setores do console e resumo do exercício (ui/ficha_desenho.ts). */
function desenharExercicio(r: RegistroFicha) {
  const el = document.querySelector('#desenho'); if (!el) return;
  el.innerHTML = htmlDesenho(CAT.exercicios.find(x => x.id === r.exercicio), r.console);
  desenharMapa(el.querySelector<HTMLCanvasElement>('#mapaEx')!, r.console);
}
addEventListener('resize', () => { if (atual) desenharExercicio(atual); });

function ligarFicha(r: RegistroFicha, m: ModeloFicha) {
  const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
  $('#voltar').onclick = () => telaLista();
  $('#crono').onclick = () => {
    if (r.inicioMs !== null) { r.acumuladoS = decorridoS(r); r.inicioMs = null; } else r.inicioMs = Date.now();
    $('#crono').textContent = r.inicioMs !== null ? 'Pausar' : 'Iniciar'; salvar();
  };
  const codigo = (sel: string, msg: string, k: 'codigoAluno' | 'codigoInstrutor') => {
    const i = $<HTMLInputElement>(sel);
    i.oninput = () => {
      i.value = i.value.toUpperCase();
      const ok = i.value === '' || codigoValido(i.value);
      i.classList.toggle('invalido', !ok);
      $(msg).textContent = ok ? '' : 'Só código (letras, números e hífen; sem nome, CPF ou SARAM).';
      if (ok) { r[k] = i.value.trim(); salvar(); if (k === 'codigoAluno') barra.querySelector('h1')!.textContent = r.codigoAluno || 'Ficha'; }
    };
  };
  codigo('#cAl', '#mAl', 'codigoAluno'); codigo('#cIn', '#mIn', 'codigoInstrutor');
  $<HTMLSelectElement>('#cEx').onchange = e => { r.exercicio = (e.target as HTMLSelectElement).value; salvar(); desenharExercicio(r); };
  $<HTMLSelectElement>('#cCo').onchange = e => { r.console = (e.target as HTMLSelectElement).value; salvar(); desenharExercicio(r); };
  const fi = document.querySelector<HTMLSelectElement>('#cFi'); if (fi) fi.onchange = () => { r.finalidade = fi.value; salvar(); };
  const lo = document.querySelector<HTMLInputElement>('#cLo'); if (lo) lo.oninput = () => { r.local = lo.value; salvar(); };
  for (const [id, k] of [['#cTc', 'tempoControleMin'], ['#cTa', 'tempoAssistenteMin']] as const) {
    const t = document.querySelector<HTMLInputElement>(id); if (t) t.oninput = () => { r[k] = t.value === '' ? null : Math.max(0, Number(t.value) || 0); salvar(); };
  }
  document.querySelectorAll<HTMLButtonElement>('.chips button').forEach(b => b.onclick = () => {
    compSel = compSel === b.dataset.c ? null : b.dataset.c as Competencia;
    document.querySelectorAll<HTMLButtonElement>('.chips button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.c === compSel)));
  });
  document.querySelectorAll<HTMLButtonElement>('.interv button').forEach(b => b.onclick = () => {
    if (r.inicioMs === null && r.acumuladoS === 0) r.inicioMs = Date.now();   // primeira intervenção liga o cronômetro
    registrarIntervencao(r, b.dataset.t as TipoIntervencao, compSel);
    $('#crono').textContent = 'Pausar'; navigator.vibrate?.(30);
    salvar(); desenharLog(r); desenharResultado(r, m);
  });
  $('#desfazer').onclick = () => { r.intervencoes.pop(); salvar(); desenharLog(r); desenharResultado(r, m); };
  document.querySelectorAll<HTMLElement>('.item').forEach(div => {
    const x = r.respostas[div.dataset.item!];
    div.querySelectorAll<HTMLButtonElement>('.niveis button').forEach(b => b.onclick = () => {
      x.nivel = x.nivel === b.dataset.n ? null : b.dataset.n!;
      div.querySelectorAll<HTMLButtonElement>('.niveis button').forEach(y => y.setAttribute('aria-pressed', String(y.dataset.n === x.nivel)));
      salvar(); desenharResultado(r, m);
    });
    const p = div.querySelector<HTMLInputElement>('.peso'); if (p) p.oninput = () => { x.peso = Math.max(0, Number(p.value) || 0); salvar(); desenharResultado(r, m); };
    div.querySelector<HTMLTextAreaElement>('.obs')!.oninput = e => { x.obs = (e.target as HTMLTextAreaElement).value; salvar(); };
  });
  $<HTMLTextAreaElement>('#cPa').oninput = e => { r.parecer = (e.target as HTMLTextAreaElement).value; salvar(); };
  $<HTMLInputElement>('#cCi').onchange = e => { r.cienciaAluno = (e.target as HTMLInputElement).checked; salvar(); };
  $<HTMLInputElement>('#cEv').onchange = async e => {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
    try { r.evidencias = lerEvidencias(await f.text()); salvar(); desenharEvid(r); } catch (err) { alert((err as Error).message); }
  };
  const concluir = document.querySelector<HTMLButtonElement>('#concluir');
  if (concluir) concluir.onclick = () => {
    if (!codigoValido(r.codigoAluno)) { alert('Informe o código do aluno.'); return; }
    if (r.inicioMs !== null) { r.acumuladoS = decorridoS(r); r.inicioMs = null; }
    r.encerradoEm = new Date().toISOString(); salvar(); telaFicha(r);
  };
  const reabrir = document.querySelector<HTMLButtonElement>('#reabrir');
  if (reabrir) reabrir.onclick = () => { r.encerradoEm = null; salvar(); telaFicha(r); };
  $('#imprimir').onclick = () => window.print();
  const nome = () => `ficha_${r.codigoAluno || 'sem-codigo'}_${r.exercicio || 'ex'}_${r.criadoEm.slice(0, 10)}`;
  $('#json').onclick = () => baixar(nome() + '.json', JSON.stringify(r, null, 1), 'application/json');
  $('#csv').onclick = () => baixar(nome() + '.csv', '﻿' + paraCsv(m, r), 'text/csv');
  $('#excluir').onclick = () => { if (confirm('Excluir esta ficha deste aparelho?')) { fichas = fichas.filter(f => f.id !== r.id); salvar(); telaLista(); } };
}

function desenharLog(r: RegistroFicha) {
  const el = document.querySelector('#log'); if (!el) return;
  el.innerHTML = [...r.intervencoes].reverse().map(i => `<li><time>${mmss(i.tS)}</time><b>${TIPOS_INTERVENCAO[i.tipo]}</b><span>${i.competencia ? esc(NOMES_COMPETENCIA[i.competencia]) : ''}</span></li>`).join('')
    || '<li class="fonte">Nenhuma intervenção registrada.</li>';
}

function desenharResultado(r: RegistroFicha, m: ModeloFicha) {
  const el = document.querySelector('#res'); if (!el) return;
  const v = avaliar(m, r);
  const porTipo = (Object.keys(TIPOS_INTERVENCAO) as TipoIntervencao[]).map(t => `${TIPOS_INTERVENCAO[t]} ${r.intervencoes.filter(i => i.tipo === t).length}`).join(' · ');
  const linhas = COMPETENCIAS.map(c => { const x = v.porCompetencia[c]; return `<tr><td>${esc(NOMES_COMPETENCIA[c])}</td><td>${x.nivel ?? ''}</td><td class="n">${x.intervencoes}</td></tr>`; }).join('');
  const o = v.obr;
  if (o) {
    const f = (x: number | null) => x === null ? '—' : x.toFixed(2).replace('.', ',');
    el.innerHTML = `<table><tbody><tr><td>O</td><td class="n">${o.O}</td><td>B</td><td class="n">${o.B}</td><td>R</td><td class="n">${o.R}</td><td>NS</td><td class="n">${o.NS}</td><td>NA</td><td class="n">${o.NA}</td></tr></tbody></table>
      <p class="resumo">Total de itens avaliados: <b>${o.avaliados}</b> de ${v.total} · sem conceito: ${v.total - o.avaliados - o.NA}<br>
      Rendimento: <b>${f(o.rendimento)}</b>${o.nc ? ` <span class="alerta">— há NS: em estágio, registrar <b>NC – Não Calculado</b> (item 3.3.5)</span>` : ''}</p>
      <p class="fonte">R = (4·O + 2·B + R) ÷ itens avaliados + 6 (O 10 · B 8 · R 7 · NS 6). CIRCEA 100-51/2019, Anexo C — conferir edição vigente. Conta dos conceitos marcados pelo avaliador; o resultado é dele.</p>
      <p>Intervenções: ${r.intervencoes.length}${v.intervencoesPorHora !== null ? ` (${String(v.intervencoesPorHora).replace('.', ',')}/h)` : ''}</p>`;
    return;
  }
  el.innerHTML = `<p class="resumo">${v.preenchidos}/${v.total} itens · ${v.naoObservados} não observados
      ${v.percentual !== null ? `<br><b>${String(v.percentual).replace('.', ',')}%</b> — ${v.conceito} <span class="fonte">(indicativo; faixas da Sistemática ATM015 2022)</span>` : ''}
      ${m.escala === 'N' ? `<br>N3: <b>${v.n3}</b>${v.objetivoNaoAtingido ? ' — <b>4 ou mais: objetivo não atingido (indicativo)</b>' : ''}` : ''}</p>
    <p>Intervenções: ${r.intervencoes.length}${v.intervencoesPorHora !== null ? ` (${String(v.intervencoesPorHora).replace('.', ',')}/h)` : ''} · ${porTipo}</p>
    <table><thead><tr><th>Competência</th><th>Nível</th><th class="n">Interv.</th></tr></thead><tbody>${linhas}</tbody></table>`;
}

const NOMES_EVID: Record<string, string> = {
  instrucao: 'Instruções do console', instrucao_pseudopiloto: 'Comandos do pseudopiloto', instrucao_rejeitada: 'Instruções rejeitadas',
  stca_previsto: 'STCA previsto', stca_perda: 'Perda de separação (STCA)', esteira: 'Alerta de esteira', handoff: 'Eventos de handoff',
  transferencia: 'Transferências de setor', coordenacao: 'Coordenações (XFL)',
};
function desenharEvid(r: RegistroFicha) {
  const el = document.querySelector('#evid'); if (!el) return;
  const ev = r.evidencias;
  el.innerHTML = !ev ? '<p class="fonte">Nenhuma importada.</p>'
    : `<p class="fonte">${esc(ev.fonte)} · duração ${mmss(ev.duracaoS)}</p><table><tbody>${Object.entries(ev.contagem).map(([k, n]) =>
      `<tr><td>${esc(NOMES_EVID[k] ?? k)}</td><td class="n">${n}</td></tr>`).join('')}</tbody></table>
      ${ev.resumo ? `<h3>Métricas do cenário pronto</h3><table><tbody>${ev.resumo.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>` : ''}
      <p class="fonte">Evidência para o instrutor; nenhum número reprova sozinho.</p>`;
}

// relógio e salvamento ao sair
setInterval(() => { if (atual) { const el = document.querySelector('#relogio'); if (el) el.textContent = mmss(decorridoS(atual)); } }, 500);
addEventListener('pagehide', () => localStorage.setItem(CHAVE, JSON.stringify(fichas)));
const inicial = fichas.find(f => '#' + f.id === location.hash);
if (inicial) telaFicha(inicial); else telaLista();
