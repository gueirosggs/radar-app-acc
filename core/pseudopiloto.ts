/**
 * Estação do pseudopiloto — modo A (pseudopiloto humano). Núcleo sem desenho.
 *
 * Quem o pseudopiloto pilota: as aeronaves **na frequência** do console do controlador
 * (`ho.comunicacao === operador`). A aeronave entra na lista quando o setor anterior transfere a
 * comunicação (TOC) e sai quando o console transfere para o próximo — como na sala.
 *
 * Distribuição: até 6 aeronaves por posição de pseudopiloto (decisão do idealizador, 08/12/2026: "cada
 * piloto controla 6 aeronaves porque tem de dar comandos diversos e em vários ao mesmo tempo").
 * A distribuição é estável: a aeronave fica com a mesma posição enquanto estiver na frequência. Quando todas
 * as posições estão cheias, a aeronave fica como EXCEDENTE e aparece para todas — o instrutor vê que faltou
 * pseudopiloto (evidência de dimensionamento, não do aluno).
 *
 * Transporte: a tela do controlador é a dona da simulação. A estação manda comandos e recebe o estado
 * (1 Hz). Duas formas, mesmo protocolo:
 *  - outra aba/janela do mesmo navegador: BroadcastChannel (`CANAL`);
 *  - no claude.ai (artefato): sala do artefato, capacidade `room` (ui/sala.ts) — outra aba, janela, monitor
 *    ou máquina com acesso de editor ao artefato;
 *  - na mesma página (painel do controlador): chamada direta.
 * Fora do claude.ai, outra máquina exige um servidor (WebSocket) — fora da Fase 1.
 */
import type { Simulacao } from './cenario';
import { executar } from './comandos';
import { pedidoFala, type Fala } from './fala';
import { descreverPedido, setoresDoConsole } from './cenario';

export const AERONAVES_POR_PILOTO = 6;
export const CANAL = 'radar-app-acc/pseudopiloto';
export const EXCEDENTE = 'EXC';

export interface ItemPiloto {
  id: string; tipo: string; esteira: string; ssr: string; posicao: string;
  altFt: number; cfl: number | null; vsFpm: number; proa: number; proaAlvo: number;
  casKt: number; mach: number; gsKt: number;
  modo: 'rota' | 'vetorada' | 'espera'; proximoFixo: string | null; destino: string | null; origem: string | null; pista: string | null;
  instruida: string | null;
  /** Pedido do piloto pronto para falar (roteiros FO-06-3/4): número, resumo, frase escrita e forma falada. */
  pedido: (Fala & { n: number; resumo: string; prontoS: number }) | null;
}
/**
 * Aeronave no escopo da estação (todas as do cenário, não só as da frequência): posição em NM na projeção do
 * CRCEA-SE (0,1 NM), nível de voo, velocidade no solo (kt) e proa verdadeira (graus). Sem console humano
 * ("modo simulado"), é só isso que a estação recebe: ela mostra o movimento automático.
 */
export interface Alvo { id: string; x: number; y: number; fl: number; gs: number; rumo: number }
/**
 * Estado para as estações. `alvos`: todas as aeronaves, para o escopo; `itens`: as da frequência do console, com a
 * posição dona. `declW` (declinação, graus W) gira o escopo com o norte magnético no alto, como a tela do
 * controlador; `espaco` = id do espaço aéreo em uso (contorno dos setores).
 */
export interface Estado { tS: number; operador: string | null; posicoes: string[]; itens: ItemPiloto[]; alvos: Alvo[]; declW: number; espaco: string }

export type ParaMestre =
  | { tipo: 'comando'; posicao: string; texto: string; selecionada: string | null; n: number }
  | { tipo: 'falado'; posicao: string; id: string; pedido: number; n: number }
  | { tipo: 'ola' };
export type ParaEstacao =
  | { tipo: 'estado'; estado: Estado }
  | { tipo: 'resposta'; posicao: string; n: number; ok: boolean; textos: string[] };

/** Distribuição estável das aeronaves na frequência pelas posições P1..Pk. */
export class Distribuidor {
  private dono = new Map<string, string>();
  constructor(public nPosicoes = 2) {}
  get posicoes() { return Array.from({ length: this.nPosicoes }, (_, k) => `P${k + 1}`); }

  atualizar(ids: string[]): Map<string, string> {
    const ativos = new Set(ids);
    for (const id of [...this.dono.keys()]) if (!ativos.has(id)) this.dono.delete(id);
    const carga = new Map(this.posicoes.map(p => [p, 0]));
    for (const p of this.dono.values()) if (carga.has(p)) carga.set(p, carga.get(p)! + 1);
    for (const id of ids) {
      const atual = this.dono.get(id);
      if (atual && atual !== EXCEDENTE && carga.has(atual)) continue;
      // posição com menos aeronaves que ainda tem vaga; sem vaga → excedente (reavaliado a cada chamada)
      const livre = [...carga.entries()].filter(([, c]) => c < AERONAVES_POR_PILOTO).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))[0];
      if (livre) { this.dono.set(id, livre[0]); carga.set(livre[0], livre[1] + 1); } else this.dono.set(id, EXCEDENTE);
    }
    return new Map(this.dono);
  }
}

/** Estado para as estações: aeronaves na frequência do console, com a posição de cada uma. */
export function montarEstado(sim: Simulacao, dist: Distribuidor): Estado {
  const op = sim.cfg.operador;
  // console agrupado: frequências acopladas — todas as aeronaves na frequência de qualquer setor do console
  const meus = setoresDoConsole(op);
  const naFreq = op ? sim.trafegos.filter(t => meus.includes(t.ho.comunicacao)) : [];
  const pos = dist.atualizar(naFreq.map(t => t.a.id)), aFalar = sim.pedidosAFalar();
  const itens = naFreq.map((t): ItemPiloto => {
    const v = sim.velocidades(t.a.id)!, a = t.a, vi = t.velInstruida;
    return {
      id: a.id, tipo: a.tipo, esteira: a.esteira, ssr: t.pv.ssr, posicao: pos.get(a.id)!,
      altFt: Math.round(a.altFt), cfl: a.cfl ?? null, vsFpm: a.altAlvoFt === a.altFt ? 0 : Math.sign(a.altAlvoFt - a.altFt) * Math.round(a.razaoVerticalFpm),
      proa: Math.round(sim.magnetico(a.proa)), proaAlvo: Math.round(sim.magnetico(a.proaAlvo)), casKt: Math.round(v.casKt), mach: Math.round(v.mach * 100) / 100, gsKt: Math.round(a.gsKt),
      modo: t.espera ? 'espera' : t.manual ? 'vetorada' : 'rota', proximoFixo: sim.proximoFixo(t),
      destino: t.destino ?? null, origem: t.origem ?? null, pista: t.pista ?? null,
      instruida: vi ? (vi.mach !== undefined ? `M${vi.mach.toFixed(2)}` : `${Math.round(vi.casKt!)} kt`) : null,
      pedido: (p => p ? { ...pedidoFala(op, a.id, p, p.motivo), n: p.n, resumo: descreverPedido(p), prontoS: p.pedidoS } : null)(aFalar.find(p => p.id === a.id)),
    };
  });
  const d1 = (v: number) => Math.round(v * 10) / 10;
  const alvos = sim.trafegos.map((t): Alvo => ({ id: t.a.id, x: d1(t.a.x), y: d1(t.a.y), fl: Math.round(t.a.altFt / 100), gs: Math.round(t.a.gsKt), rumo: Math.round(((t.a.proa % 360) + 360) % 360) % 360 }));
  return { tS: sim.tS, operador: op, posicoes: dist.posicoes, itens, alvos, declW: sim.cfg.declinacaoW, espaco: sim.cfg.espaco };
}

/**
 * Recebe um comando de uma estação. A posição só comanda as próprias aeronaves (ou as excedentes).
 * Autor no log: `PP-<posição>` — assim a linha do tempo separa instrutor, controlador e pseudopiloto.
 */
export function receberComando(sim: Simulacao, estado: Estado, m: Extract<ParaMestre, { tipo: 'comando' }>): ParaEstacao {
  const resp = (ok: boolean, textos: string[]): ParaEstacao => ({ tipo: 'resposta', posicao: m.posicao, n: m.n, ok, textos });
  const id = (m.texto.trim().toUpperCase().match(/^([A-Z]{3}\d{1,4})\b/)?.[1]) ?? m.selecionada;
  if (!id) return resp(false, ['sem indicativo e sem aeronave selecionada']);
  const it = estado.itens.find(i => i.id === id);
  if (!it) return resp(false, [`${id} não está na frequência de ${estado.operador ?? '(sem console)'}`]);
  if (it.posicao !== m.posicao && it.posicao !== EXCEDENTE) return resp(false, [`${id} é da posição ${it.posicao}`]);
  const r = executar(sim, m.texto, id, `PP-${m.posicao}`);
  return resp(r.ok, r.textos);
}

/**
 * A estação confirma que falou o pedido do piloto na frequência. Mesma regra de posse do comando: só a posição
 * dona da aeronave (ou excedente). O texto registrado é a frase escrita de `core/fala.ts`.
 */
export function receberFalado(sim: Simulacao, estado: Estado, m: Extract<ParaMestre, { tipo: 'falado' }>): ParaEstacao {
  const resp = (ok: boolean, textos: string[]): ParaEstacao => ({ tipo: 'resposta', posicao: m.posicao, n: m.n, ok, textos });
  const it = estado.itens.find(i => i.id === m.id);
  if (!it || !it.pedido || it.pedido.n !== m.pedido) return resp(false, [`${m.id}: não há pedido a falar nesta frequência`]);
  if (it.posicao !== m.posicao && it.posicao !== EXCEDENTE) return resp(false, [`${m.id} é da posição ${it.posicao}`]);
  const r = sim.pedidoFalado(m.pedido, `PP-${m.posicao}`, it.pedido.texto);
  return resp(r.ok, [r.texto]);
}
