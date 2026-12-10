/**
 * Transporte do pseudopiloto pela "sala" (capacidade `room`) dos artefatos do claude.ai.
 *
 * Por quê: no claude.ai a página roda numa moldura isolada; duas abas do artefato não se encontram pelo
 * BroadcastChannel (a estação ficava em "aguardando a tela do controlador…"). A sala liga quem está com a
 * página aberta agora (outra aba, outra janela, outro monitor ou outra máquina com a mesma conta),
 * entregando momentos por tópico. Fonte: contrato de execução dos artefatos 0.2.109, capacidade `room`
 * (emit/on; até 4 KiB de JSON por mensagem; "alguns por segundo"; nada persiste e mensagens podem se
 * perder → a tela do controlador reenvia o estado inteiro a cada segundo). Conferir a versão vigente do contrato.
 *
 * Fora do claude.ai (servidor próprio) não há `window.claude`: tudo segue pelo BroadcastChannel, como antes.
 *
 * Protocolo na sala (o protocolo do pseudopiloto, core/pseudopiloto.ts, dentro de um envelope):
 *  - tópico `pp.mestre`  (tela do controlador → estações): { de, p }  — `de` identifica a tela (uma por aba);
 *  - tópico `pp.estacao` (estação → tela do controlador):  { para, m } — `para` = tela escolhida; null só no "olá".
 * Com duas telas de controlador abertas, cada estação fica com UMA (a primeira que ouvir; a da própria
 * pessoa tem preferência) e só troca se ela se calar por `SILENCIO_MS`. Comando sem destinatário é recusado.
 * O que chega pela sala é dado de outra janela, nunca marcação nem instrução: tudo é validado e saneado aqui.
 */
import type { ParaEstacao, ParaMestre, Estado, ItemPiloto, Alvo } from '../core/pseudopiloto';

export const TOPICO_MESTRE = 'pp.mestre';
export const TOPICO_ESTACAO = 'pp.estacao';
/** Limite do contrato: 4 KiB (4096 bytes) de JSON por mensagem; 3800 deixa margem para o envelope. */
export const LIMITE_BYTES = 3800;
/** Tela do controlador calada por mais que isso → a estação aceita outra (o estado sai a cada 1 s). */
export const SILENCIO_MS = 5000;
/** A estação repete o "olá" neste intervalo (mantém a tela do controlador publicando na sala). */
export const BATIMENTO_MS = 5000;
/** A tela do controlador só publica na sala se ouviu uma estação neste intervalo (sem estação, silêncio). */
export const JANELA_MS = 20000;
/** Espera pelo `window.claude` (o contrato avisa que ele pode aparecer depois do primeiro script). */
export const ESPERA_SALA_MS = 20000;
const MAX_PARTES = 64, MAX_ITENS = 300, MAX_ALVOS = 300;

/** O que a sala entrega (parte usada do contrato). */
export interface MsgSala { data?: unknown; sameTab: boolean; isMe?: boolean }
/** Parte usada da capacidade `room`. */
export interface Sala {
  emit(topico: string, dados: unknown): Promise<void>;
  on(topico: string, fn: (m: MsgSala) => void, erro?: (e: { code: string }) => void): () => void;
  connected(): boolean;
  onConnection(fn: (c: boolean) => void): () => void;
}

/** Sala do artefato, ou null fora do claude.ai / sem permissão. Espera o `window.claude` aparecer. */
export async function obterSala(esperaMs = ESPERA_SALA_MS): Promise<Sala | null> {
  const w = window as unknown as { claude?: { use(n: string): Promise<unknown> } };
  const t0 = Date.now();
  while (!w.claude?.use && Date.now() - t0 < esperaMs) await new Promise(r => setTimeout(r, 200));
  if (!w.claude?.use) return null;
  try { return ((await w.claude.use('room')) as Sala | null) ?? null; } catch { return null; }
}

export const novoId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const bytes = (o: unknown) => new TextEncoder().encode(JSON.stringify(o)).length;

// ---------------- estado em partes (≤ 4 KiB cada) ----------------
/**
 * Parte de um estado grande. Só a parte 0 leva `operador`, `posicoes`, `declW` e `espaco`; a estação junta as `de`
 * partes de mesmo `seq`. Alvos vão como lista [id, x, y, FL, GS, proa] (40 % menos bytes que o objeto).
 */
export type AlvoFio = [string, number, number, number, number, number];
export interface ParteEstado { tipo: 'estado-parte'; seq: number; k: number; de: number; tS: number; operador: string | null; posicoes: string[]; itens: ItemPiloto[]; alvos: AlvoFio[]; declW: number; espaco: string }

/** Divide para caber no limite: o estado vai em partes (aeronaves repartidas); o resto vai inteiro. */
export function dividir(m: ParaEstacao, seq: number, limite = LIMITE_BYTES): (ParaEstacao | ParteEstado)[] {
  if (m.tipo !== 'estado' || bytes(m) <= limite) return [m];
  const { tS, operador, posicoes, itens, alvos, declW, espaco } = m.estado;
  const nova = (k: number): ParteEstado => ({ tipo: 'estado-parte', seq, k, de: MAX_PARTES, tS, operador: k ? null : operador, posicoes: k ? [] : posicoes, itens: [], alvos: [], declW: k ? 0 : declW, espaco: k ? '' : espaco });
  const partes = [nova(0)];
  let tam = bytes(partes[0]);
  const cheia = (b: number) => { const u = partes[partes.length - 1]; return (u.itens.length + u.alvos.length) > 0 && tam + b > limite; };
  for (const it of itens) {
    const b = bytes(it) + 1;   // + vírgula
    if (cheia(b)) { partes.push(nova(partes.length)); tam = bytes(partes[partes.length - 1]); }
    partes[partes.length - 1].itens.push(it); tam += b;
  }
  for (const a of alvos) {
    const f: AlvoFio = [a.id, a.x, a.y, a.fl, a.gs, a.rumo], b = bytes(f) + 1;
    if (cheia(b)) { partes.push(nova(partes.length)); tam = bytes(partes[partes.length - 1]); }
    partes[partes.length - 1].alvos.push(f); tam += b;
  }
  for (const p of partes) p.de = partes.length;
  return partes;
}

/** Junta partes de estado; devolve o estado completo quando chegam todas as partes do mesmo `seq`. */
export class Juntador {
  private seq = -1; private partes = new Map<number, ParteEstado>();
  receber(p: ParteEstado): Estado | null {
    if (p.seq < this.seq) return null;
    if (p.seq > this.seq) { this.seq = p.seq; this.partes.clear(); }
    this.partes.set(p.k, p);
    const b = this.partes.get(0);
    if (!b || this.partes.size < p.de) return null;
    const ordem = [...this.partes.keys()].sort((a, c) => a - c);
    return { tS: b.tS, operador: b.operador, posicoes: b.posicoes, itens: ordem.flatMap(k => this.partes.get(k)!.itens),
      alvos: ordem.flatMap(k => this.partes.get(k)!.alvos).map(([id, x, y, fl, gs, rumo]) => ({ id, x, y, fl, gs, rumo })), declW: b.declW, espaco: b.espaco };
  }
}

// ---------------- envelopes, validação e saneamento ----------------
export interface DoMestre { de: string; p: ParaEstacao | ParteEstado }
export interface ParaOMestre { para: string | null; m: ParaMestre }

const txt = (v: unknown, max: number): string => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').slice(0, max);
const txtN = (v: unknown, max: number): string | null => (v === null || v === undefined ? null : txt(v, max));
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const obj = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);
const ID_OK = /^[A-Za-z0-9]{1,12}$/, POS_OK = /^[A-Z0-9]{1,6}$/, TELA_OK = /^[a-z0-9]{1,24}$/;

function sanearItem(v: unknown): ItemPiloto | null {
  const i = obj(v); if (!i || typeof i.id !== 'string' || !ID_OK.test(i.id)) return null;
  const p = obj(i.pedido);
  return {
    id: i.id, tipo: txt(i.tipo, 8), esteira: txt(i.esteira, 4), ssr: txt(i.ssr, 6), posicao: txt(i.posicao, 6),
    altFt: num(i.altFt), cfl: i.cfl === null || i.cfl === undefined ? null : num(i.cfl), vsFpm: num(i.vsFpm), proa: num(i.proa), proaAlvo: num(i.proaAlvo),
    casKt: num(i.casKt), mach: num(i.mach), gsKt: num(i.gsKt),
    modo: i.modo === 'espera' || i.modo === 'vetorada' ? i.modo : 'rota',
    proximoFixo: txtN(i.proximoFixo, 60), destino: txtN(i.destino, 8), origem: txtN(i.origem, 8), pista: txtN(i.pista, 6), instruida: txtN(i.instruida, 16),
    pedido: p ? { texto: txt(p.texto, 400), falado: txt(p.falado, 800), n: num(p.n), resumo: txt(p.resumo, 120), prontoS: num(p.prontoS) } : null,
  };
}
/** Alvo como objeto (estado inteiro) ou lista (parte). Fora da área (±2000 NM) ou com indicativo inválido = descartar. */
function sanearAlvo(v: unknown): Alvo | null {
  const a = Array.isArray(v) ? { id: v[0], x: v[1], y: v[2], fl: v[3], gs: v[4], rumo: v[5] } : obj(v);
  if (!a || typeof a.id !== 'string' || !ID_OK.test(a.id)) return null;
  const x = num(a.x), y = num(a.y), lim = (n: number, mx: number) => Math.min(mx, Math.max(0, n));
  if (Math.abs(x) > 2000 || Math.abs(y) > 2000) return null;
  return { id: a.id, x, y, fl: lim(num(a.fl), 999), gs: lim(num(a.gs), 2000), rumo: ((num(a.rumo) % 360) + 360) % 360 };
}
const ESPACO_OK = /^[a-z0-9-]{1,24}$/;
function sanearEstado(v: unknown): Estado | null {
  const e = obj(v); if (!e) return null;
  const espaco = txt(e.espaco, 24);
  return {
    tS: num(e.tS), operador: txtN(e.operador, 2000),
    posicoes: Array.isArray(e.posicoes) ? e.posicoes.slice(0, 12).map(p => txt(p, 6)).filter(p => POS_OK.test(p)) : [],
    itens: Array.isArray(e.itens) ? e.itens.slice(0, MAX_ITENS).map(sanearItem).filter((i): i is ItemPiloto => i !== null) : [],
    alvos: Array.isArray(e.alvos) ? e.alvos.slice(0, MAX_ALVOS).map(sanearAlvo).filter((a): a is Alvo => a !== null) : [],
    declW: Math.max(-40, Math.min(40, num(e.declW))), espaco: ESPACO_OK.test(espaco) ? espaco : '',
  };
}

/** Lê e saneia o que a tela do controlador publicou. Null = descartar. */
export function lerDoMestre(d: unknown): DoMestre | null {
  const o = obj(d), p = obj(o?.p);
  if (!o || !p || typeof o.de !== 'string' || !TELA_OK.test(o.de)) return null;
  if (p.tipo === 'estado') { const e = sanearEstado(p.estado); return e ? { de: o.de, p: { tipo: 'estado', estado: e } } : null; }
  if (p.tipo === 'estado-parte') {
    const k = num(p.k), de = num(p.de), e = sanearEstado(p);
    if (!e || !Number.isInteger(k) || !Number.isInteger(de) || de < 1 || de > MAX_PARTES || k < 0 || k >= de) return null;
    return { de: o.de, p: { tipo: 'estado-parte', seq: num(p.seq), k, de, ...e, alvos: e.alvos.map(a => [a.id, a.x, a.y, a.fl, a.gs, a.rumo] as AlvoFio) } };
  }
  if (p.tipo === 'resposta') {
    const posicao = txt(p.posicao, 6); if (!POS_OK.test(posicao)) return null;
    return { de: o.de, p: { tipo: 'resposta', posicao, n: num(p.n), ok: p.ok === true, textos: Array.isArray(p.textos) ? p.textos.slice(0, 20).map(t => txt(t, 300)) : [] } };
  }
  return null;
}

/** Lê e valida o que uma estação mandou. Null = descartar. */
export function lerParaOMestre(d: unknown): ParaOMestre | null {
  const o = obj(d), m = obj(o?.m);
  if (!o || !m || !(o.para === null || (typeof o.para === 'string' && TELA_OK.test(o.para)))) return null;
  const para = o.para as string | null;
  if (m.tipo === 'ola') return { para, m: { tipo: 'ola' } };
  const posicao = txt(m.posicao, 6);
  if (!POS_OK.test(posicao) || typeof m.n !== 'number' || !Number.isFinite(m.n)) return null;
  if (m.tipo === 'comando' && typeof m.texto === 'string' && m.texto.length <= 200) {
    const sel = txtN(m.selecionada, 12);
    return { para, m: { tipo: 'comando', posicao, texto: m.texto, selecionada: sel !== null && ID_OK.test(sel) ? sel : null, n: m.n } };
  }
  if (m.tipo === 'falado' && typeof m.id === 'string' && ID_OK.test(m.id) && typeof m.pedido === 'number' && Number.isFinite(m.pedido))
    return { para, m: { tipo: 'falado', posicao, id: m.id, pedido: m.pedido, n: m.n } };
  return null;
}

/** A tela do controlador `meuId` deve tratar este envelope? Comando só endereçado a ela; "olá" também sem destinatário. */
export const ehParaMim = (e: ParaOMestre, meuId: string) => (e.para === null ? e.m.tipo === 'ola' : e.para === meuId);

// ---------------- escolha da tela do controlador pela estação ----------------
export class EscolhaMestre {
  private _id: string | null = null; private ultimoMs = -Infinity; private propria = false;
  get id() { return this._id; }
  private viva(agoraMs: number) { return this._id !== null && agoraMs - this.ultimoMs < SILENCIO_MS; }
  /** true = aceitar a mensagem da tela `de`. Troca de tela só se a atual se calou, ou de uma alheia para a da própria pessoa. */
  aceitar(de: string, agoraMs: number, propria = false): boolean {
    if (de !== this._id) {
      if (this.viva(agoraMs) && !(propria && !this.propria)) return false;
      this._id = de;
    }
    this.propria = propria; this.ultimoMs = agoraMs;
    return true;
  }
  /** Destinatário dos envios: a tela escolhida, se ainda fala; senão null (só o "olá" passa sem destinatário). */
  atual(agoraMs: number): string | null { return this.viva(agoraMs) ? this._id : null; }
}
