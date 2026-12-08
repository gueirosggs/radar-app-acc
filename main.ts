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
 */
import { Simulacao, type ConfigCenario } from './core/cenario';
import { Tela2D } from './view2d/tela';
import { TEMAS } from './view2d/temas';
import { montarPainel, type Controle } from './ui/painel';
import { carregarOpenAP } from './core/desempenho';
import { MestrePiloto, montarEstacao, montarSecaoPiloto, transporteCanal } from './ui/estacao_piloto';
import { montarSecaoDemanda } from './ui/demanda_ui';
import { montarSecaoFicha } from './ui/ficha_painel';
import { montarSecaoRoteiro } from './ui/roteiro_ui';
import { montarMenuContexto } from './ui/menu_contexto';

function iniciarPseudopiloto() {
  document.title = 'Pseudopiloto — Radar APP e ACC';
  const tr = transporteCanal();
  document.body.innerHTML = '<main class="pp-pagina"><h1>Estação do pseudopiloto <small>modo A</small></h1><div id="ppRaiz"></div></main>';
  if (tr) montarEstacao(document.querySelector('#ppRaiz')!, tr);
  else document.querySelector('#ppRaiz')!.textContent = 'Este navegador não oferece BroadcastChannel: use a estação dentro da tela do controlador ("Estação nesta página").';
}


async function iniciarControlador() {
  try { await carregarOpenAP(); }
  catch (e) {
    document.querySelector('#painel')!.textContent = `Falha ao carregar os dados de desempenho (openap/wrap.json): ${(e as Error).message}`;
    throw e;
  }

  const q = new URLSearchParams(location.search);
  let sim = new Simulacao({ n: Number(q.get('n')) || 60, seed: Number(q.get('seed')) || 7, espaco: q.get('espaco') ?? 'padrao' });
  const tela = new Tela2D(document.querySelector<HTMLCanvasElement>('#radar')!, sim,
    { tema: TEMAS.iluminada, console: null, estendida: false, projecaoMin: 1, aneisNm: 10, centroAneis: 'SBSP' });

  /** Recria o cenário mantendo as escolhas do instrutor (varredura, fase, console, curva, demanda, cenário pronto). */
  function novo(m: Partial<ConfigCenario>) {
    const c = sim.cfg;
    sim = new Simulacao({ n: c.n, seed: c.seed, periodoVarreduraS: c.periodoVarreduraS, fase: c.fase, operador: c.operador, curva: c.curva, demanda: c.demanda, roteiro: c.roteiro, espaco: c.espaco, ...m });
    tela.sim = sim; tela.invalidarFundo(); tela.selecionar(null); painel.atualizar(true);
  }
  const ctl: Controle = {
    velocidade: 1, pausado: false,
    reiniciar: (n, seed) => novo({ n, seed }),
    // espaço aéreo novo: o console antigo pode não existir nele (o painel refaz a lista e reaplica)
    trocarEspaco: id => novo({ espaco: id, operador: null }),
  };
  const painel = montarPainel(document.querySelector('#painel')!, () => sim, tela, ctl);
  const mestre = new MestrePiloto(() => sim);
  montarSecaoPiloto(document.querySelector('#painel')!, mestre);
  montarSecaoDemanda(document.querySelector('#painel')!, d => novo({ demanda: d, roteiro: null }));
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
    if (!ctl.pausado) { acum += dt * ctl.velocidade; let k = 0; while (acum >= 1 && k++ < 16) { const p0 = performance.now(); sim.passo1s(); M.passoMs.push(performance.now() - p0); if (M.passoMs.length > 600) M.passoMs.shift(); acum -= 1; } }
    const t1 = performance.now();
    tela.desenhar();
    const t2 = performance.now();
    M.motorMs.push(t1 - t0); M.desenhoMs.push(t2 - t1);
    if (M.motorMs.length > 600) { M.motorMs.shift(); M.desenhoMs.shift(); }
    if (t - ultPiloto > 1000) { ultPiloto = t; mestre.publicarEstado(); }
    if (t - ultPainel > 500) {
      ultPainel = t; painel.atualizar();
      const h = Math.floor(sim.tS / 3600), m = Math.floor(sim.tS / 60) % 60, s = sim.tS % 60;
      painel.mostrarMetricas(`T+${[h, m, s].map(v => String(v).padStart(2, '0')).join(':')} · ${sim.trafegos.length} anv · ${M.fps} fps · desenho p95 ${pct(M.desenhoMs, 0.95).toFixed(1).replace('.', ',')} ms · passo do motor p95 ${pct(M.passoMs, 0.95).toFixed(1).replace('.', ',')} ms (indicativo)`);
    }
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
}

if (location.hash.startsWith('#pseudopiloto')) iniciarPseudopiloto();
else await iniciarControlador();
