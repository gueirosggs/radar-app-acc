/**
 * Várias telas de setor (ACC e APP) sobre a MESMA simulação: espelho por diário de entradas.
 *
 * Pedido do idealizador (08/12/2026): abrir ou selecionar, em mais telas, os setores dos ACCs e dos APPs.
 *
 * Como funciona: o motor é determinístico (semente própria, sem relógio: `core/cenario.ts`). A tela do instrutor
 * (MESTRE) roda a simulação e registra num diário, em ordem, tudo o que a muda: cada passo de 1 s, cada chamada
 * que muda estado (instrução, handoff, marcação de conflito, fala do pseudopiloto, fase do corredor), cada ajuste
 * de configuração e a lista de consoles com controlador humano. Cada entrada vai pelo canal (BroadcastChannel,
 * mesmo navegador) às telas de setor (RÉPLICAS). A réplica roda uma cópia idêntica: ao abrir, recebe a
 * configuração e o diário inteiro da época e o refaz; depois aplica cada entrada nova. As ações do controlador
 * da réplica NÃO mudam a cópia local: vão ao mestre como pedido, o mestre aplica e registra, e a entrada volta a
 * todas as telas. Assim a ordem é uma só e as cópias não divergem.
 *
 * Consoles humanos: o mestre mantém a lista (seu console + o de cada réplica viva) em `cfg.consolesHumanos`; os
 * demais setores seguem automáticos. Réplica sem sinal por `REPLICA_SILENCIO_MS` sai da lista (aba fechada).
 *
 * Limites: mesmo navegador e mesma máquina (BroadcastChannel). Em rede, o mesmo diário serviria por WebSocket.
 * "Nova época" = cenário recriado no mestre (reiniciar, roteiro, espaço): as réplicas recomeçam do zero.
 */
import { Simulacao, type ConfigCenario } from './cenario';

export const CANAL_ESPELHO = 'radar-app-acc/espelho/v1';
/** Réplica sem sinal por mais que isto sai da lista de consoles humanos (s). Escolha de projeto. */
export const REPLICA_SILENCIO_MS = 10_000;

/** Métodos que mudam o estado e passam pelo diário. */
export const METODOS_DIARIO = ['passo1s', 'instruir', 'handoff', 'marcarConflito', 'pedidoFalado', 'setFase'] as const;
type Metodo = (typeof METODOS_DIARIO)[number];

export type EntradaDiario =
  | { k: 'passo'; n: number }                                  // n passos de 1 s (comprimido no diário guardado)
  | { k: 'chamada'; metodo: Exclude<Metodo, 'passo1s'>; args: unknown[] }
  | { k: 'cfg'; chave: string; valor: unknown }
  | { k: 'consoles'; lista: string[] };

export type MsgEspelho =
  | { tipo: 'inicio'; epoca: number; cfg: ConfigCenario; diario: EntradaDiario[]; seq: number; para: string | null }
  | { tipo: 'entrada'; epoca: number; seq: number; e: EntradaDiario }
  | { tipo: 'ola' | 'vivo'; replica: string; console: string | null }
  | { tipo: 'tchau'; replica: string }
  | { tipo: 'pedido'; replica: string; e: EntradaDiario };

export interface CanalEspelho { enviar(m: MsgEspelho): void; ouvir(cb: (m: MsgEspelho) => void): void }

export function canalNavegador(): CanalEspelho | null {
  try {
    const c = new BroadcastChannel(CANAL_ESPELHO);
    return { enviar: m => c.postMessage(m), ouvir: cb => c.addEventListener('message', e => cb(e.data as MsgEspelho)) };
  } catch { return null; }
}

/** Aplica uma entrada do diário na simulação (mestre e réplica usam a mesma função). */
export function aplicarEntrada(sim: Simulacao, e: EntradaDiario) {
  if (e.k === 'passo') for (let i = 0; i < e.n; i++) sim.passo1s();
  else if (e.k === 'chamada') (sim[e.metodo] as (...a: unknown[]) => unknown).apply(sim, e.args);
  else if (e.k === 'cfg') (sim.cfg as unknown as Record<string, unknown>)[e.chave] = e.valor;
  else sim.cfg.consolesHumanos = [...e.lista];
}

/** Configuração que viaja pelo canal: sem o provedor de desempenho (objeto com funções; cada aba tem o seu). */
const cfgTransportavel = (c: ConfigCenario): ConfigCenario => { const { modelo: _m, ...r } = c; return JSON.parse(JSON.stringify(r)); };

/**
 * Envolve a simulação: as chamadas de fora (tela, painel, menu, pseudopiloto) passam por `aoChamar`; as chamadas
 * internas do motor (this.handoff automático etc.) não passam pelo envoltório, então não entram no diário.
 */
function envolver(sim: Simulacao, aoChamar: (m: Metodo, a: unknown[]) => unknown, aoCfg: (k: string, v: unknown) => void): Simulacao {
  const cfg = new Proxy(sim.cfg, { set(_t, k, v) { aoCfg(String(k), v); return true; } });
  return new Proxy(sim, {
    get(t, p, r) {
      if (p === 'cfg') return cfg;
      if ((METODOS_DIARIO as readonly (string | symbol)[]).includes(p)) return (...a: unknown[]) => aoChamar(p as Metodo, a);
      const v = Reflect.get(t, p, r);
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
}

// ---------------------------------------------------------------- mestre
export class MestreEspelho {
  sim!: Simulacao;
  /** A simulação vista de fora (use esta na tela e no painel). */
  proxy!: Simulacao;
  epoca = 0;
  private diario: EntradaDiario[] = [];
  private seq = 0;
  private cfgInicio!: ConfigCenario;
  readonly replicas = new Map<string, { console: string | null; vistoMs: number }>();
  aoMudarReplicas: () => void = () => {};

  /** Canais por onde o diário sai: navegador (BroadcastChannel) e, se ligada, a rede (core/espelho_rede.ts). */
  private canais: CanalEspelho[] = [];
  private readonly canal = { enviar: (m: MsgEspelho) => { for (const c of this.canais) c.enviar(m); } };

  constructor(canal: CanalEspelho | null, private agoraMs: () => number = () => performance.now()) {
    if (canal) this.adicionarCanal(canal);
  }

  /** Liga mais um canal (ex.: servidor de rede): as réplicas dele pedem o diário com "ola". */
  adicionarCanal(c: CanalEspelho) { this.canais.push(c); c.ouvir(m => this.receber(m)); }
  removerCanal(c: CanalEspelho) { this.canais = this.canais.filter(x => x !== c); }

  /** Cria (ou recria) a simulação: nova época; as réplicas recomeçam. */
  iniciar(cfg: Partial<ConfigCenario>): Simulacao {
    this.sim = new Simulacao(cfg);
    this.cfgInicio = cfgTransportavel(this.sim.cfg);
    this.epoca++; this.diario = []; this.seq = 0;
    this.proxy = envolver(this.sim, (m, a) => this.chamar(m, a), (k, v) => this.ajustar(k, v));
    this.canal.enviar({ tipo: 'inicio', epoca: this.epoca, cfg: this.cfgInicio, diario: [], seq: 0, para: null });
    this.publicarConsoles(true);
    return this.proxy;
  }

  private registrar(e: EntradaDiario) {
    const u = this.diario[this.diario.length - 1];
    if (e.k === 'passo' && u?.k === 'passo') u.n += e.n; else this.diario.push(e.k === 'passo' ? { ...e } : e);
    this.canal.enviar({ tipo: 'entrada', epoca: this.epoca, seq: this.seq++, e });
  }

  private chamar(m: Metodo, a: unknown[]) {
    const r = (this.sim[m] as (...x: unknown[]) => unknown).apply(this.sim, a);
    this.registrar(m === 'passo1s' ? { k: 'passo', n: 1 } : { k: 'chamada', metodo: m, args: a });
    return r;
  }

  private ajustar(k: string, v: unknown) {
    (this.sim.cfg as unknown as Record<string, unknown>)[k] = v;
    if (k === 'operador') this.publicarConsoles();                       // console desta tela: entra na lista
    else if (k !== 'consolesHumanos') this.registrar({ k: 'cfg', chave: k, valor: v });
  }

  /** Lista de consoles humanos = console do mestre + consoles das réplicas vivas. */
  private publicarConsoles(forcar = false) {
    const lista = [...new Set([this.sim.cfg.operador, ...[...this.replicas.values()].map(r => r.console)].filter((c): c is string => !!c))].sort();
    if (!forcar && JSON.stringify(lista) === JSON.stringify(this.sim.cfg.consolesHumanos)) return;
    const e: EntradaDiario = { k: 'consoles', lista };
    aplicarEntrada(this.sim, e); this.registrar(e);
  }

  receber(m: MsgEspelho) {
    if (m.tipo === 'ola' || m.tipo === 'vivo') {
      const novo = !this.replicas.has(m.replica);
      this.replicas.set(m.replica, { console: m.console, vistoMs: this.agoraMs() });
      this.publicarConsoles();
      if (m.tipo === 'ola' || novo)
        this.canal.enviar({ tipo: 'inicio', epoca: this.epoca, cfg: this.cfgInicio, diario: this.diario.map(e => ({ ...e })), seq: this.seq, para: m.replica });
      if (novo) this.aoMudarReplicas();
    } else if (m.tipo === 'tchau') {
      if (this.replicas.delete(m.replica)) { this.publicarConsoles(); this.aoMudarReplicas(); }
    } else if (m.tipo === 'pedido') {
      const e = m.e;
      if (e.k === 'chamada' && (METODOS_DIARIO as readonly string[]).includes(e.metodo) && e.metodo !== ('passo1s' as string))
        (this.proxy[e.metodo] as (...a: unknown[]) => unknown)(...e.args);
      else if (e.k === 'cfg' && e.chave !== 'operador' && e.chave !== 'consolesHumanos') (this.proxy.cfg as unknown as Record<string, unknown>)[e.chave] = e.valor;
    }
  }

  /** Tira da lista as réplicas sem sinal (aba fechada sem "tchau"). Chamar de tempos em tempos. */
  verificar() {
    let mudou = false;
    for (const [id, r] of this.replicas) if (this.agoraMs() - r.vistoMs > REPLICA_SILENCIO_MS) { this.replicas.delete(id); mudou = true; }
    if (mudou) { this.publicarConsoles(); this.aoMudarReplicas(); }
  }
}

// ---------------------------------------------------------------- réplica
export class ReplicaEspelho {
  sim: Simulacao | null = null;
  proxy: Simulacao | null = null;
  epoca = -1;
  private seqEsperada = 0;
  private pedindo = false;
  /** Chamado a cada nova época (cenário recriado no mestre). */
  aoIniciar: (proxy: Simulacao) => void = () => {};

  constructor(private canal: CanalEspelho, readonly id: string, public console: string | null) {
    canal.ouvir(m => this.receber(m));
    canal.enviar({ tipo: 'ola', replica: id, console });
  }

  /** Sinal de vida (chamar a cada poucos segundos); leva o console atual. */
  vivo() { this.canal.enviar({ tipo: 'vivo', replica: this.id, console: this.console }); }
  sair() { this.canal.enviar({ tipo: 'tchau', replica: this.id }); }
  /** Pede o diário inteiro de novo (ex.: a conexão de rede caiu e voltou; entradas podem ter sido perdidas). */
  ressincronizar() { this.canal.enviar({ tipo: 'ola', replica: this.id, console: this.console }); }

  receber(m: MsgEspelho) {
    if (m.tipo === 'inicio') {
      if (m.para !== null && m.para !== this.id) return;
      if (m.para === null && m.epoca === this.epoca) return;
      // a cópia nasce com a configuração do mestre (mesmo console e mesmos automáticos na construção)
      const sim = new Simulacao(m.cfg);
      for (const e of m.diario) aplicarEntrada(sim, e);
      this.sim = sim; this.epoca = m.epoca; this.seqEsperada = m.seq; this.pedindo = false;
      // console desta tela: só para a interface (os automáticos vêm da lista do diário)
      sim.cfg.operador = this.console;
      this.proxy = envolver(sim,
        (met, a) => this.pedir(met, a),
        (k, v) => { if (k === 'operador') { sim.cfg.operador = v as string | null; this.console = v as string | null; this.vivo(); } else this.canal.enviar({ tipo: 'pedido', replica: this.id, e: { k: 'cfg', chave: k, valor: v } }); });
      if (m.para === null) this.canal.enviar({ tipo: 'ola', replica: this.id, console: this.console });   // nova época: pede o diário (vazio) e reentra na lista
      this.aoIniciar(this.proxy);
    } else if (m.tipo === 'entrada') {
      if (!this.sim || m.epoca !== this.epoca || m.seq < this.seqEsperada) return;
      // lacuna (mensagens perdidas, ex.: rede caiu): pede o diário inteiro em vez de divergir
      if (m.seq > this.seqEsperada) { if (!this.pedindo) { this.pedindo = true; this.ressincronizar(); } return; }
      aplicarEntrada(this.sim, m.e); this.seqEsperada = m.seq + 1;
    }
  }

  /** Ação do controlador desta tela: vai ao mestre; a cópia local muda quando a entrada voltar. */
  private pedir(m: Metodo, a: unknown[]): unknown {
    if (m === 'passo1s') return undefined;                      // a réplica não anda sozinha
    this.canal.enviar({ tipo: 'pedido', replica: this.id, e: { k: 'chamada', metodo: m, args: a } });
    const id = typeof a[0] === 'string' ? a[0] : '';
    return m === 'handoff' ? true : { ok: true, texto: `${id ? id + ': ' : ''}enviado à tela do instrutor` };
  }
}
