/**
 * Painel do supervisor (F1), dentro do painel do controlador: aparece com a função Supervisor, Chefe de Equipe ou
 * Instrutor, logo abaixo do "Quadro do órgão". Configuração de setores (abrir; fechar = agrupar), carga por console
 * com NRef/NPico e alerta verde/amarelo/vermelho, recomendação de abertura e LRO eletrônico só com códigos.
 *
 * Tudo é evidência para o supervisor decidir: nada abre ou fecha sozinho, nada aprova ou reprova. Núcleo e fontes
 * em core/supervisor.ts; requisitos, parâmetros a validar e roteiro de teste em docs/supervisor_f1.md.
 */
import { ESPACO_ATIVO, setoresDoConsole, type Simulacao } from '../core/cenario';
import {
  AlertasLRO, CODIGOS_LRO, ConfiguracaoSetores, LRO, MonitorCarga, OPERADOR_OK, PARAM_SUPERVISOR, nomeConsole, rotuloConsole,
  type CargaConsole, type Nivel,
} from '../core/supervisor';
import { ORGAOS_MAPA } from '../view2d/tela';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const hh = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map(v => String(v).padStart(2, '0')).join(':');
/** Forma além da cor (WCAG 1.4.1): quem não distingue as cores lê o símbolo. */
const SIMBOLO: Record<Nivel, string> = { verde: '●', amarelo: '▲', vermelho: '■' };

/** Previsão de carga refeita a cada 15 s de simulação (custo em tests/ref/bench_supervisor.txt). Projeto. */
export const PREVISAO_CADA_S = 15;
/** Registros do LRO mostrados na tela (o CSV leva todos). Projeto. */
const LRO_NA_TELA = 10;

interface Estado {
  sim: Simulacao; chave: string; cfg: ConfiguracaoSetores; mon: MonitorCarga; al: AlertasLRO;
  prev: Map<string, number[]>; tPrev: number;
}

export function montarSecaoSupervisor(painel: HTMLElement, obterSim: () => Simulacao) {
  const s = document.createElement('section'); s.className = 'grp'; s.id = 'svSec'; s.hidden = true;
  s.innerHTML = `<h2>Supervisor: setores, carga e LRO <small>F1 · evidência; a decisão é do supervisor</small></h2>
    <p class="fonte" id="svResumo"></p>
    <div id="svRec" class="sv-rec" aria-live="polite"></div>
    <table class="quadro sv-tab" id="svTab"></table>
    <div id="svAcao" class="sv-acao"></div>
    <p class="fonte"><span class="sv-n verde">${SIMBOLO.verde}</span> verde: até NRef−${PARAM_SUPERVISOR.margemAmarelo + 1}, sem previsão acima do NRef · <span class="sv-n amarelo">${SIMBOLO.amarelo}</span> amarelo: a ${PARAM_SUPERVISOR.margemAmarelo} do NRef ou no NRef, ou previsão acima dele em até ${PARAM_SUPERVISOR.horizonteMin} min · <span class="sv-n vermelho">${SIMBOLO.vermelho}</span> vermelho: acima do NRef · SAT: acima do NPico, ou acima do NRef depois de mais de ${PARAM_SUPERVISOR.duracaoNPicoMin} min acima dele na hora (MCA 100-26: medidas ATFM).
      NRef/NPico pelo T médio de projeto (APP 10 min, ACC 20 min; MCA 100-26, Anexo IV); os valores declarados do órgão prevalecem. Conferir edição vigente.</p>
    <h2>LRO eletrônico <small>só códigos, sem nomes</small></h2>
    <div class="lin"><label for="svOp">Operador</label><input id="svOp" value="SUP1" maxlength="6" autocomplete="off" spellcheck="false" title="Código da escala (ex.: SUP1, C07), nunca o nome"></div>
    <div class="lin"><label for="svCod">Código</label><select id="svCod">${Object.entries(CODIGOS_LRO).map(([c, d]) => `<option value="${c}">${c} — ${esc(d)}</option>`).join('')}</select></div>
    <div class="lin"><label for="svLocal">Local</label><select id="svLocal"></select></div>
    <div class="lin"><span></span><span class="btns"><button id="svReg" type="button">Registrar</button><button id="svCsv" type="button">Exportar CSV</button></span></div>
    <p class="sv-res" id="svRes" role="status"></p>
    <table class="quadro" id="svLro"></table>
    <p class="fonte">Lista de códigos de projeto, a validar; o modelo de LRO do órgão prevalece (ICA 63-33, 1.3.43; ICA 81-4). Cada órgão tem o seu LRO (ICA 63-33, 1.3.43): supervisor e chefe veem e exportam o do seu órgão; o instrutor, os 4. Vale para o cenário em curso: cenário novo, LRO novo (exporte antes).</p>`;
  const quadroSec = painel.querySelector<HTMLElement>('#quadroSec');
  if (quadroSec) quadroSec.after(s); else painel.append(s);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => s.querySelector<T>('#' + id)!;
  const doc = (id: string) => document.querySelector<HTMLSelectElement>('#' + id);

  // área: o órgão do supervisor/chefe; os 4 órgãos para o instrutor
  const orgaos = () => doc('cenario')?.value === 'INSTR' ? ORGAOS_MAPA : [doc('orgao')?.value ?? ''].filter(Boolean);
  const area = () => { const os = orgaos(); return ESPACO_ATIVO.consoles.filter(c => os.includes(c.split(' ')[0])); };
  const locais = () => [...new Set([...orgaos(), ...area()])];   // o órgão inteiro e os setores dele
  let st: Estado | null = null, lro = new LRO(locais), cargas: CargaConsole[] = [], selecionado: string | null = null;
  let ultTab = '', ultRec = '', ultLro = '', ultAcao = '';

  const res = (texto: string, erro = false) => { $('svRes').textContent = texto; $('svRes').className = 'sv-res ' + (erro ? 'erro' : 'ok'); };
  function preencherLocais(ar: string[]) {
    const os = orgaos();
    $<HTMLSelectElement>('svLocal').innerHTML = os.map(o => `<option value="${esc(o)}">${esc(o)} (órgão)</option>`).join('') + ar.filter(x => !os.includes(x)).map(x => `<option>${esc(x)}</option>`).join('');
  }
  /** Estado coerente com o cenário, a área e o console do aluno; refaz a configuração quando um deles muda. */
  function garantir(): Estado | null {
    const sim = obterSim(), ar = area();
    if (!ar.length) return null;
    if (st && st.sim !== sim) { st = null; lro = new LRO(locais); ultLro = ''; res('Cenário novo: configuração de setores e LRO recomeçam'); }
    const trav = sim.cfg.operador ? setoresDoConsole(sim.cfg.operador).filter(x => ar.includes(x)) : [];
    const chave = `${ESPACO_ATIVO.id}|${ar.join(',')}|${trav.join(',')}`;
    if (!st || st.chave !== chave) {
      if (st) sim.log.add(sim.tS, 'sistema', 'Supervisor: configuração de setores refeita (área ou console do aluno mudou)');
      // monitor (minutos na hora) e alertas do LRO seguem pelo nome do console: o mesmo console não gera VRM/SAT de novo
      st = { sim, chave, cfg: new ConfiguracaoSetores(ar, trav), mon: st?.mon ?? new MonitorCarga(), al: st?.al ?? new AlertasLRO(), prev: new Map(), tPrev: -Infinity };
      selecionado = null; ultAcao = ''; preencherLocais(ar);
    }
    return st;
  }

  function tick() {
    const vis = !(quadroSec?.hidden ?? true);
    s.hidden = !vis;
    const e = vis ? garantir() : null; if (!e) return;
    const sim = e.sim;
    if (Math.abs(sim.tS - e.tPrev) >= PREVISAO_CADA_S) { e.prev = sim.previsaoSetores(PARAM_SUPERVISOR.horizonteMin); e.tPrev = sim.tS; }
    const agora = new Map<string, number>();
    for (const t of sim.trafegos) agora.set(t.ho.controle, (agora.get(t.ho.controle) ?? 0) + 1);
    cargas = e.mon.avaliar(sim.tS, e.cfg, agora, e.prev);
    e.al.avaliar(sim.tS, cargas, lro);
    desenhar(e);
  }

  function desenhar(e: Estado) {
    const tot = cargas.reduce((t, c) => t + c.nAgora, 0);
    $('svResumo').textContent = `${orgaos().join(', ')}: ${e.cfg.consoles.flat().length} setores em ${e.cfg.consoles.length} console(s) · ${tot} aeronaves em controle · previsão de T+${hh(Math.max(0, e.tPrev))} (só as aeronaves já no cenário)`;
    // recomendações: só as que pedem ação; "Abrir" quando há setor a abrir
    const rec = cargas.filter(c => c.recomendacao).map(c => `<p class="${c.nivel}">${SIMBOLO[c.nivel]} ${esc(c.recomendacao!)}${c.abrir ? ` <button type="button" data-abrir="${esc(c.abrir)}">Abrir ${esc(c.abrir)}</button>` : ''}</p>`).join('')
      || '<p class="verde">Nenhuma recomendação: todos os consoles até o NRef, sem previsão acima dele.</p>';
    if (rec !== ultRec) { ultRec = rec; $('svRec').innerHTML = rec; }
    const linhas = cargas.map(c => {
      const sel = selecionado && c.setores.includes(selecionado) ? ' class="sel"' : '';
      const prevTit = c.minutosAteNRef ? `passa do NRef em ${c.minutosAteNRef} min` : 'sem previsão acima do NRef';
      return `<tr${sel}><td><button type="button" data-c="${esc(c.setores[0])}" class="sv-c" title="${esc(nomeConsole(c.setores))}"><span class="sv-n ${c.nivel}" title="${c.nivel}">${SIMBOLO[c.nivel]}</span> ${esc(rotuloConsole(c.setores))}${c.travado ? ' (aluno)' : ''}</button>${c.saturacao ? '<span class="sv-sat" title="saturação (MCA 100-26)">SAT</span>' : ''}</td>
        <td class="n${c.acimaNPico ? ' sv-pico' : ''}">${c.nAgora}</td><td class="n" title="${prevTit}">${c.prevMax}${c.minutosAteNRef ? `<small> ${c.minutosAteNRef}′</small>` : ''}</td><td class="n">${c.nref}/${c.npico}</td><td class="n">${c.acimaNRefMin}</td></tr>`;
    }).join('');
    const tab = `<thead><tr><th>Console</th><th class="n" title="aeronaves em controle agora">Agora</th><th class="n" title="máximo previsto nos próximos ${PARAM_SUPERVISOR.horizonteMin} min (e em quantos min passa do NRef)">Prev.</th><th class="n">NRef/Pico</th><th class="n" title="minutos acima do NRef na última hora">min/h</th></tr></thead><tbody>${linhas}</tbody>`;
    if (tab !== ultTab) { ultTab = tab; $('svTab').innerHTML = tab; }
    montarAcao(e);
    const meus = lro.doOrgao(orgaos()), ult = meus.slice(-LRO_NA_TELA).reverse();
    const htmlLro = `<caption>LRO ${orgaos().length > 1 ? 'dos ' + orgaos().length + ' órgãos' : 'do ' + orgaos()[0]}: ${meus.length} registro(s)${meus.length > LRO_NA_TELA ? ` · últimos ${LRO_NA_TELA}` : ''}</caption>${ult.map(r =>
      `<tr title="${esc(CODIGOS_LRO[r.codigo])}"><td>${hh(r.tS)}</td><td><b>${r.codigo}</b></td><td>${esc(r.local.includes(' + ') ? rotuloConsole(r.local.split(' + ')) : r.local)}</td><td>${esc(r.operador)}</td></tr>`).join('')}`;
    if (htmlLro !== ultLro) { ultLro = htmlLro; $('svLro').innerHTML = htmlLro; }
  }

  /** Ações do console escolhido: fora da tabela, refeitas só quando a escolha ou a configuração mudam. */
  function montarAcao(e: Estado) {
    const c = selecionado ? e.cfg.consoleDe(selecionado) : undefined;
    const outros = c ? e.cfg.consoles.filter(o => o !== c && o[0].split(' ')[0] === c[0].split(' ')[0] && !o.some(x => e.cfg.travados.includes(x))) : [];
    const chave = c ? `${nomeConsole(c)}|${outros.map(nomeConsole).join(';')}|${e.chave}` : '';
    if (chave === ultAcao) return;
    ultAcao = chave;
    if (!c) { $('svAcao').innerHTML = '<p class="fonte">Clique num console para abrir setor ou fechar (agrupar com outro).</p>'; return; }
    const trav = c.some(x => e.cfg.travados.includes(x));
    $('svAcao').innerHTML = `<p class="sv-titulo">${esc(nomeConsole(c))}</p>` + (trav ? '<p class="fonte">Console do aluno: mude pela tela do controlador.</p>' :
      (c.length > 1 ? `<div class="lin"><label for="svAbrirSel">Abrir</label><span class="btns"><select id="svAbrirSel">${c.map(x => `<option>${esc(x)}</option>`).join('')}</select><button type="button" id="svAbrir">Abrir</button></span></div>` : '') +
      (outros.length ? `<div class="lin"><label for="svAgrSel">Agrupar com</label><span class="btns"><select id="svAgrSel" title="Fechar este console: agrupar com outro do mesmo órgão">${outros.map(o => `<option value="${esc(o[0])}">${esc(rotuloConsole(o))}</option>`).join('')}</select><button type="button" id="svAgr">Fechar</button></span></div>` : '<p class="fonte">Sem outro console do mesmo órgão para agrupar.</p>'));
  }

  function operador(): string | null {
    const op = $<HTMLInputElement>('svOp').value.trim().toUpperCase();
    if (OPERADOR_OK.test(op)) return op;
    res('Operador: só o código da escala (ex.: SUP1, C07), nunca o nome', true); $('svOp').focus(); return null;
  }
  function abrir(setor: string) {
    const e = garantir(); if (!e) return;
    const op = operador(); if (!op) return;
    const r = e.cfg.abrir(setor); res(r.texto, !r.ok); if (!r.ok) return;
    lro.registrar(e.sim.tS, 'ABS', setor, op);
    e.sim.log.add(e.sim.tS, 'sistema', `Supervisor ${op}: ${r.texto}`);
    selecionado = setor; tick();
  }
  function agrupar(setor: string, com: string) {
    const e = garantir(); if (!e) return;
    const op = operador(); if (!op) return;
    const r = e.cfg.agrupar(setor, com); res(r.texto, !r.ok); if (!r.ok) return;
    lro.registrar(e.sim.tS, 'AGS', setor, op);
    e.sim.log.add(e.sim.tS, 'sistema', `Supervisor ${op}: ${r.texto}`);
    selecionado = com; tick();
  }

  $('svRec').addEventListener('click', ev => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-abrir]'); if (b) abrir(b.dataset.abrir!); });
  $('svTab').addEventListener('click', ev => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-c]'); if (!b) return;
    selecionado = b.dataset.c!;
    ultTab = ''; tick();
  });
  $('svAcao').addEventListener('click', ev => {
    const id = (ev.target as HTMLElement).id;
    if (id === 'svAbrir') abrir($<HTMLSelectElement>('svAbrirSel').value);
    if (id === 'svAgr' && selecionado) agrupar(selecionado, $<HTMLSelectElement>('svAgrSel').value);
  });
  $('svReg').addEventListener('click', () => {
    const e = garantir(); if (!e) return;
    const r = lro.registrar(e.sim.tS, $<HTMLSelectElement>('svCod').value, $<HTMLSelectElement>('svLocal').value, $<HTMLInputElement>('svOp').value);
    res(r.texto, !r.ok); if (r.ok) tick();
  });
  $('svCsv').addEventListener('click', () => {
    const os = orgaos(), n = lro.doOrgao(os).length;
    if (!n) { res('LRO vazio: nada a exportar', true); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + lro.csv(os) + '\n'], { type: 'text/csv;charset=utf-8' }));
    a.download = `lro_${os.join('_')}_${new Date().toISOString().slice(0, 16).replace(/[:T-]/g, '')}.csv`; a.click(); URL.revokeObjectURL(a.href);
    res(`CSV exportado: ${n} registro(s) do LRO ${os.length > 1 ? 'dos ' + os.length + ' órgãos' : 'do ' + os[0]}`);
  });
  // a função e o órgão mudam a área: reavalia já, sem esperar o próximo segundo
  for (const id of ['cenario', 'orgao', 'console', 'espaco']) doc(id)?.addEventListener('change', () => setTimeout(tick, 0));
  setInterval(tick, 1000);
  // gancho para os testes no navegador
  Object.assign(s, { supervisor: { estado: () => st, lro: () => lro, visiveis: () => lro.doOrgao(orgaos()), cargas: () => cargas, tick } });
  return { tick };
}
