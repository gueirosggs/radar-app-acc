/**
 * Estação do pseudopiloto (modo A) e o "mestre" que a atende na tela do controlador.
 * Núcleo e protocolo: core/pseudopiloto.ts. Gramática dos comandos: core/comandos.ts.
 *
 * Uso na sala: o controlador fala (sala ou rádio); o pseudopiloto ouve, coteja em voz e digita o comando.
 * Cada comando entra na linha do tempo com o autor `PP-<posição>` e a hora.
 *
 * Pedidos do piloto (roteiros com `pedido`, ex.: FO-06-3): aparecem no cartão da aeronave como "FALAR", com a
 * frase (`core/fala.ts`). O pseudopiloto fala na frequência (ou usa "Ouvir", síntese de voz do navegador em
 * pt-BR) e confirma em "Falado"; só então o pedido entra na linha do tempo do controlador. Com "Voz automática",
 * a estação fala sozinha cada pedido novo e confirma ao terminar a fala.
 *
 * Escopo (estação em outra aba ou janela): as aeronaves no mapa, as minhas em destaque com etiqueta clicável
 * (view2d/escopo_piloto.ts). Dois modos, pelo console da tela do controlador:
 *  - modo manual (há console humano): o pseudopiloto pilota as aeronaves da frequência desse console;
 *  - modo simulado (sem console): todas voam no automático; a estação só mostra o movimento.
 */
import { comFrequencia, setoresDoConsole, type Simulacao } from '../core/cenario';
import { obterSala, dividir, Juntador, EscolhaMestre, lerDoMestre, lerParaOMestre, ehParaMim, novoId, TOPICO_MESTRE, TOPICO_ESTACAO, BATIMENTO_MS, JANELA_MS, type Sala } from './sala';
import { urlAba, posicaoDaUrl } from './abas';
import { CANAL, Distribuidor, EXCEDENTE, montarEstado, receberComando, receberFalado, type Estado, type ParaEstacao, type ParaMestre } from '../core/pseudopiloto';
import { EscopoPiloto, type Marca } from '../view2d/escopo_piloto';

/** Síntese de voz do navegador (Web Speech API), voz pt-BR se houver. Null se o navegador não oferece. */
function falar(texto: string, aoFim?: () => void): boolean {
  const ss = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
  if (!ss || typeof SpeechSynthesisUtterance === 'undefined') return false;
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = 'pt-BR'; u.rate = 1.05;
  const v = ss.getVoices().find(x => x.lang?.toLowerCase().startsWith('pt-br')) ?? ss.getVoices().find(x => x.lang?.toLowerCase().startsWith('pt'));
  if (v) u.voice = v;
  if (aoFim) { u.onend = aoFim; u.onerror = aoFim; }
  ss.speak(u);
  return true;
}
/** Console curto: até 2 setores, com a frequência; agrupamento maior, "APP-SP (13 setores agrupados)" (a lista inteira não cabe na linha). */
function nomeConsole(op: string): string {
  const ss = setoresDoConsole(op); if (ss.length <= 2) return comFrequencia(op);
  return `${[...new Set(ss.map(x => x.split(' ')[0]))].join(' + ')} (${ss.length} setores agrupados)`;
}
const vozDisponivel = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fl = (ft: number) => String(Math.round(ft / 100)).padStart(3, '0');
const tres = (n: number) => String(((n % 360) + 360) % 360).padStart(3, '0');
const hhmmss = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map(v => String(v).padStart(2, '0')).join(':');

export interface Transporte {
  enviar(m: ParaMestre): void;
  ouvir(cb: (m: ParaEstacao) => void): void;
  /** Situação da ligação, para o aviso de "aguardando" (diagnóstico na própria tela). */
  situacao?(): string;
}

/** Transporte entre abas do mesmo navegador. Null se o navegador (ou o sandbox) não oferece BroadcastChannel. */
export function transporteCanal(): Transporte | null {
  try {
    const c = new BroadcastChannel(CANAL);
    return { enviar: m => c.postMessage(m), ouvir: cb => c.addEventListener('message', e => cb(e.data as ParaEstacao)) };
  } catch { return null; }
}

/**
 * Transporte da estação em outra aba: BroadcastChannel (mesmo navegador, servidor próprio) e, no claude.ai,
 * a sala do artefato (ui/sala.ts), que chega quando `obterSala` responde. Ouve as duas; envia pela sala
 * quando ela está conectada, senão pelo BroadcastChannel (nunca pelas duas: o comando não pode duplicar).
 */
export function transporteEstacao(salaP: Promise<Sala | null> = obterSala()): Transporte {
  const bc = transporteCanal(), ouvintes: ((m: ParaEstacao) => void)[] = [], escolha = new EscolhaMestre();
  let sala: Sala | null | undefined, junta = new Juntador(), erro: string | null = null, ouviu = false;
  const entregar = (m: ParaEstacao) => { ouviu = true; for (const f of ouvintes) f(m); };
  bc?.ouvir(entregar);
  /** Envia pela sala, endereçado à tela do controlador escolhida. false = sala indisponível agora. */
  const emitir = (m: ParaMestre): boolean => {
    const s = sala; if (!s || !s.connected()) return false;
    void s.emit(TOPICO_ESTACAO, { para: escolha.atual(performance.now()), m }).then(() => { erro = null; }, e => { erro = `envio recusado (${String((e as { code?: unknown } | null)?.code ?? 'erro')})`; });
    return true;
  };
  void salaP.then(s => {
    sala = s; if (!s) return;
    s.on(TOPICO_MESTRE, msg => {
      if (msg.sameTab) return;
      const d = lerDoMestre(msg.data); if (!d) return;
      const antes = escolha.id;
      if (!escolha.aceitar(d.de, performance.now(), msg.isMe === true)) return;
      if (escolha.id !== antes) junta = new Juntador();   // outra tela: a numeração das partes recomeça
      if (d.p.tipo === 'estado-parte') { const e = junta.receber(d.p); if (e) entregar({ tipo: 'estado', estado: e }); }
      else entregar(d.p);
    }, e => { erro = `sala recusada (${e.code})`; });
    const ola = () => { emitir({ tipo: 'ola' }); };
    s.onConnection(c => { if (c) ola(); });
    setInterval(ola, BATIMENTO_MS);
  });
  return {
    enviar: m => { if (!emitir(m)) bc?.enviar(m); },
    ouvir: cb => { ouvintes.push(cb); },
    situacao: () => sala === undefined ? 'procurando a sala do artefato…'
      : sala === null ? (bc ? 'sem sala do artefato: a tela do controlador precisa estar aberta neste mesmo navegador' : 'sem sala do artefato e sem BroadcastChannel: use "Estação nesta página" na tela do controlador')
      : erro ? erro
      : !sala.connected() ? 'sala do artefato sem conexão'
      : ouviu ? 'sala conectada' : 'sala conectada, sem resposta: abra a tela do controlador (radar) em outra aba ou janela',
  };
}

// ---------------- mestre (tela do controlador) ----------------
export class MestrePiloto {
  readonly dist = new Distribuidor(2);
  estado: Estado;
  private locais: ((m: ParaEstacao) => void)[] = [];
  private canal: BroadcastChannel | null = null;
  private sala: Sala | null = null;
  private seq = 0;
  /** Identidade desta tela na sala (uma por aba): as estações endereçam os comandos a ela. */
  readonly id = novoId();
  private ultimaEstacaoMs = -Infinity;

  constructor(private obterSim: () => Simulacao) {
    this.estado = montarEstado(obterSim(), this.dist);
    try { this.canal = new BroadcastChannel(CANAL); this.canal.onmessage = e => this.tratar(e.data as ParaMestre); } catch { this.canal = null; }
  }
  get entreAbas() { return this.canal !== null || this.sala !== null; }

  /** Liga a sala do artefato (claude.ai): estações em outra aba, janela ou máquina. Ver ui/sala.ts. */
  ligarSala(sala: Sala) {
    this.sala = sala;
    sala.on(TOPICO_ESTACAO, msg => {
      if (msg.sameTab) return;
      const e = lerParaOMestre(msg.data); if (!e || !ehParaMim(e, this.id)) return;
      this.ultimaEstacaoMs = performance.now();
      this.tratar(e.m);
    });
  }
  /** Situação da sala, para o painel do controlador. */
  situacaoSala(): string {
    if (!this.sala) return this.canal ? 'Ligação: abas do mesmo navegador (sem sala do artefato).' : 'Ligação: só nesta página.';
    if (!this.sala.connected()) return 'Sala do artefato: sem conexão.';
    const s = (performance.now() - this.ultimaEstacaoMs) / 1000;
    return `Sala do artefato: conectada · ${s < JANELA_MS / 1000 ? `estação ouvida há ${Math.round(s)} s` : 'nenhuma estação em outra aba'}.`;
  }

  private publicar(m: ParaEstacao) {
    this.canal?.postMessage(m);
    // sala: só enquanto houver estação ouvindo (sem estação, nada é enviado)
    if (this.sala?.connected() && performance.now() - this.ultimaEstacaoMs < JANELA_MS) {
      const seq = ++this.seq;
      for (const p of dividir(m, seq)) void this.sala.emit(TOPICO_MESTRE, { de: this.id, p }).catch(() => {});
    }
    for (const f of this.locais) f(m);
  }
  /** Chamar ~1 vez por segundo: recalcula a distribuição e manda o estado às estações. */
  publicarEstado() { this.estado = montarEstado(this.obterSim(), this.dist); this.publicar({ tipo: 'estado', estado: this.estado }); }
  private tratar(m: ParaMestre) {
    // o canal é de todas as abas: outra tela de controlador publica 'estado'/'resposta' (ParaEstacao); ignorar
    if (!m || (m.tipo !== 'ola' && m.tipo !== 'comando' && m.tipo !== 'falado')) return;
    if (m.tipo === 'ola') { this.publicarEstado(); return; }
    this.estado = montarEstado(this.obterSim(), this.dist);
    this.publicar(m.tipo === 'falado' ? receberFalado(this.obterSim(), this.estado, m) : receberComando(this.obterSim(), this.estado, m));
    this.publicarEstado();
  }
  /** Transporte para uma estação na mesma página. */
  local(): Transporte { return { enviar: m => this.tratar(m), ouvir: cb => { this.locais.push(cb); cb({ tipo: 'estado', estado: this.estado }); } }; }
}

/** Seção do painel do controlador: número de posições, abrir em outra aba, estação na própria página. */
export function montarSecaoPiloto(painel: HTMLElement, mestre: MestrePiloto) {
  const s = document.createElement('section');
  s.className = 'grp';
  s.innerHTML = `<h2>Pseudopiloto <small>modo A · ${mestre.entreAbas ? 'outra aba disponível' : 'só nesta página (navegador sem BroadcastChannel)'}</small></h2>
    <div class="lin"><label for="nPP">Posições</label><span class="btns"><select id="nPP">${[1, 2, 3, 4, 5].map(n => `<option${n === mestre.dist.nPosicoes ? ' selected' : ''}>${n}</option>`).join('')}</select>
      ${mestre.entreAbas ? `<a class="botao" href="${urlAba('pseudopiloto')}" target="_blank" rel="noopener">Abrir estação em outra aba</a>` : ''}</span></div>
    <p class="fonte">Até 6 aeronaves por posição. O pseudopiloto pilota as aeronaves na frequência do console escolhido acima.</p>
    <p class="fonte" id="ppSala"></p>
    <details id="ppLocal"><summary>Estação nesta página</summary><div id="ppRaiz"></div></details>`;
  const ref = painel.querySelector('#sel'); painel.insertBefore(s, ref);
  s.querySelector<HTMLSelectElement>('#nPP')!.addEventListener('change', e => { mestre.dist.nPosicoes = Number((e.target as HTMLSelectElement).value); mestre.publicarEstado(); });
  const sit = s.querySelector<HTMLElement>('#ppSala')!, mostrarSit = () => { const t = mestre.situacaoSala(); if (sit.textContent !== t) sit.textContent = t; };
  mostrarSit(); setInterval(mostrarSit, 1000);
  let montada = false;
  s.querySelector('#ppLocal')!.addEventListener('toggle', () => { if (!montada) { montada = true; montarEstacao(s.querySelector('#ppRaiz')!, mestre.local(), true); } });
}

// ---------------- estação ----------------
/**
 * Monta a estação. `compacta` = dentro do painel do controlador. Sem estado por mais de 3 s → aviso de
 * conexão (a tela do controlador fechou ou está em outro navegador).
 */
export function montarEstacao(raiz: HTMLElement, tr: Transporte, compacta = false) {
  const lado = `<form id="ppCmd" class="cmd" autocomplete="off"><input id="ppTxt" spellcheck="false" aria-label="Comando do pseudopiloto" placeholder="P270D · N150 · V250 · D GSP3 · E ISP17R · R · S4512"><button>Executar</button></form>
    <p class="fonte" id="ppRes">Clique na etiqueta da aeronave (no mapa ou na lista) ou escreva o indicativo antes do comando. Enter executa; ↑/↓ troca a aeronave.</p>
    <div class="pp-lista" id="ppLista"></div>
    <h3>Meus comandos</h3><ol class="lst" id="ppHist"></ol>`;
  raiz.innerHTML = `<div class="pp${compacta ? ' compacta' : ' pp-com-escopo'}">
    <div class="pp-topo"><label>Posição <select id="ppPos"></select></label><span id="ppInfo" class="fonte"></span>
      <label class="fonte" title="${vozDisponivel() ? 'Fala sozinha cada pedido novo (voz do navegador, pt-BR) e confirma ao terminar' : 'Este navegador não tem síntese de voz'}"><input type="checkbox" id="ppVoz"${vozDisponivel() ? '' : ' disabled'}> Voz automática</label></div>
    <p class="pp-modo" id="ppModo" hidden></p>
    ${compacta ? lado : `<div class="pp-corpo"><div class="pp-esc"><canvas id="ppEsc" aria-label="Escopo do pseudopiloto: aeronaves no mapa; clique na etiqueta para escolher"></canvas>
      <div class="pp-esc-bt"><button type="button" id="ppFit">Enquadrar as minhas</button><span class="fonte">roda = zoom · arrastar = mover · duplo clique = enquadrar · clique de novo na etiqueta escolhida = gira a etiqueta</span></div></div>
      <div class="pp-lado">${lado}</div></div>`}</div>`;
  const $ = <T extends HTMLElement>(id: string) => raiz.querySelector<T>('#' + id)!;
  const escopo = compacta ? null : new EscopoPiloto($<HTMLCanvasElement>('ppEsc'));
  let estado: Estado | null = null, ultimoT = 0, sel: string | null = null, n = 0;
  let posicao = posicaoDaUrl(location.hash);
  const hist: { t: number; texto: string; ok?: boolean; resp?: string; n: number }[] = [];
  /** Pedidos já falados pela voz automática (número do pedido), para não repetir enquanto o estado não atualiza. */
  const jaFalados = new Set<number>();
  const confirmarFala = (id: string, p: { n: number; resumo: string }) => {
    const m: ParaMestre = { tipo: 'falado', posicao, id, pedido: p.n, n: ++n };
    hist.push({ t: estado?.tS ?? 0, texto: `${id} FALOU ${p.resumo}`, n: m.n }); tr.enviar(m);
  };
  function vozAutomatica() {
    if (!$<HTMLInputElement>('ppVoz').checked) return;
    for (const i of minhas()) if (i.pedido && !jaFalados.has(i.pedido.n)) {
      const p = i.pedido; jaFalados.add(p.n);
      falar(p.falado, () => confirmarFala(i.id, p));
    }
  }

  const minhas = () => (estado?.itens ?? []).filter(i => i.posicao === posicao || i.posicao === EXCEDENTE);
  /** Todas as aeronaves para o escopo, com o papel de cada uma para esta posição. */
  const marcas = (): Marca[] => {
    const porId = new Map((estado?.itens ?? []).map(i => [i.id, i] as const));
    return (estado?.alvos ?? []).map(a => {
      const it = porId.get(a.id);
      return { a, it, papel: !it ? 'auto' : it.posicao === posicao || it.posicao === EXCEDENTE ? 'minha' : 'outra' };
    });
  };
  /** Escolhe a aeronave (mapa, lista ou teclado). Só as minhas: as outras dizem por quê. */
  function escolher(id: string, origem: 'mapa' | 'lista') {
    const m = marcas().find(k => k.a.id === id);
    if (origem === 'mapa' && m && m.papel !== 'minha') {
      $('ppRes').textContent = !estado?.operador ? `${id}: modo simulado — voa no automático; sem console humano não há aeronave para pilotar.`
        : m.papel === 'outra' ? `${id} é da posição ${m.it!.posicao}: só ela comanda.` : `${id} não está na frequência de ${estado.operador}: segue no automático.`;
      $('ppRes').classList.remove('erro'); return;
    }
    sel = id; desenhar(); if (origem === 'lista') escopo?.mostrar(id); $('ppTxt').focus();
  }
  if (escopo) {
    escopo.aoClicar = id => escolher(id, 'mapa');
    $('ppFit').addEventListener('click', () => { escopo.enquadrar(); escopo.desenhar(); });
  }
  function desenhar() {
    if (!estado) { $('ppInfo').textContent = `aguardando a tela do controlador…${tr.situacao ? ' · ' + tr.situacao() : ''}`; return; }
    const pos = $<HTMLSelectElement>('ppPos'), opts = estado.posicoes.map(p => `<option${p === posicao ? ' selected' : ''}>${esc(p)}</option>`).join('');
    if (pos.innerHTML !== opts) pos.innerHTML = opts;
    const lista = minhas();
    if (sel && !lista.some(i => i.id === sel)) sel = null;
    const semConexao = performance.now() - ultimoT > 3000;
    $('ppInfo').innerHTML = `${esc(estado.operador ? nomeConsole(estado.operador) : 'sem console escolhido')} · T+${hhmmss(estado.tS)} · ${lista.filter(i => i.posicao !== EXCEDENTE).length}/6${lista.some(i => i.posicao === EXCEDENTE) ? ' · <b>há excedentes</b>' : ''}${semConexao ? ' · <b class="erro">sem conexão</b>' : ''}`;
    // modo: manual com console humano (o pseudopiloto pilota); simulado sem console (tudo no automático)
    const modo = $('ppModo'), simulado = !estado.operador;
    const tModo = simulado ? `<b>Modo simulado</b> — sem console humano, as ${estado.alvos.length} aeronaves voam no automático (plano de voo).${escopo ? ' O mapa mostra o movimento.' : ''} Para pilotar, escolha o console na tela do controlador (modo manual).`
      : `<b>Modo manual</b> — posição ${esc(posicao)}: você pilota as aeronaves dela na frequência de ${esc(nomeConsole(estado.operador!))}.${escopo ? ' Clique na etiqueta preta e digite o comando.' : ''} As demais seguem no automático.`;
    if (modo.innerHTML !== tModo) modo.innerHTML = tModo;
    modo.hidden = false; modo.classList.toggle('simulado', simulado);
    const txt = $<HTMLInputElement>('ppTxt'); txt.disabled = simulado; $<HTMLButtonElement>('ppCmd').querySelector('button')!.disabled = simulado;
    if (escopo) { escopo.sel = sel; escopo.posicao = posicao; escopo.atualizar(estado.tS, marcas(), estado.declW, estado.espaco); }
    $('ppLista').innerHTML = !estado.operador ? `<p class="vazio">Sem console escolhido na tela do controlador: nenhuma aeronave para pilotar.${escopo ? ' Veja o movimento no mapa.' : ''}</p>`
      : !lista.length ? '<p class="vazio">Nenhuma aeronave na frequência para esta posição.</p>'
      : lista.map(i => `<div class="pp-anv${i.id === sel ? ' sel' : ''}${i.posicao === EXCEDENTE ? ' exc' : ''}" data-id="${esc(i.id)}">
        <b>${esc(i.id)}</b><span>${esc(i.tipo)}/${esc(i.esteira)}</span><span>${esc(i.ssr)}</span>
        <span>${fl(i.altFt)}${i.vsFpm > 0 ? '↑' : i.vsFpm < 0 ? '↓' : ''}${i.cfl !== null && Math.abs(i.cfl * 100 - i.altFt) > 50 ? ' →' + String(i.cfl).padStart(3, '0') : ''}</span>
        <span>P${tres(i.proa)}${Math.abs(i.proa - i.proaAlvo) > 1 ? '→' + tres(i.proaAlvo) : ''}</span>
        <span>IAS ${i.casKt} kt · M${i.mach.toFixed(2).replace('.', ',')}${i.instruida ? ' (' + esc(i.instruida) + ')' : ''}</span>
        <span>${i.modo === 'rota' ? 'rota ' + esc(i.proximoFixo ?? '') : i.modo === 'espera' ? esc(i.proximoFixo ?? 'espera') : 'vetorada'}</span>
        ${i.destino ? `<span>${esc(i.destino)} ${esc(i.pista ?? '')}</span>` : i.origem ? `<span>saída ${esc(i.origem)} ${esc(i.pista ?? '')}</span>` : ''}${i.posicao === EXCEDENTE ? '<em>excedente (sem posição livre)</em>' : ''}
        ${i.pedido ? `<div class="pp-fala"><b>FALAR</b> <q>${esc(i.pedido.texto)}</q> <span class="btns"><button type="button" data-ouvir="${esc(i.id)}"${vozDisponivel() ? '' : ' disabled title="sem síntese de voz neste navegador"'}>Ouvir</button><button type="button" data-falado="${esc(i.id)}">Falado</button></span></div>` : ''}</div>`).join('');
    $('ppHist').innerHTML = hist.slice(-12).reverse().map(h => `<li class="${h.ok === false ? 'erro' : ''}"><time>${hhmmss(h.t)}</time>${esc(h.texto)}${h.resp ? ' — ' + esc(h.resp) : ' …'}</li>`).join('') || '<li class="vazio">Nenhum</li>';
  }

  tr.ouvir(m => {
    if (m.tipo === 'estado') { estado = m.estado; ultimoT = performance.now(); desenhar(); vozAutomatica(); return; }
    if (m.posicao !== posicao) return;
    const h = hist.find(x => x.n === m.n); if (h) { h.ok = m.ok; h.resp = m.textos.join(' · '); }
    $('ppRes').textContent = m.textos.join(' · '); $('ppRes').classList.toggle('erro', !m.ok);
    desenhar();
  });
  tr.enviar({ tipo: 'ola' });
  setInterval(desenhar, 1000);

  $('ppPos').addEventListener('change', e => { posicao = (e.target as HTMLSelectElement).value; sel = null; desenhar(); });
  $('ppLista').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ouvir],[data-falado]');
    if (b) {
      const id = b.dataset.ouvir ?? b.dataset.falado!, p = minhas().find(i => i.id === id)?.pedido; if (!p) return;
      if (b.dataset.ouvir) falar(p.falado); else { jaFalados.add(p.n); confirmarFala(id, p); }
      return;
    }
    const d = (e.target as HTMLElement).closest<HTMLElement>('[data-id]'); if (d) escolher(d.dataset.id!, 'lista'); });
  $('ppTxt').addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const l = minhas(); if (!l.length) return;
    const k = l.findIndex(i => i.id === sel), d = e.key === 'ArrowDown' ? 1 : -1;
    sel = l[(k + d + l.length) % l.length].id; desenhar(); if (escopo && sel) { escopo.mostrar(sel); escopo.desenhar(); }
  });
  $('ppCmd').addEventListener('submit', e => {
    e.preventDefault();
    const inp = $<HTMLInputElement>('ppTxt'), texto = inp.value.trim(); if (!texto) return;
    const m: ParaMestre = { tipo: 'comando', posicao, texto: /^[A-Z]{3}\d/i.test(texto) || !sel ? texto : `${sel} ${texto}`, selecionada: sel, n: ++n };
    hist.push({ t: estado?.tS ?? 0, texto: m.texto.toUpperCase(), n: m.n });
    tr.enviar(m); inp.value = ''; desenhar();
  });
  desenhar();
}
