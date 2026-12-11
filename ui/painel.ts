/**
 * Painel lateral: cenário (APP, ACC, APP e ACC; TWR futuro; Básico ATM002) → órgão → setores, setorização, tema e contraste, varredura, etiqueta, tráfego,
 * linha de comando (gramática de core/comandos.ts), strips do console, aeronave selecionada (com
 * instruções e plano de voo), alertas ativos e linha do tempo de eventos.
 * Tudo que o operador faz vira evento (log) no motor — a linha do tempo é a evidência do exercício.
 */
import { pessoalOrgao, PARAM_EFETIVO } from '../core/efetivo';
import { ESPACOS, ESPACO_ATIVO, VOLUMES, comFrequencia, frequencia, juntarConsole, setoresDoConsole, type Simulacao, type Trafego } from '../core/cenario';
import { executar } from '../core/comandos';
import { msgSemInstrucao, semInstrucao } from './funcao';
import { linhasEtiqueta } from '../core/etiqueta';
import type { TipoEvento } from '../core/events';
import type { AcaoHandoff } from '../core/handoff';
import { TEMAS, relatorioContraste, temaPersonalizado } from '../view2d/temas';
import { ORGAOS_MAPA, type Tela2D } from '../view2d/tela';
import { type Rotulos, ROTULOS_NOMES, ROTULOS_TODOS, ROTULOS_ESSENCIAL, lerRotulos, salvarRotulos, soEssencial } from '../view2d/rotulos';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const velTxt = (tr: Trafego) => tr.velInstruida?.mach !== undefined ? `M${tr.velInstruida.mach.toFixed(2).replace('.', ',')}` : `${Math.round(tr.velInstruida!.casKt!)} kt`;
const hhmmss = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map(v => String(v).padStart(2, '0')).join(':');
/**
 * Cenários de exercício. TWR fica desabilitado até a integração do módulo de torre; Básico Radar abre basico.html; Áreas do sistema abre portal.html.
 * O seletor do corredor SP-RJ saiu do painel: a delegação por fase (data/delegacao.json) só existe nas
 * setorizações ilustrativas e segue na fase vigente do arquivo.
 */
const CENARIOS: [string, string, boolean][] = [['ATCO', 'ATCO (console)', false], ['ASSIST', 'Assistente', false], ['COORD', 'Coordenador', false], ['SUP', 'Supervisor', false], ['CHEFE', 'Chefe de Equipe', false],
  ['INSTR', 'Instrutor (visão geral dos 4 órgãos)', false], ['TWR', 'TWR (integração futura)', true], ['BASICO', 'Básico Radar (ATM002) ↗', false], ['AREAS', 'Áreas do sistema ↗', false]];
const ROT: Record<TipoEvento, string> = { transferencia: 'Limite de setor', handoff: 'Handoff/TOC', coordenacao: 'Coordenação', stca: 'STCA', esteira: 'Esteira', instrucao: 'Instrução', sistema: 'Sistema', ocorrencia: 'Ocorrência (TA/RA)' };

/** Resumo dos comandos da linha (dica ao passar o mouse). Gramática em core/comandos.ts. */
const AJUDA_CMD: [string, string][] = [
  ['P proa[D/E]', 'Proa magnética (vetoração): P270 · P270D (curva à direita) · P090E. Tira a aeronave da rota.'],
  ['N nível', 'Nível de voo: N150 = FL150. Não tira da rota.'],
  ['A altitude', 'Altitude em centenas de pés: A050 = 5.000 ft.'],
  ['V IAS', 'Velocidade indicada alvo: V250 = 250 kt. Limitada ao envelope do tipo.'],
  ['M Mach', 'Mach alvo: M78 = Mach 0,78.'],
  ['D fixo', 'Direto ao fixo: D GSP3. Fixo da rota pula para ele; outro fixo entra antes do próximo.'],
  ['E fixo', 'Espera à direita no fixo: E ISP17R.'],
  ['R', 'Retoma a navegação do plano (rota, níveis e velocidades).'],
  ['S SSR', 'Código SSR (octal): S4512.'],
  ['X XFL', 'XFL coordenado com o próximo setor (strip): X150.'],
  ['ILS pista', 'Troca de pista e aproximação: ILS 35L (só chegadas).'],
  ['F freq.', 'Frequência (só registro): F 119.05.'],
  ['CF', 'Anuncia conflito entre duas aeronaves: SIM101 CF SIM102 (FO-01).'],
];

export interface Controle { velocidade: number; pausado: boolean; reiniciar: (n: number, seed: number) => void; trocarEspaco: (id: string) => void }

export function montarPainel(raiz: HTMLElement, obterSim: () => Simulacao, tela: Tela2D, ctl: Controle) {
  const $ = <T extends HTMLElement>(id: string) => raiz.querySelector<T>('#' + id)!;
  raiz.innerHTML = `
  <section class="grp">
    <div class="lin" id="linOrgao"><label for="orgao">Órgão</label><select id="orgao"></select></div>
    <div class="lin"><label for="cenario">Função</label><select id="cenario" title="Função dentro do órgão: ATCO, Assistente, Coordenador, Supervisor e Chefe de Equipe veem só o seu órgão (assistente, coordenador e chefe de equipe não dão instrução); com Órgão = Todos, só o Instrutor (visão dos 4). TWR entra quando o módulo de torre for integrado; Básico Radar abre o bloco ATM002.">${CENARIOS.map(([v, t, off]) => `<option value="${v}"${off ? ' disabled' : ''}>${esc(t)}</option>`).join('')}</select></div>
    <div class="lin" id="linConsole"><label for="console">Setores</label><select id="console" title="Observação, o órgão inteiro num console, um setor ou um agrupamento pronto; ou monte o seu nas caixas abaixo"></select></div>
    <div class="lin soma" id="somaSetores" hidden></div>
    <div class="lin" id="linMapa"><label for="mapa">Mapa</label><span class="btns"><select id="mapa" title="Mapa geral (4 órgãos) ou o mapa de um órgão (os demais esmaecidos)"><option value="">Geral (4 órgãos)</option>${ORGAOS_MAPA.map(o => `<option>${o}</option>`).join('')}</select>
      <select id="submapa" title="Submapa: um setor do órgão em destaque e enquadrado"></select></span></div>
    <div class="lin"><label for="espaco">Setorização</label><select id="espaco" title="Fonte dos setores: AIP vigente (ENR 2.1) ou as setorizações ilustrativas">${ESPACOS.map(e => `<option value="${e.id}">${esc(e.nome)}</option>`).join('')}</select></div>
    <div class="lin"><label for="tema">Tema</label><select id="tema"><option value="iluminada" selected>Sala iluminada (padrão)</option><option value="stars">STARS (inspirado)</option><option value="sagitario">SAGITARIO cinza (inspirado)</option><option value="pers">Personalizado</option></select></div>
    <div class="lin" id="persCores" hidden><label>Cores</label><span class="cores">
      <input type="color" id="cFundo" value="#9b9b9b" aria-label="Fundo"><input type="color" id="cRot" value="#000000" aria-label="Rótulo em destaque"><input type="color" id="cEsm" value="#404040" aria-label="Rótulo esmaecido"></span></div>
    <table class="contraste" id="contraste"></table>
  </section>
  <section class="grp" id="quadroSec" hidden><h2>Quadro do órgão <small id="quadroFuncao"></small></h2>
    <p class="fonte" id="jurisdicao"></p>
    <table class="quadro" id="efetivo" hidden></table>
    <p class="fonte">Aeronaves sob controle de cada setor (pelo handoff). Clique no setor para abrir o submapa.</p>
    <table class="quadro" id="quadro"></table></section>
  <section class="grp">
    <div class="lin"><label for="varr">Varredura</label><select id="varr"><option value="4">4 s</option><option value="4.5" selected>4,5 s</option><option value="5">5 s</option></select></div>
    <div class="lin"><label for="proj">Projeção</label><select id="proj"><option value="0.5">30 s</option><option value="1" selected>1 min</option><option value="2">2 min</option></select></div>
    <div class="lin"><label for="aneis">Anéis</label><select id="aneis"><option value="0">sem</option><option value="5">5 NM</option><option value="10" selected>10 NM</option><option value="20">20 NM</option></select>
      <button id="geral" type="button" title="Enquadra APP-SP, APP-RJ, ACC-BS e ACC-CW inteiros">Visão geral</button>
      <select id="centro" aria-label="Centro dos anéis"><option>SBSP</option><option>SBGR</option><option>SBKP</option><option>SBRJ</option><option>SBGL</option></select></div>
    <div class="lin"><label for="pms" title="AIC N 50/2024, item 5: chegadas de SBGR sequenciadas no setor T6 por pernas de sequenciamento e merge point (geometria ilustrativa)">Point Merge SBGR</label><input type="checkbox" id="pms"></div>
    <div class="lin"><label for="curva">Curva</label><select id="curva"><option value="desempenho">desempenho (25° de inclinação)</option><option value="padrao">razão padrão (ATM002: 3°/s até 14.000 ft)</option></select></div>
    <div class="lin"><label for="norteM">Norte</label><label class="chk" title="Gira a imagem pela declinação (22°W na área) para o norte magnético ficar no alto, como as proas e rumos falados. Desmarcado: norte verdadeiro no alto."><input type="checkbox" id="norteM"> magnético no alto (gira 22°)</label></div>
    <div class="lin"><label for="realce">Setores</label><label class="chk" title="Visualização temporária: cor e traço por órgão (APP-SP, APP-RJ, ACC-CW, ACC-BS) e preenchimento translúcido; onde há sobreposição o tom escurece"><input type="checkbox" id="realce"> cores e preenchimento (ver sobreposições)</label></div>
    <div class="lin"><label for="ext">Etiqueta</label><label class="chk"><input type="checkbox" id="ext"> estendida (CFL, ↑↓, tipo/esteira)</label></div>
    <div class="lin soma" id="rotulos" role="group" aria-label="Rótulos do mapa"><span>Rótulos</span>${(Object.keys(ROTULOS_NOMES) as (keyof Rotulos)[]).map(k => `<label class="chk"><input type="checkbox" data-rot="${k}"> ${ROTULOS_NOMES[k]}</label>`).join('')}
      <button id="rotEss" type="button" aria-pressed="false" title="Oculta todos os textos do mapa de fundo. Alvos, etiquetas, contornos, pistas, norte e aviso continuam">Só essencial</button></div>
  </section>
  <section class="grp">
    <div class="lin"><label for="vel">Tempo</label><span class="btns">
      <button id="pausa" type="button">Pausar</button>
      <select id="vel"><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option></select></span></div>
    <div class="lin"><label for="nAnv">Tráfego</label><span class="btns">
      <select id="nAnv"><option>30</option><option selected>60</option><option>100</option><option>150</option></select>
      <input id="seed" type="number" value="7" min="1" aria-label="Semente">
      <button id="reini" type="button">Reiniciar</button></span></div>
    <p class="met" id="met"></p>
  </section>
  <section class="grp"><h2>Comando</h2>
    <form id="cmd" class="cmd" autocomplete="off"><input id="cmdTxt" spellcheck="false" aria-label="Linha de comando"
      title="Digite e tecle Enter. Indicativo opcional (sem ele, vale a aeronave selecionada). Vários comandos numa linha: SIM110 P270D N150 V250. Se um for inválido, nada é executado."
      placeholder="SIM110 P270D N150 V250 · ou P270 com a selecionada"><button title="Executa a linha (o mesmo que Enter)">Executar</button></form>
    <p class="fonte cmdAjuda" id="cmdAjuda">${AJUDA_CMD.map(([k, d]) => `<abbr title="${esc(d)}">${esc(k)}</abbr>`).join(' · ')}</p>
    <p class="fonte" id="cmdRes" role="status">Passe o mouse sobre cada comando para ver o resumo.</p></section>
  <section class="grp"><h2>Strips <small id="stripsOp"></small></h2><div class="strips" id="strips"></div></section>
  <section class="grp" id="sel"></section>
  <section class="grp"><h2>Alertas ativos</h2><ul class="lst" id="alertas"></ul></section>
  <section class="grp tl"><h2>Linha do tempo</h2>
    <div class="filtros" id="filtros">${(['todos', 'ocorrencia', 'handoff', 'coordenacao', 'transferencia', 'stca', 'esteira', 'instrucao', 'sistema'] as const).map(k =>
      `<button type="button" data-f="${k}" class="${k === 'todos' ? 'on' : ''}">${k === 'todos' ? 'Todos' : ROT[k]}</button>`).join('')}</div>
    <ol class="lst" id="eventos"></ol></section>`;

  // linha de comando: autor = posição do operador (ou "instrutor" sem posição)
  $('cmd').addEventListener('submit', e => {
    e.preventDefault();
    const sim = obterSim(), inp = $<HTMLInputElement>('cmdTxt');
    if (semInstrucao()) { $('cmdRes').textContent = msgSemInstrucao(); $('cmdRes').classList.add('erro'); return; }
    const r = executar(sim, inp.value, selId, sim.cfg.operador ?? 'instrutor');
    $('cmdRes').textContent = r.textos.join(' · ');
    $('cmdRes').classList.toggle('erro', !r.ok);
    if (r.ok) inp.value = '';
    atualizar(true);
  });
  // strips: clique seleciona a aeronave na tela
  $('strips').addEventListener('click', e => {
    const l = (e.target as HTMLElement).closest<HTMLElement>('[data-id]'); if (l) tela.selecionar(l.dataset.id!);
  });

  const sel = (id: string) => $<HTMLSelectElement>(id);
  const aplicarTema = () => {
    const v = sel('tema').value;
    $('persCores').hidden = v !== 'pers';
    tela.op.tema = v === 'pers' ? temaPersonalizado(TEMAS.iluminada, $<HTMLInputElement>('cFundo').value, $<HTMLInputElement>('cRot').value, $<HTMLInputElement>('cEsm').value) : TEMAS[v];
    tela.invalidarFundo();
    const nomes: Record<string, string> = { rotulo: 'Rótulo (posição)', esmaecido: 'Rótulo (demais)', alerta: 'STCA perda', previsto: 'Previsto / esteira', selecao: 'Seleção',
      'caixa alerta': 'Caixa alerta (texto)', 'caixa cautela': 'Caixa cautela (texto)', 'caixa hoEntrada': 'Caixa handoff entrada', 'caixa hoSaida': 'Caixa handoff saída' };
    $('contraste').innerHTML = '<caption>Razão de contraste sobre o fundo; caixas: texto sobre a caixa (WCAG 2.1)</caption>' + relatorioContraste(tela.op.tema).map(r =>
      `<tr><td><i style="background:${r.cor}"></i>${nomes[r.item]}</td><td class="n">${r.razao.toFixed(1).replace('.', ',')}:1</td><td class="av ${r.avaliacao}">${r.avaliacao === 'AA' ? '≥ 4,5' : r.avaliacao === 'grande' ? '≥ 3' : '< 3'}</td></tr>`).join('');
  };
  for (const id of ['tema', 'cFundo', 'cRot', 'cEsm']) $(id).addEventListener('input', aplicarTema);
  aplicarTema();
  /**
   * Cenário → Órgão → Setores. O órgão é o prefixo do nome do setor (APP-SP, ACC-CW…); o cenário filtra
   * APP, ACC ou os dois. "Órgão completo" junta todos os setores do órgão num console único.
   */
  const ORDEM = ['APP-SP', 'APP-RJ', 'ACC-BS', 'ACC-CW'];   // os 4 órgãos de controle da área (ACC-RE e ACC-AO seguem automáticos)
  const pos = (o: string) => (ORDEM.indexOf(o) + 1 || 99);
  // Órgão primeiro, Função dentro dele (cada órgão fica num local físico; juntos aqui para desenvolver).
  // "Todos" = visão geral dos 4 órgãos, só para o Instrutor.
  const orgaosDoCenario = (_c: string) => [...new Set(ESPACO_ATIVO.consoles.map(x => x.split(' ')[0]))]
    .filter(o => ORGAOS_MAPA.includes(o) || !ESPACO_ATIVO.consoles.some(x => ORGAOS_MAPA.includes(x.split(' ')[0])))
    .sort((a, b) => pos(a) - pos(b) || a.localeCompare(b));
  const setoresDoOrgao = (o: string) => ESPACO_ATIVO.consoles.filter(x => o ? x.split(' ')[0] === o : orgaosDoCenario(sel('cenario').value).includes(x.split(' ')[0]));
  const preencherOrgaos = () => {
    const os = orgaosDoCenario(sel('cenario').value), atual = sel('orgao').value;
    sel('orgao').innerHTML = (os.length > 1 ? '<option value="">Todos — visão geral (instrutor)</option>' : '') + os.map(o => `<option>${esc(o)}</option>`).join('');
    sel('orgao').value = os.includes(atual) || atual === '' ? atual : os[0] ?? '';
    ajustarFuncoes();
  };
  /** Funções do órgão: ATCO, Assistente, Coordenador, Supervisor e Chefe pertencem a um órgão; com "Todos" só o Instrutor. */
  const FUNCOES_DO_ORGAO = ['ATCO', 'ASSIST', 'COORD', 'SUP', 'CHEFE'];
  function ajustarFuncoes() {
    const todos = sel('orgao').value === '' && sel('orgao').options.length > 1;
    for (const o of sel('cenario').options) if (FUNCOES_DO_ORGAO.includes(o.value)) o.disabled = todos;
    if (todos && FUNCOES_DO_ORGAO.includes(sel('cenario').value)) sel('cenario').value = 'INSTR';
  }
  const preencherConsoles = () => {
    const atual = obterSim().cfg.operador ?? '';
    const opc = (v: string, t: string) => `<option value="${esc(v)}">${esc(t)}</option>`;
    const doOrgao = setoresDoOrgao(sel('orgao').value), noOrgao = new Set(doOrgao);
    const grupos = (ESPACO_ATIVO.agrupamentos ?? []).filter(g => g.setores.every(x => noOrgao.has(x))).map(g => ({ v: juntarConsole(g.setores), t: g.nome }));
    const completo = doOrgao.length > 1 ? { v: juntarConsole(doOrgao), t: `${sel('orgao').value || sel('orgao').selectedOptions[0]?.text || ''} completo (${doOrgao.length} setores, console único)` } : null;
    if (completo && grupos.some(g => g.v === completo.v)) completo.t = grupos.find(g => g.v === completo.v)!.t;
    const conhecidos = new Set(['', ...doOrgao, ...grupos.map(g => g.v), ...(completo ? [completo.v] : [])]);
    sel('console').innerHTML = `<option value="">Todos (observação)</option>
      ${completo ? opc(completo.v, completo.t) : ''}
      <optgroup label="Um setor">${doOrgao.map(o => opc(o, comFrequencia(o))).join('')}</optgroup>
      ${grupos.filter(g => g.v !== completo?.v).length ? `<optgroup label="Setores agrupados num console">${grupos.filter(g => g.v !== completo?.v).map(g => opc(g.v, g.t)).join('')}</optgroup>` : ''}
      ${conhecidos.has(atual) ? '' : `<optgroup label="Meu agrupamento">${opc(atual, atual)}</optgroup>`}`;
    sel('console').value = atual;
    desenharSoma();
  };
  /** Cenário inicial pelo console em uso (APP por padrão). */
  const iniciarCenario = () => {
    const op = obterSim().cfg.operador, org = op ? setoresDoConsole(op)[0]?.split(' ')[0] ?? '' : '';
    sel('cenario').value = org ? 'ATCO' : 'INSTR';   // sem console: abre como instrutor (visão geral)
    preencherOrgaos(); sel('orgao').value = org && orgaosDoCenario('').includes(org) ? org : ''; ajustarFuncoes();
  };
  /**
   * "Somar setores ao meu console": com um console escolhido, caixas com os setores do mesmo órgão (ex.: os 6 do
   * APP-SP 2000). Marcar junta o setor ao console (agrupamento); os não marcados seguem automáticos.
   */
  function desenharSoma() {
    const atual = obterSim().cfg.operador, meus = setoresDoConsole(atual);
    const orgaos = new Set(meus.map(x => x.split(' ')[0]));
    const candidatos = ESPACO_ATIVO.consoles.filter(c => orgaos.has(c.split(' ')[0]));
    const caixa = $('somaSetores');
    if (!atual || candidatos.length < 2 || orgaos.size > 1) {   // vários órgãos: use os agrupamentos prontos
 caixa.hidden = true; caixa.innerHTML = ''; return; }
    caixa.hidden = false;
    caixa.innerHTML = `<span class="fonte" title="Setores marcados ficam no seu console (passagem entre eles automática). Os demais seguem no automático: plano de voo, saídas, chegadas e final; o instrutor pode vetorá-los.">Setores no meu console:</span>
      ${candidatos.map(c => `<label class="chk"><input type="checkbox" value="${esc(c)}"${meus.includes(c) ? ' checked' : ''}> ${esc(c.split(' ').slice(1).join(' ') || c)}</label>`).join(' ')}`;
  }
  $('somaSetores').addEventListener('change', () => {
    const marcados = [...$('somaSetores').querySelectorAll<HTMLInputElement>('input:checked')].map(i => i.value);
    const ordem = ESPACO_ATIVO.consoles.filter(c => marcados.includes(c));
    if (!ordem.length) { desenharSoma(); return; }   // pelo menos um setor (para observar, use "Todas")
    obterSim().cfg.operador = juntarConsole(ordem); preencherConsoles(); sel('console').dispatchEvent(new Event('change'));
  });
  iniciarCenario(); preencherConsoles();
  sel('espaco').value = ESPACO_ATIVO.id;
  sel('espaco').addEventListener('change', () => {
    ctl.trocarEspaco(sel('espaco').value); preencherOrgaos(); preencherConsoles(); preencherSubmapa(); aplicarFuncao(); sel('console').dispatchEvent(new Event('change'));
  });
  let cenarioAnterior = sel('cenario').value;
  sel('cenario').addEventListener('change', () => {
    if (sel('cenario').value === 'BASICO') { sel('cenario').value = cenarioAnterior; window.open('./basico.html', '_blank', 'noopener'); return; }
    if (sel('cenario').value === 'AREAS') { sel('cenario').value = cenarioAnterior; window.open('./portal.html', '_blank', 'noopener'); return; }
    cenarioAnterior = sel('cenario').value;
    obterSim().cfg.operador = null; preencherConsoles(); sel('console').dispatchEvent(new Event('change'));
    aplicarFuncao(); desenharSel();   // painel da aeronave: instruções desligadas para assistente, coordenador e chefe
  });
  /**
   * Função → o que se vê. ATCO: só o mapa do seu órgão, setores do console em destaque. Assistente: escolhe o
   * console em que trabalha (destaque e caixas de handoff dele), sem controlar: as aeronaves seguem no automático.
   * Coordenador, Supervisor e Chefe de Equipe: só o seu órgão, sem console (aeronaves do órgão em destaque), quadro
   * dos setores; o Chefe vê também o efetivo previsto. Assistente, coordenador e Chefe de Equipe não instruem (ui/funcao.ts).
   * Instrutor: os 4 órgãos, mapa geral, quadro de todos e qualquer console (inclusive APP e ACC).
   */
  function aplicarFuncao(enquadrar = true) {
    const f = sel('cenario').value, instr = f === 'INSTR', gestor = f === 'SUP' || f === 'CHEFE' || f === 'COORD', org = sel('orgao').value;
    $('linConsole').hidden = gestor; $('linMapa').hidden = !instr; $('quadroSec').hidden = !(gestor || instr);
    $('quadroFuncao').textContent = instr ? '(instrutor: 4 órgãos)' : f === 'CHEFE' ? '(chefe de equipe)' : f === 'SUP' ? '(supervisor)' : f === 'COORD' ? '(coordenador)' : '';
    const cmd = $<HTMLInputElement>('cmdTxt'), sem = semInstrucao();
    cmd.dataset.tit ??= cmd.title; cmd.disabled = sem; cmd.title = sem ? msgSemInstrucao() : cmd.dataset.tit;
    tela.op.orgaosMapa = instr || !org ? ORGAOS_MAPA : [org];
    tela.op.orgaoDestaque = gestor ? org : null;
    if (!instr) { sel('mapa').value = org; preencherSubmapa(); }
    if (gestor && obterSim().cfg.operador) { obterSim().cfg.operador = null; preencherConsoles(); sel('console').value = ''; tela.op.console = null; }
    aplicarMapa(false);
    if (enquadrar) { const meus = tela.op.console ? setoresDoConsole(tela.op.console) : []; tela.enquadrar(meus.length ? meus : instr ? (sel('mapa').value ? [sel('mapa').value] : undefined) : [org]); }
    ultQuadro = ''; desenharQuadro();
  }
  /** Mapas e submapas: Geral (4 órgãos) → mapa do órgão → submapa do setor. Enquadra e destaca. */
  function preencherSubmapa() {
    const o = sel('mapa').value;
    sel('submapa').innerHTML = o ? `<option value="">Órgão inteiro</option>${ESPACO_ATIVO.consoles.filter(x => x.split(' ')[0] === o && x !== o).map(x => `<option>${esc(x)}</option>`).join('')}` : '<option value="">—</option>';
    sel('submapa').disabled = !o || sel('submapa').options.length < 2;
  }
  function aplicarMapa(enquadrar = true) {
    const o = sel('mapa').value, sub = sel('submapa').value;
    tela.op.orgaoFoco = sel('cenario').value === 'INSTR' ? o || null : null;   // fora do instrutor, os outros órgãos nem aparecem
    tela.op.setoresFoco = sub ? [sub] : tela.op.console ? setoresDoConsole(tela.op.console) : null;
    if (enquadrar) tela.enquadrar(sub ? [sub] : o ? [o] : undefined);
    tela.invalidarFundo();
  }
  sel('mapa').addEventListener('change', () => { preencherSubmapa(); aplicarMapa(); });
  sel('submapa').addEventListener('change', () => aplicarMapa());
  preencherSubmapa();
  /** Quadro do órgão (supervisor, chefe de equipe, instrutor): aeronaves sob controle por setor e total por órgão (só redesenha quando muda). */
  let ultQuadro = '';
  function desenharQuadro() {
    if ($('quadroSec').hidden) return;
    const sim = obterSim(), n = new Map<string, number>();
    for (const t of sim.trafegos) n.set(t.ho.controle, (n.get(t.ho.controle) ?? 0) + 1);
    const f = sel('cenario').value, lista = f === 'INSTR' ? ORGAOS_MAPA : [sel('orgao').value].filter(Boolean);
    const html = lista.map(o => {
      const set = ESPACO_ATIVO.consoles.filter(x => x.split(' ')[0] === o);
      const tot = set.reduce((t, x) => t + (n.get(x) ?? 0), 0);
      return `<tr class="org"><th colspan="2"><button type="button" data-mapa="${o}">${o}</button></th><td class="n">${tot}</td></tr>` +
        set.map(x => `<tr><td><button type="button" data-mapa="${o}" data-sub="${esc(x)}">${esc(x.split(' ').slice(1).join(' ') || x)}</button></td><td class="fonte">${esc(frequencia(x) ?? '')}</td><td class="n">${n.get(x) ?? 0}</td></tr>`).join('');
    }).join('');
    if (html !== ultQuadro) {
      ultQuadro = html; $('quadro').innerHTML = `<thead><tr><th>Setor</th><th>Freq.</th><th class="n">Anv</th></tr></thead><tbody>${html}</tbody>`;
      // área de jurisdição (nomes da AIP: "FIR Brasília", "TMA São Paulo") e efetivo previsto (chefe de equipe)
      const jur = (o: string) => [...new Set(VOLUMES.filter(v => v.props.orgao.split(' ')[0] === o && !v.props.nome.includes('(complemento)'))
        .map(v => String((v.props as unknown as Record<string, unknown>).setor_aip ?? '').split(' SECT')[0]).filter(Boolean))].join(', ');
      $('jurisdicao').textContent = lista.map(o => { const j = jur(o); return `${o}: ${ESPACO_ATIVO.consoles.filter(x => x.split(' ')[0] === o).length} setores na área (${(PARAM_EFETIVO.setores_orgao as Record<string, number>)[o] ?? '?'} no órgão)${j ? ' · jurisdição ' + j + ' (parte na área do simulador)' : ''}`; }).join(' | ');
      $('efetivo').hidden = f !== 'CHEFE';
      if (f === 'CHEFE') {
        const ns = ESPACO_ATIVO.consoles.filter(x => x.split(' ')[0] === lista[0]).length;
        const so = (PARAM_EFETIVO.setores_orgao as Record<string, number>)[lista[0]] ?? ns, p = pessoalOrgao(lista[0], so), hh = (h: number) => { const m = Math.round((h % 24) * 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
        $('efetivo').innerHTML = `<caption>Pessoal do órgão com fadiga (ICA 63-33; classe ${p.classe}). Turnos: MOP nos APP, idealizador nos ACC; ciclo M T N F F (provisório); madrugada estimada</caption>
          <thead><tr><th>Turno</th><th class="n" title="controlador + assistente">C+A</th><th class="n" title="coordenador">Coord</th><th class="n">Sup</th><th class="n">Chefe</th><th class="n">Pos.</th><th class="n">Sala*</th></tr></thead><tbody>
          ${p.turnos.map(t => `<tr><td>${t.id} ${hh(t.ini)}–${hh(t.fim)}${t.pcrcc ? ' (PCRCC)' : ''}</td><td class="n">${t.comp.controle}+${t.comp.assistentes}${t.ajusteMop ? `<br><span class="fonte">+${t.ajusteMop} MOP</span>` : ""}</td><td class="n">${t.comp.coordenadores}</td><td class="n">${t.comp.supervisores}</td><td class="n">${t.comp.chefe}</td><td class="n">${t.comp.npo}</td><td class="n">${t.sala}</td></tr>`).join('')}
          <tr><td colspan="5">Efetivo operacional pela ICA (NMH ${p.nmh.toFixed(0)} h ÷ ${p.base} h × 1,23)</td><td class="n"><b>${p.eo}</b></td></tr>
          <tr><td colspan="5">Efetivo com a rendição no turno* (NMH ${p.nmhRendicao.toFixed(0)} h)</td><td class="n"><b>${p.eoRendicao}</b></td></tr>
          <tr><td colspan="6" class="fonte">* posições + rendidores para 2 h na posição e 30 min de intervalo (classes 1 e 2; 3 h e 15 min nas 3 e 4); supervisor fora do rodízio. Ciclo verificado: ${p.ciclo.join(' ')}</td></tr>
          ${p.verificacoes.map(v => `<tr><td colspan="3">${v.ok ? '✓' : '✗'} ${v.regra} <span class="fonte">(${v.fonte})</span></td><td colspan="3" class="n">${v.valor}<br><span class="fonte">${v.limite}</span></td></tr>`).join('')}</tbody>`;
      }
    }
  }
  $('quadro').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-mapa]'); if (!b) return;
    sel('mapa').value = b.dataset.mapa!; preencherSubmapa(); sel('submapa').value = b.dataset.sub ?? ''; aplicarMapa();
  });
  aplicarFuncao(false);   // estado inicial (o enquadramento de abertura é do main.ts: visão geral)
  sel('orgao').addEventListener('change', () => { ajustarFuncoes(); obterSim().cfg.operador = null; preencherConsoles(); sel('console').dispatchEvent(new Event('change')); aplicarFuncao(); });
  sel('console').addEventListener('change', () => {
    // assistente: o console é o seu posto de trabalho (destaque), mas não o controla (aeronaves no automático)
    tela.op.console = sel('console').value || null; obterSim().cfg.operador = sel('cenario').value === 'ASSIST' ? null : tela.op.console; desenharSoma(); desenharSel();
    // o mapa acompanha a posição: órgão do console (se for um só) e setores dele em destaque, enquadrados
    const meus = tela.op.console ? setoresDoConsole(tela.op.console) : [], orgs = [...new Set(meus.map(x => x.split(' ')[0]))];
    if (sel('cenario').value === 'INSTR') sel('mapa').value = orgs.length === 1 && ORGAOS_MAPA.includes(orgs[0]) ? orgs[0] : '';
    preencherSubmapa();
    aplicarMapa(false); if (meus.length) tela.enquadrar(meus);
  });
  const pmsCx = $('pms') as HTMLInputElement;
  pmsCx.checked = obterSim().cfg.pms;
  pmsCx.addEventListener('change', () => { const sim = obterSim(); sim.cfg.pms = pmsCx.checked; tela.invalidarFundo(); sim.log.add(sim.tS, 'sistema', `Point Merge SBGR ${sim.cfg.pms ? 'ligado' : 'desligado'}: vale para as chegadas geradas a partir de agora`); });
  sel('curva').value = obterSim().cfg.curva;
  sel('curva').addEventListener('change', () => { const sim = obterSim(); sim.cfg.curva = sel('curva').value as 'desempenho' | 'padrao'; sim.log.add(sim.tS, 'sistema', `Razão de curva: ${sim.cfg.curva === 'padrao' ? 'razão padrão (critério ATM002)' : 'desempenho do tipo (25°)'}`); });
  sel('varr').addEventListener('change', () => { obterSim().cfg.periodoVarreduraS = Number(sel('varr').value); });
  sel('proj').addEventListener('change', () => { tela.op.projecaoMin = Number(sel('proj').value); });
  sel('aneis').addEventListener('change', () => { tela.op.aneisNm = Number(sel('aneis').value); tela.invalidarFundo(); });
  $('geral').addEventListener('click', () => { sel('mapa').value = ''; preencherSubmapa(); aplicarMapa(); });
  sel('centro').addEventListener('change', () => { tela.op.centroAneis = sel('centro').value; tela.centrarEm(sel('centro').value); });
  $<HTMLInputElement>('norteM').checked = !!tela.op.norteMagnetico;
  $<HTMLInputElement>('norteM').addEventListener('change', e => { tela.op.norteMagnetico = (e.target as HTMLInputElement).checked; tela.invalidarFundo(); });
  $<HTMLInputElement>('realce').addEventListener('change', e => { tela.op.realceSetores = (e.target as HTMLInputElement).checked; tela.invalidarFundo(); });
  $<HTMLInputElement>('ext').addEventListener('change', e => { tela.op.estendida = (e.target as HTMLInputElement).checked; });
  // rótulos do mapa (declutter): a escolha fica salva no navegador
  tela.op.rotulos = lerRotulos(globalThis.localStorage ?? null);
  const caixasRot = [...$('rotulos').querySelectorAll<HTMLInputElement>('input[data-rot]')];
  let antesEss: Rotulos = { ...ROTULOS_TODOS };
  const mostrarRot = () => {
    const r = tela.op.rotulos!; caixasRot.forEach(i => { i.checked = r[i.dataset.rot as keyof Rotulos]; });
    $('rotEss').setAttribute('aria-pressed', String(soEssencial(r))); $('rotEss').textContent = soEssencial(r) ? 'Mostrar rótulos' : 'Só essencial';
  };
  const aplicarRot = (r: Rotulos) => { tela.op.rotulos = r; salvarRotulos(globalThis.localStorage ?? null, r); mostrarRot(); tela.invalidarFundo(); };
  caixasRot.forEach(i => i.addEventListener('change', () => aplicarRot({ ...tela.op.rotulos!, [i.dataset.rot!]: i.checked })));
  $('rotEss').addEventListener('click', () => {
    const r = tela.op.rotulos!;
    if (soEssencial(r)) aplicarRot(soEssencial(antesEss) ? { ...ROTULOS_TODOS } : antesEss);
    else { antesEss = { ...r }; aplicarRot({ ...ROTULOS_ESSENCIAL }); }
  });
  mostrarRot();
  sel('vel').addEventListener('change', () => { ctl.velocidade = Number(sel('vel').value); });
  $('pausa').addEventListener('click', () => { ctl.pausado = !ctl.pausado; $('pausa').textContent = ctl.pausado ? 'Continuar' : 'Pausar'; });
  $('reini').addEventListener('click', () => { ctl.reiniciar(Number(sel('nAnv').value), Number($<HTMLInputElement>('seed').value) || 7); });

  let filtro: TipoEvento | 'todos' = 'todos';
  $('filtros').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button'); if (!b) return;
    filtro = b.dataset.f as typeof filtro;
    $('filtros').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    atualizar(true);
  });

  // aeronave selecionada + instruções
  let selId: string | null = null;
  let ultHo = '';   // chave do último bloco de handoff desenhado (evita redesenhar os botões sem mudança)
  tela.onSelecionar = id => { selId = id; desenharSel(); };
  function desenharSel() {
    const sim = obterSim(), tr = sim.trafegos.find(t => t.a.id === selId);
    if (!tr) { $('sel').innerHTML = '<h2>Aeronave</h2><p class="vazio">Clique num alvo para selecionar. Arraste para mover a vista, use a roda para o zoom e Shift + arrastar para a régua de distância e rumo. Botão direito num alvo ou etiqueta abre o menu de alterações; clique de novo na etiqueta da aeronave selecionada para girá-la.</p>'; return; }
    const a = tr.a;
    $('sel').innerHTML = `<h2>${esc(a.id)} <small>${esc(a.tipo)}/${esc(a.esteira)} · ${esc(tr.fluxo)}${tr.destino ? ' → ' + esc(tr.destino) + ' ' + esc(tr.pista ?? '') : tr.origem ? ' ' + esc(tr.origem) + ' ' + esc(tr.pista ?? '') + ' ↑' : ''}</small></h2>
      <p class="info" id="selInfo"></p>
      <p class="info" id="selPerf"></p>
      <p class="info" id="selPv"></p>
      <p class="fonte">Desempenho: ${esc(tr.perf.fonte)}${tr.perf.estimado ? ' — <b>estimado</b>' : ''} · teto FL${Math.floor(tr.perf.tetoFt / 100)}</p>
      <div class="ho" id="selHo"></div>
      <form id="instr" class="instr">
        <label title="Proa magnética. Mude o valor e tecle Enter (ou clique em Proa). Tira a aeronave da rota.">Proa (M) <input id="iProa" data-t="proa" type="number" min="0" max="360" step="5" inputmode="numeric"></label>
        <select id="iSent" aria-label="Sentido" title="Sentido da curva: menor ângulo, ou força direita/esquerda"><option value="">menor ângulo</option><option value="D">à direita</option><option value="E">à esquerda</option></select>
        <button data-t="proa" title="Instrui a proa (Enter no campo faz o mesmo)">Proa</button>
        <label title="Nível de voo (FL) ou altitude em centenas de pés. Mude e tecle Enter. Não tira da rota.">Nível <input id="iNiv" data-t="nivel" type="number" min="10" max="450" step="10" inputmode="numeric" placeholder="FL/100 ft"></label><button data-t="nivel" title="Instrui o nível (Enter no campo faz o mesmo)">Nível</button>
        <label title="Velocidade indicada alvo (kt). Mude e tecle Enter. Limitada ao envelope do tipo.">Vel. <input id="iVel" data-t="velocidade" type="number" min="80" max="380" step="10" inputmode="numeric" placeholder="kt IAS"></label><button data-t="velocidade" title="Instrui a velocidade (Enter no campo faz o mesmo)">Velocidade</button>
        <button data-t="rota" class="sec" title="Volta ao plano: rota, níveis e velocidades programados">Retomar navegação</button>
      </form>
      <p class="fonte" id="instrRes" role="status">Mude o valor e tecle Enter, ou clique no botão ao lado.</p>`;
    $<HTMLInputElement>('iProa').value = String(Math.round(obterSim().magnetico(a.proa) / 5) * 5 % 360);
    $<HTMLInputElement>('iNiv').value = String(Math.round(a.altAlvoFt / 100));
    $<HTMLInputElement>('iVel').value = String(Math.round((tr.velInstruida?.casKt ?? obterSim().velocidades(a.id)?.casKt ?? 250) / 10) * 10);
    if (semInstrucao()) { $('instr').querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('input,select,button').forEach(x => { x.disabled = true; }); $('instrRes').textContent = msgSemInstrucao(); }
    // handoff: delegação de eventos (os botões são redesenhados a cada atualização do painel)
    $('selHo').addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-h]'); if (!b) return;
      const sim = obterSim(), op = sim.cfg.operador; if (!op) return;
      const para = b.dataset.h === 'oferecer' ? $<HTMLSelectElement>('hoPara').value : undefined;
      sim.handoff(a.id, b.dataset.h as AcaoHandoff, op, para);
      ultHo = ''; atualizar(true);
    });
    // Enter num campo executa a instrução desse campo (antes, o Enter não fazia nada); clique no botão também
    const instruir = (t: 'proa' | 'nivel' | 'velocidade' | 'rota') => {
      const v = t === 'proa' ? Number($<HTMLInputElement>('iProa').value) : t === 'nivel' ? Number($<HTMLInputElement>('iNiv').value) * 100 : t === 'velocidade' ? Number($<HTMLInputElement>('iVel').value) : undefined;
      if (v !== undefined && !Number.isFinite(v)) return;
      if (semInstrucao()) { $('instrRes').textContent = msgSemInstrucao(); $('instrRes').classList.add('erro'); return; }
      const r = obterSim().instruir(a.id, t, v, ($<HTMLSelectElement>('iSent').value || undefined) as 'D' | 'E' | undefined, obterSim().cfg.operador ?? 'instrutor');
      $('instrRes').textContent = r.texto; $('instrRes').classList.toggle('erro', !r.ok); $('instrRes').classList.toggle('ok', r.ok);
      atualizar(true);
    };
    $('instr').addEventListener('submit', e => {
      e.preventDefault();
      const alvo = (e as SubmitEvent).submitter as HTMLElement | null, foco = (e.target as Element).ownerDocument.activeElement as HTMLElement | null;   // painel pode estar em outra janela
      // Enter num campo: o navegador manda o 1º botão como submitter; vale o campo em foco
      const t = ((foco?.tagName === 'INPUT' ? foco.dataset.t : undefined) ?? alvo?.dataset.t) as 'proa' | 'nivel' | 'velocidade' | 'rota' | undefined;
      if (t) instruir(t);
    });
    atualizar(true);
  }
  desenharSel();

  /** Bloco de handoff da selecionada: quem tem controle/comunicação, próximo setor e ações do console. */
  function desenharHo(sim: Simulacao, tr: Simulacao['trafegos'][number]) {
    const op = sim.cfg.operador, st = op ? sim.estadoHandoff(tr.a.id, op) : null, r = tr.ho, px = tr.proximo;
    const opcoes = [...new Set([px?.orgao, ...ESPACO_ATIVO.consoles, tr.destino ? `TWR-${tr.destino}` : undefined, 'EXT'].filter((o): o is string => !!o && o !== op))];
    const chave = JSON.stringify([op, st, r, px?.orgao, px && Math.round(px.emS / 5)]);
    if (chave === ultHo) return; ultHo = chave;
    const ROT_EST: Record<string, string> = { naoConcernido: 'não concernido', notificado: 'notificado', pendenteEntrada: 'HANDOFF RECEBIDO', assumido: 'assumido', pendenteSaida: 'handoff oferecido', transferido: 'transferido — comunicação ainda aqui', comTransferida: 'comunicação transferida' };
    const botoes = !op ? '<p class="fonte">Escolha a posição (acima) para operar o handoff. Sem posição, todos os setores são automáticos.</p>'
      : st === 'pendenteEntrada' ? '<button type="button" data-h="aceitar" class="crit" title="Assume o controle da aeronave oferecida pelo setor anterior">Aceitar (A)</button><button type="button" data-h="recusar" class="sec" title="Recusa a oferta: o setor anterior continua com o controle">Recusar</button>'
      : st === 'assumido' ? `<select id="hoPara" aria-label="Órgão de destino" title="Setor que vai receber a aeronave">${opcoes.map(o => `<option value="${esc(o)}">${esc(comFrequencia(o))}</option>`).join('')}</select><button type="button" data-h="oferecer"${px && px.emS <= 60 ? ' class="aviso"' : ''} title="Oferece a aeronave ao setor escolhido, antes do limite">Oferecer handoff (H)</button>`
      : st === 'pendenteSaida' ? '<button type="button" data-h="retomar" class="sec" title="Cancela a oferta feita">Retomar oferta</button>'
      : st === 'transferido' ? `<button type="button" data-h="transferirCom" class="aviso" title="O outro setor aceitou: mande a aeronave para a frequência dele">Transferir comunicação (T)${r.aceito && frequencia(r.aceito.para) ? ' → ' + esc(frequencia(r.aceito.para)!) : ''}</button>` : '';
    // criticidade: vermelho = ação sua agora (handoff recebido; limite a menos de 60 s sem oferta); âmbar = pendente
    const nivel = st === 'pendenteEntrada' || (st === 'assumido' && px && px.orgao !== op && px.emS <= 60) ? 'crit' : st === 'transferido' || st === 'pendenteSaida' ? 'aviso' : '';
    $('selHo').className = `ho ${nivel}`;
    $('selHo').innerHTML = `${st === 'assumido' && px && px.orgao !== op && px.emS <= 60 ? `<p class="info"><b>Limite com ${esc(px.orgao)} em ${Math.round(px.emS)} s — ofereça o handoff</b></p>` : ''}<p class="info">Controle ${esc(r.controle)} · comunicação ${esc(comFrequencia(r.comunicacao))}${px ? ` · próximo ${esc(comFrequencia(px.orgao))} em ${Math.round(px.emS)} s` : ''}${op ? ` · <b>${esc(ROT_EST[st!] ?? '')}</b>` : ''}</p><div class="btns">${botoes}</div>`;
  }

  /**
   * Strips do console: aeronaves com controle ou comunicação na posição, oferecidas a ela, ou previstas
   * para entrar dentro da antecedência do handoff. Ordem: handoff recebido, assumidas, demais.
   */
  let ultStrips = '';
  function desenharStrips(sim: Simulacao) {
    const op = sim.cfg.operador;
    if (!op) { if (ultStrips !== '-') { ultStrips = '-'; $('stripsOp').textContent = ''; $('strips').innerHTML = '<p class="vazio">Escolha a posição para ver as strips do console.</p>'; } return; }
    const ant = sim.cfg.handoff.antecedenciaS, meus = setoresDoConsole(op);
    const ORD: Record<string, number> = { pendenteEntrada: 0, transferido: 1, pendenteSaida: 2, assumido: 3, notificado: 4, comTransferida: 5, naoConcernido: 6 };
    const linhas = sim.trafegos
      .filter(t => { const m = (o?: string | null) => !!o && meus.includes(o); return m(t.ho.controle) || m(t.ho.comunicacao) || m(t.ho.oferta?.para) || (m(t.proximo?.orgao) && t.proximo!.emS <= ant); })
      .map(t => ({ t, st: sim.estadoHandoff(t.a.id, op) ?? 'naoConcernido' }))
      .sort((x, y) => ORD[x.st] - ORD[y.st] || x.t.a.id.localeCompare(y.t.a.id));
    const fl = (n?: number) => n === undefined ? '—' : String(Math.round(n / 100)).padStart(3, '0');
    const EST: Record<string, string> = { pendenteEntrada: 'HO RECEBIDO', transferido: 'TOC pendente', pendenteSaida: 'oferecido', assumido: 'assumido', notificado: 'prevista', comTransferida: 'com. transferida', naoConcernido: '' };
    const html = linhas.map(({ t, st }) => `<div class="strip ${st}${t.a.id === selId ? ' sel' : ''}" data-id="${esc(t.a.id)}">
      <b>${esc(t.a.id)}</b><span>${esc(t.a.tipo)}/${esc(t.a.esteira)}</span><span>${esc(t.pv.ssr)}</span>
      <span>${esc(t.destino ? `${t.destino} ${t.pista ?? ''}` : t.origem ? `${t.origem} ${t.pista ?? ''} ↑` : t.fluxo)}</span>
      <span>CFL ${fl((t.a.cfl ?? 0) * 100)}</span><span>XFL ${fl(t.pv.xfl)}</span>
      <span>${esc(sim.proximoFixo(t) ?? (t.manual ? 'vetorada' : '—'))}</span>
      <span>${esc(t.proximo ? `${t.proximo.orgao} ${Math.round(t.proximo.emS / 5) * 5} s` : '—')}</span><em>${esc(EST[st])}</em></div>`).join('');
    const chave = op + html;   // redesenha só quando muda (tempo em passos de 5 s), para não perder clique
    $('stripsOp').textContent = `${comFrequencia(op)} · ${linhas.length}`;
    if (chave !== ultStrips) { ultStrips = chave; $('strips').innerHTML = html || '<p class="vazio">Nenhuma aeronave.</p>'; }
  }

  let ultimoN = -1;
  function atualizar(forcar = false) {
    const sim = obterSim();
    const tr = sim.trafegos.find(t => t.a.id === selId);
    if (selId && !tr) { tela.selecionar(null); }
    if (tr && raiz.querySelector('#selInfo')) {
      const p = sim.plotes.get(tr.a.id)?.at(-1);
      const l = p ? linhasEtiqueta({ indicativo: tr.a.id, altFt: p.altFt, gsKt: p.gsKt, vsFpm: p.vsFpm, cfl: tr.a.cfl, tipo: tr.a.tipo, esteira: tr.a.esteira }, true) : [];
      $('selInfo').textContent = `${l.slice(1).join('  ')} · proa ${String(Math.round(obterSim().magnetico(tr.a.proa)) % 360).padStart(3, '0')}M · setor ${tr.volume ?? '—'} (${tr.dono ?? 'sem dono'})${tr.manual ? ' · sob vetoração' : ''}`;
      const v = sim.velocidades(tr.a.id);
      desenharHo(sim, tr);
      const st = sim.alertasSTCA.find(x => x.a === tr.a.id || x.b === tr.a.id);
      $('sel').classList.toggle('crit', st?.nivel === 'perda'); $('sel').classList.toggle('aviso', st?.nivel === 'previsto');
      // tela do controlador: velocidade no SOLO (é o que o radar mede); IAS/Mach ficam na estação do pseudopiloto
      if (v) $('selPerf').textContent = `GS ${Math.round(tr.a.gsKt)} kt · ${Math.round(tr.a.razaoVerticalFpm)} ft/min · curva ${tr.a.razaoCurvaGrausS.toFixed(1).replace('.', ',')}°/s${tr.velInstruida ? ` · instruída ${velTxt(tr)}` : ''}`;
      $('selPv').textContent = `SSR ${tr.pv.ssr} · CFL ${String(tr.a.cfl).padStart(3, '0')}${tr.pv.xfl ? ` · XFL ${String(Math.round(tr.pv.xfl / 100)).padStart(3, '0')}${tr.pv.xflCom ? ' (' + tr.pv.xflCom + ')' : ''}` : ''} · próximo fixo ${sim.proximoFixo(tr) ?? '—'} · rota ${tr.rota.slice(tr.i).map(f => f.nome ?? '·').join(' ')}`;
    }
    const al = [
      ...sim.alertasSTCA.map(x => `<li class="${x.nivel}">STCA ${x.nivel === 'perda' ? 'perda' : 'previsto ' + Math.round(x.emS) + ' s'} · ${esc(x.a)} × ${esc(x.b)} · ${x.horizNm.toFixed(1).replace('.', ',')} NM / ${Math.round(x.vertFt)} ft</li>`),
      ...sim.alertasEsteira.map(x => `<li class="previsto">Esteira ${esc(x.grupoPista)} · ${esc(x.lider)} → ${esc(x.seguidor)} · ${x.espacamentoNm.toFixed(1).replace('.', ',')} de ${x.exigidoNm} NM</li>`),
    ];
    desenharStrips(sim); desenharQuadro();
    $('alertas').innerHTML = al.length ? al.join('') : '<li class="vazio">Nenhum</li>';
    const ev = sim.log.lista(filtro === 'todos' ? undefined : filtro);
    if (forcar || ev.length !== ultimoN) {
      ultimoN = ev.length;
      $('eventos').innerHTML = ev.slice(-150).reverse().map(e =>
        `<li class="${e.tipo}"><time>${hhmmss(e.tSimS)}</time><b>${ROT[e.tipo]}</b> ${esc(e.texto)}</li>`).join('') || '<li class="vazio">Sem eventos</li>';
    }
  }
  return { atualizar, mostrarMetricas: (s: string) => { $('met').textContent = s; }, redesenharSel: desenharSel };
}
