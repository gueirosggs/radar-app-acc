/**
 * Canal do espelho pela rede (WebSocket), para telas de setor em outros computadores.
 *
 * O servidor (`tools/servidor_rede.mjs`, `npm run servidor`) só repassa mensagens: cada mensagem recebida de
 * uma conexão vai a todas as outras conexões da mesma sala, na ordem — o mesmo comportamento do
 * BroadcastChannel usado entre abas (core/espelho.ts). A simulação continua só na tela do instrutor.
 *
 * Entrada na sala: a primeira mensagem é `{tipo:'entrar', sala, chave}`; o servidor responde `{tipo:'sala', ok}`.
 * A chave é combinada fora do sistema (o instrutor informa aos participantes); não fica no repositório nem na URL.
 * Reconexão automática (1, 2, 4… até 15 s); a cada conexão aceita chama `aoConectar` (a réplica pede o diário de novo).
 */
import type { CanalEspelho, MsgEspelho } from './espelho';

/** Caminho do WebSocket no servidor. */
export const CAMINHO_REDE = '/espelho';
/** Espera máxima entre tentativas de reconexão (ms). Escolha de projeto. */
export const RECONEXAO_MAX_MS = 15_000;

export type EstadoRede = 'conectando' | 'conectado' | 'recusado' | 'desconectado';

export interface CanalRede extends CanalEspelho {
  estado: EstadoRede;
  aoEstado: (e: EstadoRede, motivo?: string) => void;
  aoConectar: () => void;
  fechar(): void;
}

/** Endereço do WebSocket na mesma origem da página (página servida pelo servidor de rede). */
export function urlRedeMesmaOrigem(loc: { protocol: string; host: string } = location) {
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}${CAMINHO_REDE}`;
}

export function canalRede(url: string, sala: string, chave: string, WS: typeof WebSocket = WebSocket): CanalRede {
  const ouvintes: ((m: MsgEspelho) => void)[] = [];
  let ws: WebSocket | null = null, fila: string[] = [], espera = 1000, fechado = false, aceito = false;
  const c: CanalRede = {
    estado: 'conectando',
    aoEstado: () => {}, aoConectar: () => {},
    enviar(m) { const t = JSON.stringify(m); if (ws && aceito && ws.readyState === WS.OPEN) ws.send(t); else if (fila.length < 1000) fila.push(t); },
    ouvir(cb) { ouvintes.push(cb); },
    fechar() { fechado = true; ws?.close(); },
  };
  const mudar = (e: EstadoRede, motivo?: string) => { c.estado = e; c.aoEstado(e, motivo); };
  function abrir() {
    if (fechado) return;
    mudar('conectando'); aceito = false;
    ws = new WS(url);
    ws.onopen = () => ws!.send(JSON.stringify({ tipo: 'entrar', sala, chave }));
    ws.onmessage = ev => {
      let m: { tipo?: string; ok?: boolean; motivo?: string };
      try { m = JSON.parse(String(ev.data)); } catch { return; }
      if (!aceito) {
        if (m.tipo === 'sala' && m.ok) {
          aceito = true; espera = 1000; mudar('conectado');
          // a fila guarda o que foi dito offline; o diário inteiro é pedido de novo por aoConectar
          for (const t of fila) ws!.send(t); fila = [];
          c.aoConectar();
        } else if (m.tipo === 'sala') { fechado = true; mudar('recusado', m.motivo); ws!.close(); }
        return;
      }
      for (const f of ouvintes) f(m as MsgEspelho);
    };
    ws.onclose = () => {
      if (fechado) { if (c.estado !== 'recusado') mudar('desconectado'); return; }
      mudar('desconectado'); setTimeout(abrir, espera); espera = Math.min(RECONEXAO_MAX_MS, espera * 2);
    };
    ws.onerror = () => { /* onclose vem em seguida */ };
  }
  abrir();
  return c;
}
