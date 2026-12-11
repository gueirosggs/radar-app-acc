/**
 * Painel do supervisor (F1) e das funções do órgão (F1b, F1c), dentro do painel do controlador, logo abaixo do
 * "Quadro do órgão". O que cada função vê:
 *  - Supervisor e Instrutor (operacional): configuração de setores (abrir; fechar = agrupar), carga por console com
 *    NRef/NPico e alerta verde/amarelo/vermelho, recomendação de abertura, coordenação (agrupar e desagrupar posições de
 *    coordenador), avisos e propostas do assistente e do coordenador (ciente, aprovar, recusar) e LRO só com códigos.
 *  - Chefe de Equipe (administrativo): vê o mesmo sem decidir; registra no LRO em campo próprio (origem "chefe de
 *    equipe") e confere o LRO (CNF). Não instrui aeronave (ui/funcao.ts).
 *  - Coordenador: a sua posição de coordenador (regiões fixas do órgão: MOP ou genéricas), a carga dos consoles dela,
 *    aviso de NRef e proposta de abrir setor ao supervisor. Não abre nem fecha setor.
 *  - Assistente: o console em que trabalha (escolhido em "Setores"), a carga e o alerta dele, aviso de NRef, pedido
 *    de desagrupamento e o tráfego relacionado (entradas e saídas previstas). Não controla nem instrui.
 * Avisos, propostas, respostas e mudanças da coordenação entram no LRO com o código e a origem de quem agiu.
 *
 * Tudo é evidência para o supervisor decidir: nada abre ou fecha sozinho, nada aprova ou reprova. Núcleo e fontes em
 * core/supervisor.ts; requisitos, parâmetros a validar e roteiro de teste em docs/supervisor_f1.md.
 */
import { ESPACO_ATIVO, VOLUMES, setoresDoConsole, type Simulacao } from '../core/cenario';
import {
  AlertasLRO, CaixaAvisos, CODIGOS_DE_ACAO, CODIGOS_LRO, ConfigCoordenacao, ConfiguracaoSetores, LIMITES_PRIVADO, LRO, MonitorCarga, NOME_FUNCAO,
  OPERADOR_OK, PARAM_SUPERVISOR, centroide, coordenacaoDoOrgao, lerArquivoCoordenacao, nomeConsole, rotuloConsole, transicoesConsole, txtFaixa,
  type Aviso, type CargaConsole, type EntradaPrivada, type FuncaoAviso, type Nivel, type Origem, type Transicao,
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
/** Funções que veem esta seção, o nome no log, o código padrão (só código da escala, nunca o nome) e a origem no LRO. */
const FUNCOES: Record<string, { quem: string; codigo: string; titulo: string; origem: Origem }> = {
  SUP: { quem: 'Supervisor', codigo: 'SUP1', titulo: 'Supervisor: setores, carga, coordenação e LRO', origem: 'supervisor' },
  CHEFE: { quem: 'Chefe de Equipe', codigo: 'CH1', titulo: 'Chefe de Equipe: acompanha a operação e confere o LRO', origem: 'chefe de equipe' },
  INSTR: { quem: 'Instrutor', codigo: 'IN1', titulo: 'Instrutor: setores, carga, coordenação e LRO dos 4 órgãos', origem: 'instrutor' },
  COORD: { quem: 'Coordenador', codigo: 'CO1', titulo: 'Coordenador: a sua posição, carga e propostas', origem: 'coordenador' },
  ASSIST: { quem: 'Assistente', codigo: 'AS1', titulo: 'Assistente: o seu console, carga e coordenação', origem: 'assistente' },
};
/** Quem decide (abre, fecha, responde avisos, agrupa a coordenação): o supervisor, que é operacional, e o instrutor. */
const DECIDE = ['SUP', 'INSTR'];
/** Quem vê a coordenação e o LRO do órgão: quem decide e o Chefe de Equipe (administrativo: registro próprio e conferência). */
const GESTAO = ['SUP', 'INSTR', 'CHEFE'];
/** Origem curta na tabela do LRO (o CSV leva a palavra inteira). */
const ORIGEM_CURTA: Record<Origem, string> = { sistema: 'sist.', supervisor: 'sup.', 'chefe de equipe': 'chefe', instrutor: 'instr.', coordenador: 'coord.', assistente: 'assist.' };
/** Uma posição de coordenador como a tela mostra: as regiões que reúne e os setores delas. */
interface PosCoord { orgao: string; nome: string; regioes: string[]; setores: string[] }

interface Estado {
  sim: Simulacao; chave: string; cfg: ConfiguracaoSetores; coord: ConfigCoordenacao; mon: MonitorCarga; al: AlertasLRO;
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
    <div class="lin" id="svRegLin" hidden><label for="svRegiao">Sua posição</label><select id="svRegiao" title="Posições de coordenador do órgão: regiões fixas (MOP do órgão ou genéricas) que o supervisor agrupa e desagrupa"></select></div>
    <div id="svAssist" class="sv-card" hidden><div id="svAsInfo"></div><div id="svAsAcao"></div><div id="svAsAv"></div><div id="svAsTr"></div></div>
    <div id="svAvisos" class="sv-avisos" aria-live="polite"></div>
    <div id="svRec" class="sv-rec" aria-live="polite"></div>
    <table class="quadro sv-tab" id="svTab"></table>
    <div id="svAcao" class="sv-acao"></div>
    <div id="svCoord" class="sv-card" hidden><div id="svCoInfo"></div><div id="svCoAcao"></div>
      <div class="lin"><label for="svPriv">Regiões do MOP</label><input id="svPriv" type="file" accept="application/json,.json" title="Arquivo privado do órgão (privado/coordenacao.json): fica só nesta página; não vai ao LRO, ao CSV, ao servidor nem ao repositório"></div></div>
    <p class="fonte"><span class="sv-n verde">${SIMBOLO.verde}</span> verde: até NRef−${PARAM_SUPERVISOR.margemAmarelo + 1}, sem previsão acima do NRef · <span class="sv-n amarelo">${SIMBOLO.amarelo}</span> amarelo: a ${PARAM_SUPERVISOR.margemAmarelo} do NRef ou no NRef, ou previsão acima dele em até ${H} min · <span class="sv-n vermelho">${SIMBOLO.vermelho}</span> vermelho: acima do NRef · SAT: acima do NPico, ou acima do NRef depois de mais de ${PARAM_SUPERVISOR.duracaoNPicoMin} min acima dele na hora (MCA 100-26: medidas ATFM).
      NRef/NPico pelo T médio de projeto (APP 10 min, ACC 20 min; MCA 100-26, Anexo IV); os valores declarados do órgão prevalecem. Conferir edição vigente.</p>
    <div id="svLroBloco">
    <h2>LRO eletrônico <small>só códigos, sem nomes</small></h2>
    <div class="lin"><label for="svCod">Código</label><select id="svCod">${Object.entries(CODIGOS_LRO).filter(([c]) => !CODIGOS_DE_ACAO.includes(c)).map(([c, d]) => `<option value="${c}">${c} — ${esc(d)}</option>`).join('')}</select></div>
    <div class="lin"><label for="svLocal">Local</label><select id="svLocal"></select></div>
    <div class="lin"><span></span><span class="btns"><button id="svReg" type="button">Registrar</button><button id="svConf" type="button" hidden title="Conferir e aprovar o LRO do órgão até aqui (MOP do APP-SP 2026/01, 4.1.2 g): grava CNF">Conferir LRO</button><button id="svCsv" type="button">Exportar CSV</button></span></div>
    <table class="quadro" id="svLro"></table>
    <p class="fonte">Lista de códigos de projeto, a validar; o modelo de LRO do órgão prevalece (ICA 63-33, 1.3.43; ICA 81-4). Cada órgão tem o seu LRO (ICA 63-33, 1.3.43): supervisor e chefe veem e exportam o do seu órgão; o instrutor, os 4. Avisos, propostas, respostas e mudanças da coordenação entram com o código de quem agiu; a coluna "origem" diz a função. O Chefe de Equipe registra em campo próprio e confere (CNF; ✓ nos registros conferidos). Vale para o cenário em curso: cenário novo, LRO novo (exporte antes).</p>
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
  let st: Estado | null = null, lro = new LRO(locais), caixa = new CaixaAvisos(), cargas: CargaConsole[] = [], selecionado: string | null = null;
  let ultFuncao = '', regiaoNome = '', regiaoSetores: string[] = [], posCoord: PosCoord[] = [], regiao: PosCoord | null = null, transicoes: Transicao[] = [];
  /** Regiões do MOP vindas do arquivo privado do órgão: só na memória desta página. */
  let privados: EntradaPrivada[] = [];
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

  const setoresDo = (o: string) => area().filter(c => c.split(' ')[0] === o);
  const consolesDo = (cfg: ConfiguracaoSetores, o: string) => cfg.consoles.filter(c => c[0].split(' ')[0] === o);
  /** Coordenação de cada órgão da área: regiões do arquivo privado (se conferem), do MOP ou genéricas. */
  const novaCoord = (cfg: ConfiguracaoSetores) => new ConfigCoordenacao(orgaos().map(o => coordenacaoDoOrgao(o, setoresDo(o), centro, privados)), o => consolesDo(cfg, o));
  const res = (texto: string, erro = false) => { $('svRes').textContent = texto; $('svRes').className = 'sv-res ' + (erro ? 'erro' : 'ok'); };
  function preencherLocais(ar: string[]) {
    const os = orgaos();
    $<HTMLSelectElement>('svLocal').innerHTML = os.map(o => `<option value="${esc(o)}">${esc(o)} (órgão)</option>`).join('') + ar.filter(x => !os.includes(x)).map(x => `<option>${esc(x)}</option>`).join('');
  }
  /** Estado coerente com o cenário, a área e o console do aluno; refaz a configuração quando um deles muda. */
  function garantir(): Estado | null {
    const sim = obterSim(), ar = area();
    if (!ar.length) return null;
    if (st && st.sim !== sim) { st = null; lro = new LRO(locais); caixa = new CaixaAvisos(); delete ult.svLro; res('Cenário novo: configuração de setores, coordenação, avisos e LRO recomeçam'); }
    const trav = sim.cfg.operador ? setoresDoConsole(sim.cfg.operador).filter(x => ar.includes(x)) : [];
    const chave = `${ESPACO_ATIVO.id}|${ar.join(',')}|${trav.join(',')}`;
    if (!st || st.chave !== chave) {
      if (st) sim.log.add(sim.tS, 'sistema', 'Supervisor: configuração de setores refeita (área ou console do aluno mudou)');
      // monitor (minutos na hora) e alertas do LRO seguem pelo nome do console: o mesmo console não gera VRM/SAT de novo
      const cfg = new ConfiguracaoSetores(ar, trav);
      st = { sim, chave, cfg, coord: novaCoord(cfg), mon: st?.mon ?? new MonitorCarga(), al: st?.al ?? new AlertasLRO(), prev: new Map(), donos: new Map(), tPrev: -Infinity };
      selecionado = null; delete ult.svAcao; delete ult.svCoAcaoK; preencherLocais(ar);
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
    const gestao = GESTAO.includes(f);
    $('svRegLin').hidden = f !== 'COORD'; $('svAssist').hidden = f !== 'ASSIST'; $('svLroBloco').hidden = !gestao; $('svCoord').hidden = !gestao; $('svConf').hidden = f !== 'CHEFE';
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
    const sup = caixa.superar(sim.tS, new Set(cargas.map(c => c.nome)), orgaos());
    for (const a of sup) lro.auto(sim.tS, 'SPR', a.console);
    if (sup.length) sim.log.add(sim.tS, 'sistema', `Avisos: ${sup.length} pendente(s) superado(s) — a configuração de setores mudou antes da resposta (SPR no LRO)`);
    posCoord = orgaos().flatMap(o => e.coord.grupos(o).map(g => ({ orgao: o, nome: (orgaos().length > 1 ? o + ' ' : '') + g.join(' + '), regioes: g, setores: e.coord.setoresDe(o, g) })));
    if (f === 'ASSIST') desenharAssistente(e); else desenhar(e, f);
  }

  /** Posição do coordenador: a escolhida; se ela sumiu (o supervisor agrupou ou desagrupou), a que mais divide setores com ela. */
  function escolherPosicao(): PosCoord | null {
    if (!posCoord.length) return null;
    let r = posCoord.find(x => x.nome === regiaoNome);
    if (!r) {
      const comuns = (x: PosCoord) => x.setores.filter(c => regiaoSetores.includes(c)).length;
      r = posCoord.reduce((a, b) => comuns(b) > comuns(a) ? b : a, posCoord[0]);
    }
    regiaoNome = r.nome; regiaoSetores = r.setores;
    return r;
  }

  function desenhar(e: Estado, f: string) {
    const coord = f === 'COORD', decide = DECIDE.includes(f);
    let vis = cargas;
    if (coord) {
      regiao = escolherPosicao();
      const nomes = posCoord.map(r => r.nome).join('|');
      if (ult.svRegiao !== nomes) { ult.svRegiao = nomes; $<HTMLSelectElement>('svRegiao').innerHTML = posCoord.map(r => `<option>${esc(r.nome)}</option>`).join(''); }
      if ($<HTMLSelectElement>('svRegiao').value !== regiaoNome) $<HTMLSelectElement>('svRegiao').value = regiaoNome;
      const meus = new Set(regiaoSetores);
      vis = cargas.filter(c => c.setores.some(x => meus.has(x)));
      // mapa: a posição em destaque (todos os setores do órgão: sem destaque, o órgão enquadrado)
      const chaveFoco = `${regiaoNome}|${regiaoSetores.join(',')}`;
      if (focar && ult.foco !== chaveFoco) {
        ult.foco = chaveFoco;
        if (regiaoSetores.length < setoresDo(orgaos()[0]).length) focar(regiaoSetores, regiaoSetores); else focar(null, orgaos());
      }
    }
    const tot = vis.reduce((t, c) => t + c.nAgora, 0), nPos = e.cfg.consoles.length;
    const prevDe = `previsão de T+${hh(Math.max(0, e.tPrev))} (só as aeronaves já no cenário)`;
    if (coord) {
      const o = orgaos()[0], d = e.coord.def(o), av = e.coord.avaliar(o, consolesDo(e.cfg, o));
      const r = d?.regra, previsto = r?.tipo === 'proporcao' && av.nPos < r.min ? `nenhum coordenador previsto abaixo de ${r.min} (aqui, 1 posição com todas as regiões)` : `${txtFaixa(av.faixa)} coordenador(es)`;
      $('svResumo').textContent = `${o}: ${av.nPos} posição(ões) de controle ativa(s) → ${previsto} (${d?.fonteRegra ?? '—'}); agora ${av.atual}${av.recomendacao ? ' · recomendação no painel do supervisor' : ''} · a sua: ${regiao?.nome ?? '—'}, ${vis.length} console(s), ${tot} aeronaves${d?.funcional ? ' · divisão funcional (chegadas e saídas): os consoles são os mesmos' : ''} · ${prevDe}`;
    } else $('svResumo').textContent = `${orgaos().join(', ')}: ${e.cfg.consoles.flat().length} setores em ${nPos} console(s) · ${tot} aeronaves em controle · ${prevDe}`;
    // recomendações: só as que pedem ação; o supervisor abre, o coordenador propõe, o chefe acompanha
    const botao = (c: CargaConsole) => !c.abrir ? '' : decide ? ` <button type="button" data-abrir="${esc(c.abrir)}">Abrir ${esc(c.abrir)}</button>` : coord ? ` <button type="button" data-propor="${esc(c.abrir)}">Propor abrir ${esc(c.abrir)}</button>` : '';
    const rec = vis.filter(c => c.recomendacao).map(c => `<p class="${c.nivel}">${SIMBOLO[c.nivel]} ${esc(c.recomendacao!)}${botao(c)}</p>`).join('')
      || `<p class="verde">Nenhuma recomendação: ${coord ? 'consoles da sua posição' : 'todos os consoles'} até o NRef, sem previsão acima dele.</p>`;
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
    if (coord) montarAcaoCoord(e);
    else if (decide) montarAcao(e);
    else por('svAcao', '<p class="fonte">Chefe de Equipe: acompanha a operação e o LRO. Abrir e fechar setor, responder avisos e agrupar a coordenação é do supervisor, que é a função operacional.</p>');
    desenharAvisos(decide, coord ? new Set(vis.map(c => c.nome)) : null, coord ? 'da sua posição' : decide ? 'para você' : 'do órgão');
    if (!GESTAO.includes(f)) return;
    desenharCoord(e, decide);
    const meus = lro.doOrgao(orgaos()), ultimos = meus.slice(-LRO_NA_TELA).reverse();
    const conf = new Map(orgaos().map(o => [o, lro.ultimaConferencia(o)])), idx = new Map(lro.registros.map((r, i) => [r, i]));
    const conferido = (r: typeof meus[number]) => r.codigo !== 'CNF' && r.orgao.split('/').some(o => (idx.get(r) ?? Infinity) < (conf.get(o) ?? -1));
    por('svLro', `<caption>LRO ${orgaos().length > 1 ? 'dos ' + orgaos().length + ' órgãos' : 'do ' + orgaos()[0]}: ${meus.length} registro(s)${meus.length > LRO_NA_TELA ? ` · últimos ${LRO_NA_TELA}` : ''}</caption>${ultimos.map(r =>
      `<tr title="${esc(CODIGOS_LRO[r.codigo])}"><td>${hh(r.tS)}</td><td><b>${r.codigo}</b>${conferido(r) ? ' <span title="conferido pelo Chefe de Equipe">✓</span>' : ''}</td><td>${esc(r.local.includes(' + ') ? rot(r.local) : r.local)}</td><td>${esc(r.operador)}</td><td title="origem: ${r.origem}">${ORIGEM_CURTA[r.origem]}</td></tr>`).join('')}`);
  }

  /** Coordenação: posições de coordenador por órgão, posições de controle de cada uma, regra e fonte; quem decide agrupa e desagrupa. */
  function desenharCoord(e: Estado, decide: boolean) {
    const linhas = orgaos().map(o => {
      const d = e.coord.def(o); if (!d) return '';
      const cs = consolesDo(e.cfg, o), av = e.coord.avaliar(o, cs);
      const pos = e.coord.grupos(o).map(g => `<b>${esc(g.join(' + '))}</b> (${e.coord.posicoes(d, g, cs)})`).join(' · ');
      return `<p>${esc(o)}: ${av.nPos} posição(ões) de controle ativa(s) → ${txtFaixa(av.faixa)} coordenador(es) <small>(${esc(d.fonteRegra)})</small> · agora ${av.atual}: ${pos}</p>
        <p class="fonte">Regiões: ${esc(d.fonteRegioes)}${d.avisoPrivado ? ` · ${esc(d.avisoPrivado)}` : ''}</p>` + (av.recomendacao ? `<p class="amarelo">${SIMBOLO.amarelo} ${esc(av.recomendacao)}</p>` : '');
    }).join('');
    por('svCoInfo', `<h3 class="sv-titulo">Coordenação <small>entre parênteses, as posições de controle de cada coordenador; ${decide ? 'você agrupa e desagrupa' : 'quem agrupa e desagrupa é o supervisor'}</small></h3>${linhas}`);
    if (!decide) { por('svCoAcao', ''); delete ult.svCoAcaoK; return; }
    const chave = orgaos().map(o => o + ':' + e.coord.grupos(o).map(g => g.join('+')).join('|')).join(';');
    if (ult.svCoAcaoK === chave) return;   // refeito só quando as posições mudam (não perde a escolha)
    ult.svCoAcaoK = chave;
    const multi = orgaos().length > 1, regs = orgaos().flatMap(o => (e.coord.def(o)?.regioes ?? []).map(r => ({ v: `${o}|${r.nome}`, t: (multi ? o + ' ' : '') + r.nome })));
    const antes = s.querySelector<HTMLSelectElement>('#svCoReg')?.value;
    if (!regs.some((r, i) => regs.findIndex(x => x.v.split('|')[0] === r.v.split('|')[0]) !== i)) { por('svCoAcao', '<p class="fonte">Uma região por órgão: não há o que agrupar.</p>'); return; }
    por('svCoAcao', `<div class="lin"><label for="svCoReg">Região</label><span class="btns"><select id="svCoReg">${regs.map(r => `<option value="${esc(r.v)}">${esc(r.t)}</option>`).join('')}</select><button type="button" id="svCoDes" title="A região passa a ter coordenador próprio (DGR no LRO)">Desagrupar</button></span></div>
      <div class="lin"><label for="svCoCom">Agrupar com</label><span class="btns"><select id="svCoCom"></select><button type="button" id="svCoAgr" title="Um coordenador só para as duas (AGR no LRO; MOP do APP-SP 2026/01, 4.4.4)">Agrupar</button></span></div>`);
    if (antes && regs.some(r => r.v === antes)) $<HTMLSelectElement>('svCoReg').value = antes;
    preencherCom(e);
  }
  /** "Agrupar com": regiões do mesmo órgão em outra posição de coordenador; botões só quando há o que fazer. */
  function preencherCom(e: Estado) {
    const [o, r] = $<HTMLSelectElement>('svCoReg').value.split('|'), g = e.coord.grupos(o).find(x => x.includes(r)) ?? [];
    const outros = (e.coord.def(o)?.regioes ?? []).map(x => x.nome).filter(x => !g.includes(x));
    $('svCoCom').innerHTML = outros.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
    $<HTMLButtonElement>('svCoAgr').disabled = !outros.length; $<HTMLButtonElement>('svCoDes').disabled = g.length < 2;
  }

  /** Avisos e propostas: o supervisor responde; o coordenador acompanha os da sua posição; o chefe, os do órgão. */
  function desenharAvisos(responde: boolean, so: Set<string> | null, de: string) {
    const lista = caixa.doOrgao(orgaos()).filter(a => !so || so.has(a.console) || (a.estado !== 'pendente' && a.abrir && so.has(a.abrir)));
    const pend = lista.filter(a => a.estado === 'pendente'), feitos = lista.filter(a => a.estado !== 'pendente').slice(-RESPONDIDOS_NA_TELA).reverse();
    por('svAvisos', `<h3 class="sv-titulo">Avisos e propostas ${de}${pend.length ? ` <span class="sv-pend">${pend.length} pendente(s)</span>` : ''}</h3>` +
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
    if (!c || !c.some(x => regiaoSetores.includes(x))) { por('svAcao', '<p class="fonte">Clique num console da sua posição para avisar o supervisor ou propor abrir setor.</p>'); return; }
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
  const origem = (): Origem => FUNCOES[funcao()]?.origem ?? 'supervisor';
  function abrir(setor: string) {
    const e = garantir(); if (!e) return;
    const op = operador(); if (!op) return;
    const r = e.cfg.abrir(setor); res(r.texto, !r.ok); if (!r.ok) return;
    lro.registrar(e.sim.tS, 'ABS', setor, op, origem());
    e.sim.log.add(e.sim.tS, 'sistema', `${quem()} ${op}: ${r.texto}`);
    selecionado = setor; tick();
  }
  function agrupar(setor: string, com: string) {
    const e = garantir(); if (!e) return;
    const op = operador(); if (!op) return;
    const r = e.cfg.agrupar(setor, com); res(r.texto, !r.ok); if (!r.ok) return;
    lro.registrar(e.sim.tS, 'AGS', setor, op, origem());
    e.sim.log.add(e.sim.tS, 'sistema', `${quem()} ${op}: ${r.texto}`);
    selecionado = com; tick();
  }
  /** Aviso (abrir = null) ou proposta de abrir setor, do assistente ou do coordenador, para o supervisor. */
  function enviar(f: FuncaoAviso, c: CargaConsole | undefined, abrirSetor: string | null) {
    const e = garantir(); if (!e) return;
    if (!c) { res('Escolha o console', true); return; }
    const op = operador(); if (!op) return;
    const r = caixa.enviar(e.sim.tS, f, op, c, abrirSetor); res(r.texto, !r.ok); if (!r.ok) return;
    lro.registrar(e.sim.tS, abrirSetor ? 'PAB' : 'AVN', c.nome, op, FUNCOES[f].origem);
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
      lro.registrar(e.sim.tS, 'ABS', a.abrir, op, origem());
      e.sim.log.add(e.sim.tS, 'sistema', `${quem()} ${op}: proposta do ${NOME_FUNCAO[a.funcao]} ${a.operador} aprovada — ${r.texto}`);
      res(`Proposta aprovada: ${r.texto}`); selecionado = a.abrir; tick(); return;
    }
    const r = caixa.responder(id, e.sim.tS, op, decisao); res(r.texto, !r.ok); if (!r.ok) return;
    lro.registrar(e.sim.tS, decisao === 'ciente' ? 'CIE' : 'PRC', a.console, op, origem());
    e.sim.log.add(e.sim.tS, 'sistema', `${quem()} ${op}: ${r.texto}`);
    tick();
  }
  /** Agrupar ou desagrupar posições de coordenador: decisão do supervisor, AGR/DGR no LRO com a opção adotada. */
  function coordenar(acao: 'agrupar' | 'desagrupar') {
    const e = garantir(); if (!e) return;
    const op = operador(); if (!op) return;
    const [o, reg] = $<HTMLSelectElement>('svCoReg').value.split('|');
    const r = acao === 'agrupar' ? e.coord.agrupar(o, reg, $<HTMLSelectElement>('svCoCom').value) : e.coord.desagrupar(o, reg);
    res(r.texto, !r.ok); if (!r.ok) return;
    lro.registrarCoordenacao(e.sim.tS, acao === 'agrupar' ? 'AGR' : 'DGR', o, e.coord.grupos(o).find(x => x.includes(reg)) ?? [reg], op, origem());
    e.sim.log.add(e.sim.tS, 'sistema', `${quem()} ${op}: ${r.texto}`);
    tick();
  }
  /** Arquivo privado do órgão (regiões do MOP): validado, guardado só na memória; a coordenação recomeça pela regra. */
  function aplicarPrivado(texto: string, deOnde: string, silencioso = false): boolean {
    const { entradas, erros } = lerArquivoCoordenacao(texto);
    if (!entradas.length) { if (!silencioso) res(`Arquivo de regiões recusado: ${erros.join('; ') || 'vazio'}`, true); return false; }
    privados = entradas;
    const e = st;
    if (e) { e.coord = novaCoord(e.cfg); delete ult.svCoAcaoK; delete ult.svCoInfo; }
    const usados = e ? orgaos().filter(o => e.coord.def(o)?.privado) : [];
    res(`Regiões do MOP carregadas (${deOnde}): ${entradas.map(x => x.orgao).join(', ')}${usados.length ? ` · em uso: ${usados.join(', ')}` : ''}${erros.length ? ` · recusado: ${erros.join('; ')}` : ''}. A coordenação recomeça pela regra; o arquivo fica só nesta página.`);
    e?.sim.log.add(e.sim.tS, 'sistema', `Coordenação: regiões do arquivo privado carregadas (${entradas.map(x => x.orgao).join(', ')})`);
    return true;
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
  $('svCoord').addEventListener('click', ev => {
    const id = (ev.target as HTMLElement).id;
    if (id === 'svCoAgr') coordenar('agrupar');
    if (id === 'svCoDes') coordenar('desagrupar');
  });
  $('svCoord').addEventListener('change', ev => { if ((ev.target as HTMLElement).id === 'svCoReg' && st) preencherCom(st); });
  $<HTMLInputElement>('svPriv').addEventListener('change', async () => {
    const inp = $<HTMLInputElement>('svPriv'), arq = inp.files?.[0]; inp.value = '';
    if (!arq) return;
    if (arq.size > LIMITES_PRIVADO.bytes) { res(`Arquivo de regiões recusado: maior que ${LIMITES_PRIVADO.bytes / 1000} kB`, true); return; }
    if (aplicarPrivado(await arq.text(), 'arquivo deste computador')) tick();
  });
  $('svReg').addEventListener('click', () => {
    const e = garantir(); if (!e) return;
    const r = lro.registrar(e.sim.tS, $<HTMLSelectElement>('svCod').value, $<HTMLSelectElement>('svLocal').value, $<HTMLInputElement>('svOp').value, origem());
    res(r.texto, !r.ok); if (r.ok) tick();
  });
  $('svConf').addEventListener('click', () => {
    const e = garantir(); if (!e) return;
    const op = operador(); if (!op) return;
    const r = lro.conferir(e.sim.tS, orgaos()[0], op); res(r.texto, !r.ok); if (!r.ok) return;
    e.sim.log.add(e.sim.tS, 'sistema', `${quem()} ${op}: ${r.texto} (CNF)`);
    tick();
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
  // servidor do órgão (atrás do login): privado/coordenacao.json. Sem ele (artefato, pré-visualização): regiões do MOP
  // públicas ou genéricas, sem aviso.
  fetch('privado/coordenacao.json', { cache: 'no-store' }).then(r => r.ok ? r.text() : null).then(t => { if (t && aplicarPrivado(t, 'servidor do órgão', true)) tick(); }).catch(() => {});
  // gancho para os testes no navegador
  Object.assign(s, { supervisor: { estado: () => st, lro: () => lro, caixa: () => caixa, visiveis: () => lro.doOrgao(orgaos()), cargas: () => cargas, posicoes: () => posCoord, regiao: () => regiao, transicoes: () => transicoes, tick, carregarPrivado: (t: string) => aplicarPrivado(t, 'teste') } });
  return { tick };
}
