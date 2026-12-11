/**
 * Servidor de rede das telas de setor (`npm run servidor`).
 *
 * Duas funções, na mesma porta:
 *  1. serve a página já compilada (`dist/`, gerada por `npm run build`), para que todos abram o simulador
 *     pelo mesmo endereço (http://<IP-do-instrutor>:<porta>/);
 *  2. repassa as mensagens do espelho (core/espelho.ts) por WebSocket em `/espelho`: o que chega de uma
 *     conexão vai a todas as outras da mesma sala, na ordem. Não guarda, não interpreta e não registra o
 *     conteúdo; a simulação roda só na tela do instrutor.
 *
 * Variáveis de ambiente (nenhum valor fica no repositório):
 *  PORTA        porta TCP (padrão 8080)
 *  HOST         interface (padrão 127.0.0.1 = só este computador; 0.0.0.0 = rede local)
 *  RADAR_CHAVE  chave da sala, combinada fora do sistema. Obrigatória fora de 127.0.0.1/::1.
 *  RADAR_PRIVADO  pasta dos arquivos privados do órgão (MOP: privado/coordenacao.json e afins), fora do Git, do dist/
 *               e do artefato; servida em /privado/ (só .json). Defina só com login na frente (Caddy com basic_auth,
 *               como instalam deploy/instalar.sh e instalar_borda.sh): sem login, quem está na rede lê os arquivos.
 *
 * Sem TLS: na rede local o tráfego vai em claro (só dados fictícios do simulador). Para a internet, ponha um
 * proxy reverso com TLS (wss) na frente — ver docs/varias_telas.md.
 */
import { createServer, type Server } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { timingSafeEqual, createHash } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

/** Limites (escolhas de projeto; ver docs/manual_tecnico.md §1). */
export const LIMITES = {
  mensagemBytes: 8 * 1024 * 1024,   // a mensagem "inicio" leva o diário inteiro
  porSala: 40,                      // conexões por sala
  entrarEmMs: 5_000,                // prazo para a mensagem "entrar"
  pingMs: 20_000,                   // sinal de vida (sem pong no ciclo seguinte: conexão encerrada)
  falhasChave: 5,                   // chaves erradas por IP por minuto antes do bloqueio
  bloqueioMs: 60_000,
  filaBytes: 16 * 1024 * 1024,      // cliente lento acima disto é desconectado
};
const SALA_OK = /^[A-Za-z0-9_-]{1,40}$/;
const TIPOS: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '': 'text/plain; charset=utf-8' };
export const local = (h: string) => h === '127.0.0.1' || h === '::1' || h === 'localhost';
const igual = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

export interface OpcoesServidor { porta: number; host: string; chave: string | null; raiz: string; privado?: string | null; log?: (s: string) => void }

export function iniciarServidor(o: OpcoesServidor): Promise<{ servidor: Server; porta: number; fechar: () => Promise<void> }> {
  if (!o.chave && !local(o.host)) throw new Error('RADAR_CHAVE é obrigatória quando HOST não é 127.0.0.1 (rede).');
  const log = o.log ?? (s => console.log(s));
  const raiz = resolve(o.raiz), privado = o.privado ? resolve(o.privado) : null;

  const servidor = createServer(async (req, res) => {
    try {
      const caminho = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
      // marca para a página saber que veio deste servidor (rede disponível)
      if (caminho.endsWith('/rede.json')) { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end('{"servidor":"radar-app-acc","caminho":"/espelho"}'); return; }
      // arquivos do órgão: só da pasta RADAR_PRIVADO (nunca do dist/), só .json, sem cache
      if (caminho.startsWith('/privado/')) {
        const p = privado && extname(caminho) === '.json' ? resolve(privado, '.' + caminho.slice('/privado'.length)) : null;
        if (!p || !p.startsWith(privado + sep)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('não encontrado'); return; }
        const corpo = await readFile(p);   // lê antes do cabeçalho: arquivo que não existe cai no 404 do catch
        res.writeHead(200, { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }).end(corpo);
        return;
      }
      let arq = resolve(raiz, '.' + (caminho.endsWith('/') ? caminho + 'index.html' : caminho));
      if (arq !== raiz && !arq.startsWith(raiz + sep)) { res.writeHead(403).end(); return; }   // fora de dist/
      if ((await stat(arq)).isDirectory()) arq = resolve(arq, 'index.html');
      const corpo = await readFile(arq);
      res.writeHead(200, { 'Content-Type': TIPOS[extname(arq)] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' }).end(corpo);
    } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('não encontrado (rodou npm run build?)'); }
  });

  const salas = new Map<string, Set<WebSocket>>();
  const falhas = new Map<string, { n: number; desde: number; ate: number }>();
  const wss = new WebSocketServer({ server: servidor, path: '/espelho', maxPayload: LIMITES.mensagemBytes });
  const vivos = new WeakSet<WebSocket>();

  wss.on('connection', (ws, req) => {
    const ip = req.socket.remoteAddress ?? '?';
    let sala: string | null = null;
    vivos.add(ws); ws.on('pong', () => vivos.add(ws));
    const prazo = setTimeout(() => { if (!sala) ws.close(4000, 'sem entrar'); }, LIMITES.entrarEmMs);
    const recusar = (motivo: string) => { ws.send(JSON.stringify({ tipo: 'sala', ok: false, motivo })); ws.close(4001, motivo); };

    ws.on('message', (dados, binario) => {
      if (binario) return;
      if (!sala) {
        const f = falhas.get(ip), agora = Date.now();
        if (f && f.ate > agora) return recusar('muitas tentativas; aguarde 1 minuto');
        let m: { tipo?: string; sala?: unknown; chave?: unknown };
        try { m = JSON.parse(String(dados)); } catch { return recusar('mensagem inválida'); }
        if (m.tipo !== 'entrar' || typeof m.sala !== 'string' || !SALA_OK.test(m.sala)) return recusar('sala inválida (letras, números, - e _; até 40)');
        if (o.chave && (typeof m.chave !== 'string' || !igual(m.chave, o.chave))) {
          const g = f && agora - f.desde < 60_000 ? f : { n: 0, desde: agora, ate: 0 };
          g.n++; if (g.n >= LIMITES.falhasChave) g.ate = agora + LIMITES.bloqueioMs; falhas.set(ip, g);
          return recusar('chave incorreta');
        }
        const s = salas.get(m.sala) ?? new Set<WebSocket>();
        if (s.size >= LIMITES.porSala) return recusar('sala cheia');
        s.add(ws); salas.set(m.sala, s); sala = m.sala; clearTimeout(prazo);
        ws.send(JSON.stringify({ tipo: 'sala', ok: true }));
        log(`sala ${sala}: ${s.size} conexão(ões)`);
        return;
      }
      const texto = String(dados);
      for (const outro of salas.get(sala) ?? []) {
        if (outro === ws || outro.readyState !== WebSocket.OPEN) continue;
        if (outro.bufferedAmount > LIMITES.filaBytes) { outro.terminate(); continue; }
        outro.send(texto);
      }
    });
    ws.on('close', () => {
      clearTimeout(prazo);
      if (!sala) return;
      const s = salas.get(sala); s?.delete(ws);
      if (s && !s.size) salas.delete(sala);
      log(`sala ${sala}: ${s?.size ?? 0} conexão(ões)`);
    });
  });

  const batida = setInterval(() => {
    for (const ws of wss.clients) { if (!vivos.has(ws)) { ws.terminate(); continue; } vivos.delete(ws); ws.ping(); }
  }, LIMITES.pingMs);

  return new Promise(ok => servidor.listen(o.porta, o.host, () => {
    const porta = (servidor.address() as { port: number }).port;
    ok({ servidor, porta, fechar: () => new Promise<void>(f => { clearInterval(batida); for (const c of wss.clients) c.terminate(); wss.close(); servidor.close(() => f()); }) });
  }));
}
