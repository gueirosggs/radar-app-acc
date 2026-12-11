/**
 * Entrada do app (F1: núcleo + 2D). Laço: tempo real × velocidade → passos de 1 s do motor;
 * a tela desenha a cada quadro (requestAnimationFrame) a partir dos plotes da última varredura.
 * Métricas expostas em window.__metricas para a medição de fps (tests/bench_fps.mjs).
 * Parâmetros de URL opcionais (uso local/medição): ?n=150&seed=7
 * Os dados de desempenho (OpenAP, GPL-3.0) vêm de ./openap/wrap.json, arquivo separado do pacote:
 * a simulação só começa depois de carregá-los.
 *
 * `#pseudopiloto` (ex.: aberta pelo botão do painel): a página vira a estação do pseudopiloto, sem
 * simulação própria — recebe o estado da tela do controlador e manda comandos (core/pseudopiloto.ts).
 *
 * `#setor?c=<console>` (aberta pela seção "Telas de setor"): tela de um setor (ACC ou APP) em outra
 * janela. Não tem simulação própria: é réplica da tela do instrutor (core/espelho.ts) e mostra só os
 * controles do controlador; tempo, tráfego, espaço e roteiro ficam com o instrutor.
 */
import { Simulacao, type ConfigCenario } from './core/cenario';
import { Tela2D } from './view2d/tela';
import { TEMAS } from './view2d/temas';
import { montarPainel, type Controle } from './ui/painel';
import { carregarOpenAP } from './core/desempenho';
import { MestrePiloto, montarEstacao, montarSecaoPiloto, transporteEstacao } from './ui/estacao_piloto';
import { obterSala } from './ui/sala';
import { montarSecaoDemanda } from './ui/demanda_ui';
import { montarSecaoGrade } from './ui/grade_ui';
import { montarSecaoOcorrencias } from './ui/ocorrencias_ui';
import { hhmm, utcParaLocal } from './core/grade';
import { montarSecaoFicha } from './ui/ficha_painel';
import { montarSecaoRoteiro } from './ui/roteiro_ui';
import { montarDestaquePainel } from './ui/painel_janela';
import { montarMenuContexto } from './ui/menu_contexto';
import { MestreEspelho, ReplicaEspelho, canalNavegador, type CanalEspelho } from './core/espelho';
import { canalRede, urlRedeMesmaOrigem } from './core/espelho_rede';
import { montarSecaoTelas } from './ui/telas_setor';
import { montarSecaoSupervisor } from './ui/supervisor_ui';
import { ESPACO_ATIVO, setoresDoConsole } from './core/cenario';
import { AlarmeSonoro, type ParAlerta } from './core/alarme_sonoro';
import { tocar } from './ui/som';

/** Relógio do exercício com grade SIROS: hora UTC e local correspondentes a T+ (core/grade.ts). */
function relogio(s: { tS: number; cfg: { roteiro: { inicioUtcMin?: number } | null } }) {
  const i = s.cfg.roteiro?.inicioUtcMin;
  if (i == null) return '';
  const m = i + Math.floor(s.tS / 60);
  return `${hhmm(m)}Z (${hhmm(utcParaLocal(m))}L) · `;
}

function iniciarPseudopiloto() {
  document.title = 'Pseudopiloto — Radar APP e ACC';
  document.body.innerHTML = '<main class="pp-pagina"><h1>Estação do pseudopiloto <small>modo A</small></h1><div id="ppRaiz"></div></main>';
  // BroadcastChannel (mesmo navegador) e, no claude.ai, a sala do artefato (ui/sala.ts)
  montarEstacao(document.querySelector('#ppRaiz')!, transporteEstacao());
}


async function iniciarControlador() {
  try { await carregarOpenAP(); }
  catch (e) {
    document.querySelector('#painel')!.textContent = `Falha ao carregar os dados de desempenho (openap/wrap.json): ${(e as Error).message}`;
    throw e;
  }

  const q = new URLSearchParams(location.search);
  // a simulação passa por um espelho: as telas de setor (outras janelas) recebem o diário dela
  const canal = canalNavegador(), espelho = canal ? new MestreEspelho(canal) : null;
  const criar = (c: Partial<ConfigCenario>) => espelho ? espelho.iniciar(c) : new Simulacao(c);
  let sim = criar({ n: Number(q.get('n')) || 60, seed: Number(q.get('seed')) || 7, espaco: q.get('espaco') ?? 'aip-vigente' });  // padrão da interface: setores da AIP vigente
  const tela = new Tela2D(document.querySelector<HTMLCanvasElement>('#radar')!, sim,
    { tema: TEMAS.iluminada, console: null, estendida: false, projecaoMin: 1, aneisNm: 10, centroAneis: 'SBSP', norteMagnetico: q.get('norte') !== 'V' });

  /** Recria o cenário mantendo as escolhas do instrutor (varredura, fase, console, curva, demanda, cenário pronto). */
  function novo(m: Partial<ConfigCenario>) {
    const c = sim.cfg;
    sim = criar({ n: c.n, seed: c.seed, periodoVarreduraS: c.periodoVarreduraS, fase: c.fase, operador: c.operador, curva: c.curva, demanda: c.demanda, roteiro: c.roteiro, espaco: c.espaco, pms: c.pms, ...m });
    tela.sim = sim; tela.invalidarFundo(); tela.selecionar(null); painel.atualizar(true); telas.atualizar();
  }
  const ctl: Controle = {
    velocidade: 1, pausado: false,
    reiniciar: (n, seed) => novo({ n, seed }),
    // espaço aéreo novo: o console antigo pode não existir nele (o painel refaz a lista e reaplica)
    trocarEspaco: id => novo({ espaco: id, operador: null }),
  };
  const painel = montarPainel(document.querySelector('#painel')!, () => sim, tela, ctl);
  // logo abaixo do Quadro do órgão (supervisor, chefe, instrutor, coordenador, assistente); o mapa acompanha a região
  // do coordenador e o console do assistente
  montarSecaoSupervisor(document.querySelector('#painel')!, () => sim, (destaque, enquadrar) => {
    tela.op.setoresFoco = destaque; if (enquadrar?.length) tela.enquadrar(enquadrar); tela.invalidarFundo();
  });
  // abre na visão geral: os 4 grandes centros (APP-SP, APP-RJ, ACC-BS, ACC-CW) inteiros na tela
  requestAnimationFrame(() => tela.enquadrar());
  const mestre = new MestrePiloto(() => sim);
  void obterSala().then(s => { if (s) mestre.ligarSala(s); });
  montarSecaoPiloto(document.querySelector('#painel')!, mestre);
  montarSecaoDemanda(document.querySelector('#painel')!, d => novo({ demanda: d, roteiro: null }));
  montarSecaoGrade(document.querySelector('#painel')!, r => {
    // grade real (SIROS): setores da AIP vigente, mesmo que um cenário pronto tenha deixado o espaço padrão (didático)
    const es = document.querySelector<HTMLSelectElement>('#espaco');
    if (r && es && es.value !== 'aip-vigente') { es.value = 'aip-vigente'; es.dispatchEvent(new Event('change')); }
    novo({ roteiro: r, demanda: null });
  });
  montarSecaoOcorrencias(document.querySelector('#painel')!, () => sim);
  // gancho para testes automatizados no navegador (Playwright): tela e simulação em uso
  Object.assign(window, { __radar: { tela, obterSim: () => sim } });
  montarMenuContexto(tela, () => sim, () => { painel.atualizar(true); painel.redesenharSel(); });
  montarSecaoRoteiro(document.querySelector('#painel')!, r => {
    // cenários prontos foram desenhados no espaço padrão: volta a ele antes (mesmo caminho da escolha manual)
    const es = document.querySelector<HTMLSelectElement>('#espaco');
    if (r && es && es.value !== 'padrao') { es.value = 'padrao'; es.dispatchEvent(new Event('change')); }
    novo({ roteiro: r, ...(r ? { operador: r.console } : {}) });
    // console sugerido do roteiro: mesmo caminho da escolha manual (tela + motor)
    const cs = document.querySelector<HTMLSelectElement>('#console');
    if (r && cs) { cs.value = r.console ?? ''; cs.dispatchEvent(new Event('change')); }
  }, () => sim);
  montarSecaoFicha(document.querySelector('#painel')!, () => sim);
  const telas = montarSecaoTelas(document.querySelector('#painel')!, espelho);
  // painel técnico em janela separada (radar em tela cheia aqui)
  const bDest = document.querySelector<HTMLButtonElement>('#destacar')!; bDest.hidden = false;
  montarDestaquePainel(bDest, document.querySelector<HTMLElement>('#painel')!, document.querySelector<HTMLElement>('.app')!);
  // alarme sonoro dos alertas de conflito (amarelo brando, vermelho insistente): só os pares com aeronave do console
  const alarme = new AlarmeSonoro();
  const boxAl = document.createElement('section'); boxAl.className = 'grp';
  boxAl.innerHTML = `<h2>Alarme sonoro</h2><div class="lin"><label class="chk" title="Amarelo: conflito previsto ou esteira (aviso curto). Vermelho: perda de separação (repete a cada 3 s até reconhecer). Clique na página uma vez para o navegador liberar o som."><input type="checkbox" id="somLig" checked> ligado</label>
    <button id="somRec" type="button" title="Silencia os alertas vermelhos ativos; o alerta visual continua">Reconhecer</button> <span id="somEst" aria-live="polite"></span></div>`;
  document.querySelector('#painel')!.prepend(boxAl);
  boxAl.querySelector('#somRec')!.addEventListener('click', () => alarme.reconhecer());
  const avaliarSom = () => {
    const meus = new Set(setoresDoConsole(sim.cfg.operador));
    const dono = new Map(sim.trafegos.map(x => [x.a.id, x.dono]));
    const doConsole = (...ids: string[]) => !meus.size || ids.some(i => meus.has(dono.get(i) ?? ''));
    const pares: ParAlerta[] = [
      ...sim.alertasSTCA.filter(x => doConsole(x.a, x.b)).map(x => ({ chave: [x.a, x.b].sort().join('-'), nivel: x.nivel })),
      ...sim.alertasEsteira.filter(x => doConsole(x.lider, x.seguidor)).map(x => ({ chave: `est:${x.lider}-${x.seguidor}`, nivel: 'esteira' as const })),
    ];
    const n = alarme.avaliar(pares, sim.tS);
    if (n && (boxAl.querySelector('#somLig') as HTMLInputElement).checked) tocar(n);
    boxAl.querySelector('#somEst')!.textContent = alarme.vermelhosAtivos ? `${alarme.vermelhosAtivos} vermelho(s) ativo(s)` : '';
  };
  const nSel = document.querySelector<HTMLSelectElement>('#nAnv'); if (nSel && q.get('n')) nSel.value = q.get('n')!;

  // métricas: fps (1 s móvel), tempo de motor e de desenho por quadro
  const M = { quadros: [] as number[], motorMs: [] as number[], desenhoMs: [] as number[], passoMs: [] as number[], fps: 0 };
  (window as unknown as { __metricas: typeof M }).__metricas = M;
  const pct = (v: number[], p: number) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b); return s[Math.floor(p * (s.length - 1))]; };

  let ant = performance.now(), acum = 0, ultPainel = 0, ultPiloto = 0;
  function quadro(t: number) {
    const dt = Math.min(0.25, (t - ant) / 1000); ant = t;
    M.quadros.push(t); while (M.quadros.length && t - M.quadros[0] > 1000) M.quadros.shift();
    M.fps = M.quadros.length;
    const t0 = performance.now();
    if (!ctl.pausado) { acum += dt * ctl.velocidade; let k = 0; while (acum >= 1 && k++ < 16) { const p0 = performance.now(); sim.passo1s(); M.passoMs.push(performance.now() - p0); if (M.passoMs.length > 600) M.passoMs.shift(); acum -= 1; } avaliarSom(); }
    const t1 = performance.now();
    tela.desenhar();
    const t2 = performance.now();
    M.motorMs.push(t1 - t0); M.desenhoMs.push(t2 - t1);
    if (M.motorMs.length > 600) { M.motorMs.shift(); M.desenhoMs.shift(); }
    if (t - ultPiloto > 1000) { ultPiloto = t; mestre.publicarEstado(); espelho?.verificar(); }
    if (t - ultPainel > 500) {
      ultPainel = t; painel.atualizar();
      const h = Math.floor(sim.tS / 3600), m = Math.floor(sim.tS / 60) % 60, s = sim.tS % 60;
      painel.mostrarMetricas(`${relogio(sim)}T+${[h, m, s].map(v => String(v).padStart(2, '0')).join(':')} · ${sim.trafegos.length} anv · ${M.fps} fps · desenho p95 ${pct(M.desenhoMs, 0.95).toFixed(1).replace('.', ',')} ms · passo do motor p95 ${pct(M.passoMs, 0.95).toFixed(1).replace('.', ',')} ms (indicativo)`);
    }
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
}

/** Tela de setor (réplica): espera o diário da tela do instrutor e monta só o que é do controlador. */
async function iniciarSetor() {
  const q = new URLSearchParams(location.search);
  const painelEl = document.querySelector<HTMLElement>('#painel')!;
  try { await carregarOpenAP(); }
  catch (e) { painelEl.textContent = `Falha ao carregar os dados de desempenho (openap/wrap.json): ${(e as Error).message}`; throw e; }
  const hq = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const c = hq.get('c'), sala = hq.get('sala');
  document.title = `${c ?? 'Setor'} — Radar APP e ACC`;
  let canal: CanalEspelho | null, aoConectar: ((f: () => void) => void) | null = null;
  if (sala) {
    // rede: chave digitada aqui (não vai na URL); guardada só nesta aba
    let chave = sessionStorage.getItem(`radar-chave-${sala}`);
    if (chave === null) {
      painelEl.innerHTML = `<form id="fChave" class="grp"><h2>${c ?? 'Setor'} — sala ${sala}</h2><div class="lin"><label for="chave">Chave</label><input id="chave" type="password" autocomplete="off" required></div><button>Entrar</button><p class="fonte">Peça a chave ao instrutor.</p></form>`;
      chave = await new Promise<string>(ok => painelEl.querySelector('#fChave')!.addEventListener('submit', e => { e.preventDefault(); ok(painelEl.querySelector<HTMLInputElement>('#chave')!.value); }));
    }
    const cr = canalRede(urlRedeMesmaOrigem(), sala, chave);
    cr.aoEstado = (e, motivo) => {
      if (e === 'recusado') { sessionStorage.removeItem(`radar-chave-${sala}`); painelEl.textContent = `Entrada recusada pelo servidor: ${motivo ?? ''}. Recarregue a página para tentar de novo.`; }
      else if (e === 'conectado') sessionStorage.setItem(`radar-chave-${sala}`, chave!);
      const av = document.querySelector('#replicaAviso'); if (av) av.textContent = e === 'conectado' ? `Tela de setor em rede (sala ${sala}): tempo, tráfego, espaço e cenário são do instrutor.` : 'Sem conexão com o servidor; tentando de novo…';
    };
    canal = cr; aoConectar = f => { cr.aoConectar = f; };
  } else canal = canalNavegador();
  if (!canal) { painelEl.textContent = 'Este navegador não oferece BroadcastChannel: a tela de setor não funciona aqui.'; return; }
  painelEl.textContent = sala ? 'Conectando ao servidor e aguardando a tela do instrutor…' : 'Aguardando a tela do instrutor (abra-a neste mesmo navegador)…';
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const rep = new ReplicaEspelho(canal, id, c);
  aoConectar?.(() => rep.ressincronizar());   // reconexão: entradas podem ter sido perdidas; pede o diário inteiro
  setInterval(() => rep.vivo(), 3000);         // sinal de vida; antes do 1º diário também serve de "ola" (instrutor entrou depois)
  const sim0 = await new Promise<Simulacao>(ok => { rep.aoIniciar = ok; });
  let sim = sim0;
  painelEl.textContent = '';
  const tela = new Tela2D(document.querySelector<HTMLCanvasElement>('#radar')!, sim,
    { tema: TEMAS.iluminada, console: c, estendida: false, projecaoMin: 1, aneisNm: 10, centroAneis: 'SBSP', norteMagnetico: q.get('norte') !== 'V' });
  const ctl: Controle = { velocidade: 1, pausado: false, reiniciar: () => {}, trocarEspaco: () => {} };
  const painel = montarPainel(painelEl, () => sim, tela, ctl);
  painelEl.classList.add('replica');
  const aviso = document.createElement('p'); aviso.className = 'fonte'; aviso.id = 'replicaAviso';
  aviso.textContent = 'Tela de setor: tempo, tráfego, espaço aéreo e cenário são controlados pela tela do instrutor.';
  painelEl.prepend(aviso);
  // espaço do instrutor: a lista de posições segue o espaço ativo (troca só local, sem recriar nada)
  const sincEspaco = () => { const es = document.querySelector<HTMLSelectElement>('#espaco'); if (es && es.value !== ESPACO_ATIVO.id) { es.value = ESPACO_ATIVO.id; es.dispatchEvent(new Event('change')); } };
  sincEspaco();
  rep.aoIniciar = p => { sim = p; tela.sim = p; tela.invalidarFundo(); tela.selecionar(null); sincEspaco(); painel.atualizar(true); };
  montarMenuContexto(tela, () => sim, () => { painel.atualizar(true); painel.redesenharSel(); });
  Object.assign(window, { __radar: { tela, obterSim: () => sim, replica: rep } });
  addEventListener('pagehide', () => rep.sair());
  let ultPainel = 0;
  function quadro(t: number) {
    tela.desenhar();
    if (t - ultPainel > 500) {
      ultPainel = t; painel.atualizar();
      const h = Math.floor(sim.tS / 3600), m = Math.floor(sim.tS / 60) % 60, s = sim.tS % 60;
      painel.mostrarMetricas(`${relogio(sim)}T+${[h, m, s].map(v => String(v).padStart(2, '0')).join(':')} · ${sim.trafegos.length} anv · tela de setor ${sim.cfg.operador ?? '(sem posição)'}`);
    }
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
}

if (location.hash.startsWith('#pseudopiloto')) iniciarPseudopiloto();
else if (location.hash.startsWith('#setor')) await iniciarSetor();
else await iniciarControlador();
