/**
 * Painel do supervisor (F1) e das funções do órgão (F1b), dentro do painel do controlador, logo abaixo do "Quadro do
 * órgão". O que cada função vê:
 *  - Supervisor, Chefe de Equipe e Instrutor: configuração de setores (abrir; fechar = agrupar), carga por console com
 *    NRef/NPico e alerta verde/amarelo/vermelho, recomendação de abertura, avisos e propostas do assistente e do
 *    coordenador (ciente, aprovar, recusar) e LRO eletrônico só com códigos.
 *  - Coordenador: a sua região (1 coordenador para cada 3 a 5 posições ativas), a carga dos consoles dela, aviso de
 *    NRef e proposta de abrir setor ao supervisor. Não abre nem fecha setor.
 *  - Assistente: o console em que trabalha (escolhido em "Setores"), a carga e o alerta dele, aviso de NRef, pedido
 *    de desagrupamento e o tráfego relacionado (entradas e saídas previstas). Não controla nem instrui.
 *
 * Tudo é evidência para o supervisor decidir: nada abre ou fecha sozinho, nada aprova ou reprova. Núcleo e fontes em
 * core/supervisor.ts; requisitos, parâmetros a validar e roteiro de teste em docs/supervisor_f1.md.
 */
import { ESPACO_ATIVO, VOLUMES, setoresDoConsole, type Simulacao } from '../core/cenario';
import {
  AlertasLRO, CaixaAvisos, CODIGOS_LRO, RegioesLRO, ConfiguracaoSetores, LRO, MonitorCarga, NOME_FUNCAO, OPERADOR_OK, PARAM_SUPERVISOR,
  POSICOES_POR_COORDENADOR, centroide, coordenadoresPrevistos, nomeConsole, regioesCoordenacao, rotuloConsole, transicoesConsole,
  type Aviso, type CargaConsole, type FuncaoAviso, type Nivel, type Regiao, type Transicao,
} from '../core/supervisor';
import { ORGAOS_MAPA } from '../view2d/tela';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const hh = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map(v => String(v).padStart(2, '0')).join(':');
/** Forma além da cor (WCAG 1.4.1): quem não distingue as cores lê o símbolo. */
const SIMBOLO: Record<Nivel, string> = { verde: '●', amarelo: '▲', vermelho: '■' };
const rot = (nome: string) => rotuloConsole(nome.split(' + '));

/** Previsão de carga refeita a cada 15 s de simulação (custo em tests/ref/bench_supervisor.txt). Projeto. */
export const PREVISAO_CADA_S = 15;
/** Registros do LRO mostrados na tela (o CSV leva todos). Projeto. */
const LRO_NA_TELA = 10;
/** Entradas e saídas mostradas ao assistente, cada lista (o resto vira "+N"). Projeto. */
const TRAFEGO_NA_TELA = 8;
/** Avisos já respondidos que ficam à vista (os pendentes aparecem todos). Projeto. */
const RESPONDIDOS_NA_TELA = 3;
/** Funções que veem esta seção, o nome no log e o código padrão de cada uma (só código da escala, nunca o nome). */
const FUNCOES: Record<string, { quem: string; codigo: string; titulo: string }> = {
  SUP: { quem: 'Supervisor', codigo: 'SUP1', titulo: 'Supervisor: setores, carga e LRO' },
  CHEFE: { quem: 'Chefe de Equipe', codigo: 'CH1', titulo: 'Chefe de Equipe: setores, carga e LRO' },
  INSTR: { quem: 'Instrutor', codigo: 'IN1', titulo: 'Instrutor: setores, carga e LRO dos 4 órgãos' },
  COORD: { quem: 'Coordenador', codigo: 'CO1', titulo: 'Coordenador: a sua região, carga e propostas' },
  ASSIST: { quem: 'Assistente', codigo: 'AS1', titulo: 'Assistente: o seu console, carga e coordenação' },
};
/** Quem decide (abre, fecha, responde avisos e registra no LRO). */
const DECIDE = ['SUP', 'CHEFE', 'INSTR'];

interface Estado {
  sim: Simulacao; chave: string; cfg: ConfiguracaoSetores; mon: MonitorCarga; al: AlertasLRO;
  prev: Map<string, number[]>; donos: Map<string, (string | null)[]>; tPrev: number;
}
/** Destaca setores no mapa e, se pedido, enquadra (main.ts liga à tela). */
export type Focar = (destaque: string[] | null, enquadrar: string[] | null) => void;

export function montarSecaoSupervisor(painel: HTMLElement, obterSim: () => Simulacao, focar?: Focar) {
  const H = PARAM_SUPERVISOR.horizonteMin;
  const s = document.createElement('section'); s.className = 'grp'; s.id = 'svSec'; s.hidden = true;
  s.innerHTML = `<h2><span id="svTitulo"></span> <small>F1 · evidência; a decisão é do supervisor</small></h2>
    <div class="lin"><label for="svOp">Seu código</label><input id="svOp" maxlength="6" autocomplete="off" spellcheck="false" title="Código da escala (ex.: SUP1, CO2, AS3), nunca o nome"></div>
    <p class="sv-res" id="svRes" role="status"></p>
    <p class="fonte" id="svResumo"></p>
    <div class="lin" id="svRegLin" hidden><label for="svRegiao">Sua região</label><select id="svRegiao" title="Regiões do órgão: 1 coordenador para cada 3 a 5 posições de controle ativas (MOP do órgão). Divisão geométrica de projeto, a validar"></select></div>
    <div id="svAssist" class="sv-card" hidden><div id="svAsInfo"></div><div id="svAsAcao"></div><div id="svAsAv"></div><div id="svAsTr"></div></div>
    <div id="svAvisos" class="sv-avisos" aria-live="polite"></div>
    <div id="svRec" class="sv-rec" aria-live="polite"></div>
    <table class="quadro sv-tab" id="svTab"></table>
    <div id="svAcao" class="sv-acao"></div>
    <p class="fonte"><span class="sv-n verde">${SIMBOLO.verde}</span> verde: até NRef−${PARAM_SUPERVISOR.margemAmarelo + 1}, sem previsão acima do NRef · <span class="sv-n amarelo">${SIMBOLO.amarelo}</span> amarelo: a ${PARAM_SUPERVISOR.margemAmarelo} do NRef ou no NRef, ou previsão acima dele em até ${H} min · <span class="sv-n vermelho">${SIMBOLO.vermelho}</span> vermelho: acima do NRef · SAT: acima do NPico, ou acima do NRef depois de mais de ${PARAM_SUPERVISOR.duracaoNPicoMin} min acima dele na hora (MCA 100-26: medidas ATFM).
      NRef/NPico pelo T médio de projeto (APP 10 min, ACC 20 min; MCA 100-26, Anexo IV); os valores declarados do órgão prevalecem. Conferir edição vigente.</p>
    <div id="svLroBloco">
    <h2>LRO eletrônico <small>só códigos, sem nomes</small></h2>
    <div class="lin"><label for="svCod">Código</label><select id="svCod">${Object.entries(CODIGOS_LRO).map(([c, d]) => `<option value="${c}">${c} — ${esc(d)}</option>`).join('')}</select></div>
    <div class="lin"><label for="svLocal">Local</label><select id="svLocal"></select></div>
    <div class="lin"><span></span><span class="btns"><button id="svReg" type="button">Registrar</button><button id="svCsv" type="button">Exportar CSV</button></span></div>
    <table class="quadro" id="svLro"></table>
    <p class="fonte">Lista de códigos de projeto, a validar; o modelo de LRO do órgão prevalece (ICA 63-33, 1.3.43; ICA 81-4). Cada órgão tem o seu LRO (ICA 63-33, 1.3.43): supervisor e chefe veem e exportam o do seu órgão; o instrutor, os 4. Avisos e propostas não entram no LRO (são coordenação); a decisão do supervisor entra (ABS). Vale para o cenário em curso: cenário novo, LRO novo (exporte antes).</p>
    </div>`;
  const quadroSec = painel.querySelector<HTMLElement>('#quadroSec');
  if (quadroSec) quadroSec.after(s); else painel.append(s);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => s.querySelector<T>('#' + id)!;
  const doc = (id: string) => document.querySelector<HTMLSelectElement>('#' + id);
  const funcao = () => doc('cenario')?.value ?? '';

  // área: o órgão da função; os 4 órgãos para o instrutor
  const orgaos = () => funcao() === 'INSTR' ? ORGAOS_MAPA : [doc('orgao')?.value ?? ''].filter(Boolean);
  const area = () => { const os = orgaos(); return ESPACO_ATIVO.consoles.filter(c => os.includes(c.split(' ')[0])); };
  const locais = () => [...new Set([...orgaos(), ...area()])];   // o órgão inteiro e os setores dele
  let st: Estado | null = null, lro = new LRO(locais), caixa = new CaixaAvisos(), regLro = new RegioesLRO(), cargas: CargaConsole[] = [], selecionado: string | null = null;
  let ultFuncao = '', regiaoNome = '', regiaoSetores: string[] = [], regioes: Regiao[] = [], regiao: Regiao | null = null, transicoes: Transicao[] = [];
  const codigos: Record<string, string> = {};
  const ult: Record<string, string> = {};
  /** Troca o conteúdo só quando muda (os botões não somem debaixo do clique). */
  const por = (id: string, html: string) => { if (ult[id] !== html) { ult[id] = html; $(id).innerHTML = html; } };

  // centro de cada setor (x leste, y norte, NM), para as regiões de coordenação
  const centros = new Map<string, { x: number; y: number } | null>();
  const centro = (setor: string) => {
    const k = ESPACO_ATIVO.id + '|' + setor;
    if (!centros.has(k)) centros.set(k, centroide(VOLUMES.filter(v => v.props.orgao === setor).flatMap(v => v.aneis)));
    return centros.get(k)!;
  };

  const res = (texto: string, erro = false) => { $('svRes').textContent = texto; $('svRes').className = 'sv-res ' + (erro ? 'erro' : 'ok'); };
  function preencherLocais(ar: string[]) {
    const os = orgaos();
    $<HTMLSelectElement>('svLocal').innerHTML = os.map(o => `<option value="${esc(o)}">${esc(o)} (órgão)</option>`).join('') + ar.filter(x => !os.includes(x)).map(x => `<option>${esc(x)}</option>`).join('');
  }
  /** Estado coerente com o cenário, a área e o console do aluno; refaz a configuração quando um deles muda. */
  function garantir(): Estado | null {
    const sim = obterSim(), ar = area();
    if (!ar.length) return null;
    if (st && st.sim !== sim) { st = null; lro = new LRO(locais); caixa = new CaixaAvisos(); regLro = new RegioesLRO(); delete ult.svLro; res('Cenário novo: configuração de setores, avisos e LRO recomeçam'); }
    const trav = sim.cfg.operador ? setoresDoConsole(sim.cfg.operador).filter(x => ar.includes(x)) : [];
    const chave = `${ESPACO_ATIVO.id}|${ar.join(',')}|${trav.join(',')}`;
    if (!st || st.chave !== chave) {
      if (st) sim.log.add(sim.tS, 'sistema', 'Supervisor: configuração de setores refeita (área ou console do aluno mudou)');
      // monitor (minutos na hora) e alertas do LRO seguem pelo nome do console: o mesmo console não gera VRM/SAT de novo
      st = { sim, chave, cfg: new ConfiguracaoSetores(ar, trav), mon: st?.mon ?? new MonitorCarga(), al: st?.al ?? new AlertasLRO(), prev: new Map(), donos: new Map(), tPrev: -Infinity };
      selecionado = null; delete ult.svAcao; regLro.reiniciar(); preencherLocais(ar);
    }
    return st;
  }

  /** Outra função no painel: o código de cada função fica guardado; título, blocos e foco do mapa refeitos. */
  function trocarFuncao(f: string) {
    if (FUNCOES[ultFuncao]) codigos[ultFuncao] = $<HTMLInputElement>('svOp').value.trim().toUpperCase();
    if (FUNCOES[f]) $<HTMLInputElement>('svOp').value = codigos[f] || FUNCOES[f].codigo;
    ultFuncao = f; selecionado = null; res('');   // cada função é outra pessoa: a mensagem da anterior não fica
    for (const k of Object.keys(ult)) if (k !== 'svLro') delete ult[k];
    if (FUNCOES[f]) $('svTitulo').textContent = FUNCOES[f].titulo;
    const decide = DECIDE.includes(f);
    $('svRegLin').hidden = f !== 'COORD'; $('svAssist').hidden = f !== 'ASSIST'; $('svLroBloco').hidden = !decide;
    for (const id of ['svRec', 'svTab', 'svAcao', 'svAvisos']) $(id).hidden = f === 'ASSIST';
  }

  function tick() {
    const f = funcao(), vis = !!FUNCOES[f] && orgaos().length > 0;
    if (f !== ultFuncao) trocarFuncao(f);
    s.hidden = !vis;
    const e = vis ? garantir() : null; if (!e) return;
    const sim = e.sim;
    if (Math.abs(sim.tS - e.tPrev) >= PREVISAO_CADA_S) { e.donos = sim.previsaoDonos(H); e.prev = sim.previsaoSetores(H, 60, e.donos); e.tPrev = sim.tS; }
    const agora = new Map<string, number>();
    for (const t of sim.trafegos) agora.set(t.ho.controle, (agora.get(t.ho.controle) ?? 0) + 1);
    cargas = e.mon.avaliar(sim.tS, e.cfg, agora, e.prev);
    e.al.avaliar(sim.tS, cargas, lro);
    const n = caixa.superar(sim.tS, new Set(cargas.map(c => c.nome)), orgaos());
    if (n) sim.log.add(sim.tS, 'sistema', `Avisos: ${n} pendente(s) superado(s) — a configuração de setores mudou antes da resposta`);
    regioes = orgaos().flatMap(o => regioesCoordenacao(e.cfg.consoles.filter(c => c[0].split(' ')[0] === o), centro)
      .map(r => orgaos().length > 1 ? { ...r, nome: `${o} ${r.nome}` } : r));
    regLro.avaliar(sim.tS, new Map(orgaos().map(o => [o, regioes.filter(r => r.consoles[0]?.[0].split(' ')[0] === o).length])), lro);
    if (f === 'ASSIST') desenharAssistente(e); else desenhar(e, f);
  }

  /** Região do coordenador: a escolhida; se ela sumiu (a configuração mudou), a que mais divide setores com ela. */
  function escolherRegiao(): Regiao | null {
    if (!regioes.length) return null;
    let r = regioes.find(x => x.nome === regiaoNome);
    if (!r) {
      const comuns = (x: Regiao) => x.consoles.flat().filter(c => regiaoSetores.includes(c)).length;
      r = regioes.reduce((a, b) => comuns(b) > comuns(a) ? b : a, regioes[0]);
    }
    regiaoNome = r.nome; regiaoSetores = r.consoles.flat();
    return r;
  }

  function desenhar(e: Estado, f: string) {
    const coord = f === 'COORD', decide = DECIDE.includes(f);
    let vis = cargas;
    if (coord) {
      regiao = escolherRegiao();
      const nomes = regioes.map(r => r.nome).join('|');
      if (ult.svRegiao !== nomes) { ult.svRegiao = nomes; $<HTMLSelectElement>('svRegiao').innerHTML = regioes.map(r => `<option>${esc(r.nome)}</option>`).join(''); }
      if ($<HTMLSelectElement>('svRegiao').value !== regiaoNome) $<HTMLSelectElement>('svRegiao').value = regiaoNome;
      const meus = new Set((regiao?.consoles ?? []).map(nomeConsole));
      vis = cargas.filter(c => meus.has(c.nome));
      // mapa: a região em destaque (órgão inteiro: sem destaque, o órgão enquadrado)
      const chaveFoco = `${regiaoNome}|${regiaoSetores.join(',')}`;
      if (focar && ult.foco !== chaveFoco) {
        ult.foco = chaveFoco;
        if (regioes.length > 1) focar(regiaoSetores, regiaoSetores); else focar(null, orgaos());
      }
    }
    const tot = vis.reduce((t, c) => t + c.nAgora, 0), nPos = e.cfg.consoles.length, kCoord = orgaos().reduce((t, o) => t + coordenadoresPrevistos(e.cfg.consoles.filter(c => c[0].split(' ')[0] === o).length), 0);
    const prevDe = `previsão de T+${hh(Math.max(0, e.tPrev))} (só as aeronaves já no cenário)`;
    $('svResumo').textContent = coord
      ? `${orgaos()[0]}: ${nPos} posição(ões) ativa(s) → ${regioes.length} região(ões) de coordenação (1 coordenador para cada ${POSICOES_POR_COORDENADOR.min} a ${POSICOES_POR_COORDENADOR.max} posições; MOP do órgão)${nPos < POSICOES_POR_COORDENADOR.min ? ' — com menos de 3 posições o MOP não prevê coordenador' : ''} · sua região: ${regiao?.nome ?? '—'}, ${vis.length} console(s), ${tot} aeronaves · ${prevDe}`
      : `${orgaos().join(', ')}: ${e.cfg.consoles.flat().length} setores em ${nPos} console(s) · ${tot} aeronaves em controle · coordenadores previstos: ${kCoord} (1 para cada ${POSICOES_POR_COORDENADOR.min} a ${POSICOES_POR_COORDENADOR.max} posições ativas; MOP do APP-SP, a validar nos ACC) · ${prevDe}`;
    // recomendações: só as que pedem ação; supervisor abre, coordenador propõe
    const rec = vis.filter(c => c.recomendacao).map(c => `<p class="${c.nivel}">${SIMBOLO[c.nivel]} ${esc(c.recomendacao!)}${c.abrir ? decide ? ` <button type="button" data-abrir="${esc(c.abrir)}">Abrir ${esc(c.abrir)}</button>` : ` <button type="button" data-propor="${esc(c.abrir)}">Propor abrir ${esc(c.abrir)}</button>` : ''}</p>`).join('')
      || `<p class="verde">Nenhuma recomendação: ${coord ? 'consoles da região' : 'todos os consoles'} até o NRef, sem previsão acima dele.</p>`;
    por('svRec', rec);
    const pend = new Map<string, Aviso[]>();
    for (const a of caixa.doOrgao(orgaos())) if (a.estado === 'pendente') pend.set(a.console, [...pend.get(a.console) ?? [], a]);
    const linhas = vis.map(c => {
      const sel = selecionado && c.setores.includes(selecionado) ? ' class="sel"' : '';
      const prevTit = c.minutosAteNRef ? `passa do NRef em ${c.minutosAteNRef} min` : 'sem previsão acima do NRef';
      const av = pend.get(c.nome);
      return `<tr${sel}><td><button type="button" data-c="${esc(c.setores[0])}" class="sv-c" title="${esc(nomeConsole(c.setores))}"><span class="sv-n ${c.nivel}" title="${c.nivel}">${SIMBOLO[c.nivel]}</span> ${esc(rotuloConsole(c.setores))}${c.travado ? ' (aluno)' : ''}</button>${c.saturacao ? '<span class="sv-sat" title="saturação (MCA 100-26)">SAT</span>' : ''}${av ? `<span class="sv-avb" title="${av.map(a => `${NOME_FUNCAO[a.funcao]} ${a.operador}: ${a.abrir ? 'propõe abrir ' + a.abrir : 'aviso de NRef'}`).join('; ')}">✉ ${av.length}</span>` : ''}</td>
        <td class="n${c.acimaNPico ? ' sv-pico' : ''}">${c.nAgora}</td><td class="n" title="${prevTit}">${c.prevMax}${c.minutosAteNRef ? `<small> ${c.minutosAteNRef}′</small>` : ''}</td><td class="n">${c.nref}/${c.npico}</td><td class="n">${c.acimaNRefMin}</td></tr>`;
    }).join('');
    por('svTab', `<thead><tr><th>Console</th><th class="n" title="aeronaves em controle agora">Agora</th><th class="n" title="máximo previsto nos próximos ${H} min (e em quantos min passa do NRef)">Prev.</th><th class="n">NRef/Pico</th><th class="n" title="minutos acima do NRef na última hora">min/h</th></tr></thead><tbody>${linhas}</tbody>`);
    if (coord) montarAcaoCoord(e); else montarAcao(e);
    desenharAvisos(decide, coord ? new Set(vis.map(c => c.nome)) : null);
    if (!decide) return;
    const meus = lro.doOrgao(orgaos()), ultimos = meus.slice(-LRO_NA_TELA).reverse();
    por('svLro', `<caption>LRO ${orgaos().length > 1 ? 'dos ' + orgaos().length + ' órgãos' : 'do ' + orgaos()[0]}: ${meus.length} registro(s)${meus.length > LRO_NA_TELA ? ` · últimos ${LRO_NA_TELA}` : ''}</caption>${ultimos.map(r =>
      `<tr title="${esc(CODIGOS_LRO[r.codigo])}"><td>${hh(r.tS)}</td><td><b>${r.codigo}</b></td><td>${esc(r.local.includes(' + ') ? rot(r.local) : r.local)}</td><td>${esc(r.operador)}</td></tr>`).join('')}`);
  }

  /** Avisos e propostas: o supervisor responde; o coordenador acompanha os da sua região. */
  function desenharAvisos(responde: boolean, so: Set<string> | null) {
    const lista = caixa.doOrgao(orgaos()).filter(a => !so || so.has(a.console) || (a.estado !== 'pendente' && a.abrir && so.has(a.abrir)));
    const pend = lista.filter(a => a.estado === 'pendente'), feitos = lista.filter(a => a.estado !== 'pendente').slice(-RESPONDIDOS_NA_TELA).reverse();
    por('svAvisos', `<h3 class="sv-titulo">Avisos e propostas ${responde ? 'para você' : 'da sua região'}${pend.length ? ` <span class="sv-pend">${pend.length} pendente(s)</span>` : ''}</h3>` +
      (pend.length + feitos.length ? `<ul class="sv-av">${[...pend, ...feitos].map(a => itemAviso(a, responde)).join('')}</ul>` : '<p class="fonte">Nenhum aviso do assistente ou do coordenador.</p>'));
  }
  function itemAviso(a: Aviso, responde: boolean) {
    const o = a.abrir ? `propõe abrir <b>${esc(a.abrir)}</b> de ${esc(rot(a.console))}` : `aviso de NRef: ${esc(rot(a.console))}`;
    const fim = a.estado === 'pendente'
      ? responde ? (a.abrir ? ' <button type="button" data-r="aprovada">Aprovar</button> <button type="button" data-r="recusada">Recusar</button>' : ' <button type="button" data-r="ciente">Ciente</button>') : ' — aguardando o supervisor'
      : ` — <b>${a.estado}</b>${a.resposta ? ` (${esc(a.resposta.operador)}, T+${hh(a.resposta.tS)})` : ''}`;
    return `<li class="${a.estado}" data-av="${a.id}">T+${hh(a.tS)} ${NOME_FUNCAO[a.funcao]} ${esc(a.operador)}: ${o} (${a.nAgora} agora, até ${a.prevMax} previstas, NRef ${a.nref})${fim}</li>`;
  }

  /** Ações do supervisor no console escolhido: fora da tabela, refeitas só quando a escolha ou a configuração mudam. */
  function montarAcao(e: Estado) {
    const c = selecionado ? e.cfg.consoleDe(selecionado) : undefined;
    const outros = c ? e.cfg.consoles.filter(o => o !== c && o[0].split(' ')[0] === c[0].split(' ')[0] && !o.some(x => e.cfg.travados.includes(x))) : [];
    if (!c) { por('svAcao', '<p class="fonte">Clique num console para abrir setor ou fechar (agrupar com outro).</p>'); return; }
    const trav = c.some(x => e.cfg.travados.includes(x));
    por('svAcao', `<p class="sv-titulo">${esc(nomeConsole(c))}</p>` + (trav ? '<p class="fonte">Console do aluno: mude pela tela do controlador.</p>' :
      (c.length > 1 ? `<div class="lin"><label for="svAbrirSel">Abrir</label><span class="btns"><select id="svAbrirSel">${c.map(x => `<option>${esc(x)}</option>`).join('')}</select><button type="button" id="svAbrir">Abrir</button></span></div>` : '') +
      (outros.length ? `<div class="lin"><label for="svAgrSel">Agrupar com</label><span class="btns"><select id="svAgrSel" title="Fechar este console: agrupar com outro do mesmo órgão">${outros.map(o => `<option value="${esc(o[0])}">${esc(rotuloConsole(o))}</option>`).join('')}</select><button type="button" id="svAgr">Fechar</button></span></div>` : '<p class="fonte">Sem outro console do mesmo órgão para agrupar.</p>')));
  }
  /** Ações do coordenador: avisar o supervisor (NRef) e propor abrir setor; quem abre é o supervisor. */
  function montarAcaoCoord(e: Estado) {
    const c = selecionado ? e.cfg.consoleDe(selecionado) : undefined;
    if (!c || !regiaoSetores.includes(c[0])) { por('svAcao', '<p class="fonte">Clique num console da sua região para avisar o supervisor ou propor abrir setor.</p>'); return; }
    por('svAcao', `<p class="sv-titulo">${esc(nomeConsole(c))}</p><div class="lin"><span></span><span class="btns"><button type="button" id="svAvCo">Avisar o supervisor (NRef)</button></span></div>` +
      (c.length > 1 ? `<div class="lin"><label for="svPropSel">Propor abrir</label><span class="btns"><select id="svPropSel">${c.map(x => `<option>${esc(x)}</option>`).join('')}</select><button type="button" id="svProp">Propor</button></span></div>` : '<p class="fonte">Console com um setor só: não há o que propor abrir.</p>'));
  }

  /** Assistente: o console da configuração que tem o 1º setor escolhido em "Setores". */
  function consoleDoAssistente(): { c: CargaConsole; meus: string[] } | null {
    const meus = setoresDoConsole(doc('console')?.value || null);
    const c = meus.length ? cargas.find(x => x.setores.includes(meus[0])) : undefined;
    return c ? { c, meus } : null;
  }
  function desenharAssistente(e: Estado) {
    const ac = consoleDoAssistente();
    $('svResumo').textContent = ac ? `${orgaos()[0]}: você é assistente de ${rotuloConsole(ac.c.setores)} · previsão de T+${hh(Math.max(0, e.tPrev))} (só as aeronaves já no cenário)` : `${orgaos()[0]}: escolha em "Setores" o console em que você é assistente`;
    if (!ac) { for (const id of ['svAsInfo', 'svAsAcao', 'svAsAv', 'svAsTr']) por(id, ''); transicoes = []; return; }
    const { c, meus } = ac, fora = meus.filter(x => !c.setores.includes(x)).length;
    if (focar && ult.foco !== `${meus.join(',')}|${c.nome}`) { ult.foco = `${meus.join(',')}|${c.nome}`; focar(c.setores, c.setores); }
    por('svAsInfo', `<p class="sv-titulo"><span class="sv-n ${c.nivel}" title="${c.nivel}">${SIMBOLO[c.nivel]}</span> ${esc(rotuloConsole(c.setores))}${c.saturacao ? ' <span class="sv-sat" title="saturação (MCA 100-26)">SAT</span>' : ''}</p>
      <p>${c.nAgora} agora · até ${c.prevMax} previstas em ${H} min${c.minutosAteNRef ? ` (passa do NRef em ${c.minutosAteNRef} min)` : ''} · NRef ${c.nref} · NPico ${c.npico} · ${c.acimaNRefMin} min acima do NRef na hora</p>
      ${c.recomendacao ? `<p class="${c.nivel}">${esc(c.recomendacao)}</p>` : '<p class="verde">Até o NRef, sem previsão acima dele.</p>'}
      ${fora ? `<p class="fonte">Seus setores estão em mais de um console da configuração: vale o de ${esc(meus[0])}.</p>` : ''}`);
    if (ult.svAsAcaoK !== c.nome) {   // refeito só quando o console muda (não perde a escolha do setor)
      ult.svAsAcaoK = c.nome;
      por('svAsAcao', `<div class="lin"><span></span><span class="btns"><button type="button" id="svAvAs" title="Avisar o coordenador e o supervisor: o NRef pode ser excedido (MOP do órgão)">Avisar NRef</button></span></div>` +
        (c.setores.length > 1 ? `<div class="lin"><label for="svDesSel">Desagrupar</label><span class="btns"><select id="svDesSel">${c.setores.map(x => `<option${x === (c.abrir ?? meus[0]) ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select><button type="button" id="svDes">Pedir desagrupamento</button></span></div>` : '<p class="fonte">Console com um setor só: não há o que desagrupar.</p>'));
    }
    const meusAv = caixa.itens.filter(a => a.console === c.nome || meus.includes(a.abrir ?? '')).slice(-RESPONDIDOS_NA_TELA).reverse();
    por('svAsAv', meusAv.length ? `<ul class="sv-av">${meusAv.map(a => itemAviso(a, false)).join('')}</ul>` : '');
    const ctl = new Map(e.sim.trafegos.map(t => [t.a.id, t.ho.controle]));
    transicoes = transicoesConsole(c.setores, ctl, e.donos);
    const ent = transicoes.filter(t => t.entrada), sai = transicoes.filter(t => !t.entrada);
    const lista = (ts: Transicao[], txt: (t: Transicao) => string) => `<ul>${ts.slice(0, TRAFEGO_NA_TELA).map(t => `<li><b>${esc(t.id)}</b> <small>em ${t.min}′ ${esc(txt(t))}</small></li>`).join('')}${ts.length > TRAFEGO_NA_TELA ? `<li>+${ts.length - TRAFEGO_NA_TELA}</li>` : ''}${ts.length ? '' : '<li class="fonte">nenhuma</li>'}</ul>`;
    por('svAsTr', `<h3 class="sv-titulo">Tráfego relacionado (${H} min, previsão de T+${hh(Math.max(0, e.tPrev))})</h3><div class="sv-tr">
      <div><b>Entram (${ent.length})</b>${lista(ent, t => 'de ' + (t.de || 'fora'))}</div><div><b>Saem (${sai.length})</b>${lista(sai, t => 'para ' + (t.para ?? 'fora ou pouso'))}</div></div>`);
  }

  function operador(): string | null {
    const op = $<HTMLInputElement>('svOp').value.trim().toUpperCase();
    if (OPERADOR_OK.test(op)) return op;
    res('Seu código: só o código da escala (ex.: SUP1, CO2, AS3), nunca o nome', true); $('svOp').focus(); return null;
  }
  const quem = () => FUNCOES[funcao()]?.quem ?? 'Supervisor';
  function abrir(setor: string) {
    const e = garantir(); if (!e) return;
    const op = operador(); if (!op) return;
    const r = e.cfg.abrir(setor); res(r.texto, !r.ok); if (!r.ok) return;
    lro.registrar(e.sim.tS, 'ABS', setor, op);
    e.sim.log.add(e.sim.tS, 'sistema', `${quem()} ${op}: ${r.texto}`);
    selecionado = setor; tick();
  }
  function agrupar(setor: string, com: string) {
    const e = garantir(); if (!e) return;
    const op = operador(); if (!op) return;
    const r = e.cfg.agrupar(setor, com); res(r.texto, !r.ok); if (!r.ok) return;
    lro.registrar(e.sim.tS, 'AGS', setor, op);
    e.sim.log.add(e.sim.tS, 'sistema', `${quem()} ${op}: ${r.texto}`);
    selecionado = com; tick();
  }
  /** Aviso (abrir = null) ou proposta de abrir setor, do assistente ou do coordenador, para o supervisor. */
  function enviar(f: FuncaoAviso, c: CargaConsole | undefined, abrirSetor: string | null) {
    const e = garantir(); if (!e) return;
    if (!c) { res('Escolha o console', true); return; }
    const op = operador(); if (!op) return;
    const r = caixa.enviar(e.sim.tS, f, op, c, abrirSetor); res(r.texto, !r.ok); if (!r.ok) return;
    e.sim.log.add(e.sim.tS, 'sistema', `${FUNCOES[f].quem} ${op}: ${r.texto}`);
    tick();
  }
  /** Resposta do supervisor. Aprovar abre o setor (LRO ABS com o código de quem aprovou). */
  function responder(id: number, decisao: 'ciente' | 'aprovada' | 'recusada') {
    const e = garantir(); if (!e) return;
    const op = operador(); if (!op) return;
    const a = caixa.itens.find(x => x.id === id); if (!a) return;
    if (decisao === 'aprovada' && a.abrir && a.estado === 'pendente') {
      const r = e.cfg.abrir(a.abrir);
      if (!r.ok) { res(`Não dá para abrir: ${r.texto}. Recuse a proposta ou escolha outra ação.`, true); return; }
      caixa.responder(id, e.sim.tS, op, 'aprovada');
      lro.registrar(e.sim.tS, 'ABS', a.abrir, op);
      e.sim.log.add(e.sim.tS, 'sistema', `${quem()} ${op}: proposta do ${NOME_FUNCAO[a.funcao]} ${a.operador} aprovada — ${r.texto}`);
      res(`Proposta aprovada: ${r.texto}`); selecionado = a.abrir; tick(); return;
    }
    const r = caixa.responder(id, e.sim.tS, op, decisao); res(r.texto, !r.ok); if (!r.ok) return;
    e.sim.log.add(e.sim.tS, 'sistema', `${quem()} ${op}: ${r.texto}`);
    tick();
  }
  const cargaDe = (setor: string | null) => setor ? cargas.find(c => c.setores.includes(setor)) : undefined;

  $('svRec').addEventListener('click', ev => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-abrir],[data-propor]'); if (!b) return;
    if (b.dataset.abrir) abrir(b.dataset.abrir); else enviar('COORD', cargaDe(b.dataset.propor!), b.dataset.propor!);
  });
  $('svTab').addEventListener('click', ev => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-c]'); if (!b) return;
    selecionado = b.dataset.c!;
    delete ult.svTab; tick();
  });
  $('svAcao').addEventListener('click', ev => {
    const id = (ev.target as HTMLElement).id;
    if (id === 'svAbrir') abrir($<HTMLSelectElement>('svAbrirSel').value);
    if (id === 'svAgr' && selecionado) agrupar(selecionado, $<HTMLSelectElement>('svAgrSel').value);
    if (id === 'svAvCo') enviar('COORD', cargaDe(selecionado), null);
    if (id === 'svProp') enviar('COORD', cargaDe(selecionado), $<HTMLSelectElement>('svPropSel').value);
  });
  $('svAvisos').addEventListener('click', ev => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-r]'), li = b?.closest<HTMLElement>('[data-av]');
    if (b && li) responder(Number(li.dataset.av), b.dataset.r as 'ciente' | 'aprovada' | 'recusada');
  });
  $('svAssist').addEventListener('click', ev => {
    const id = (ev.target as HTMLElement).id, ac = consoleDoAssistente();
    if (id === 'svAvAs') enviar('ASSIST', ac?.c, null);
    if (id === 'svDes') enviar('ASSIST', ac?.c, $<HTMLSelectElement>('svDesSel').value);
  });
  $('svRegiao').addEventListener('change', () => { regiaoNome = $<HTMLSelectElement>('svRegiao').value; selecionado = null; tick(); });
  $('svReg').addEventListener('click', () => {
    const e = garantir(); if (!e) return;
    const r = lro.registrar(e.sim.tS, $<HTMLSelectElement>('svCod').value, $<HTMLSelectElement>('svLocal').value, $<HTMLInputElement>('svOp').value);
    res(r.texto, !r.ok); if (r.ok) tick();
  });
  $('svCsv').addEventListener('click', () => {
    const os = orgaos(), n = lro.doOrgao(os).length;
    if (!n) { res('LRO vazio: nada a exportar', true); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + lro.csv(os) + '\n'], { type: 'text/csv;charset=utf-8' }));
    a.download = `lro_${os.join('_')}_${new Date().toISOString().slice(0, 16).replace(/[:T-]/g, '')}.csv`; a.click(); URL.revokeObjectURL(a.href);
    res(`CSV exportado: ${n} registro(s) do LRO ${os.length > 1 ? 'dos ' + os.length + ' órgãos' : 'do ' + os[0]}`);
  });
  // a função, o órgão e o console mudam a área: reavalia já, sem esperar o próximo segundo
  for (const id of ['cenario', 'orgao', 'console', 'espaco']) doc(id)?.addEventListener('change', () => setTimeout(tick, 0));
  setInterval(tick, 1000);
  // gancho para os testes no navegador
  Object.assign(s, { supervisor: { estado: () => st, lro: () => lro, caixa: () => caixa, visiveis: () => lro.doOrgao(orgaos()), cargas: () => cargas, regioes: () => regioes, regiao: () => regiao, transicoes: () => transicoes, tick } });
  return { tick };
}
