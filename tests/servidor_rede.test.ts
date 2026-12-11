import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { iniciarServidor } from '../tools/servidor_rede';
import { canalRede, type CanalRede } from '../core/espelho_rede';
import { MestreEspelho, ReplicaEspelho, type MsgEspelho } from '../core/espelho';
import { executar } from '../core/comandos';

const esperar = async (cond: () => boolean, ms = 4000) => { const t0 = Date.now(); while (!cond()) { if (Date.now() - t0 > ms) throw new Error('tempo esgotado'); await new Promise(r => setTimeout(r, 10)); } };
let fechar: (() => Promise<void>) | null = null; const canais: CanalRede[] = [];
afterEach(async () => { for (const c of canais.splice(0)) c.fechar(); await fechar?.(); fechar = null; });
async function servidor(chave: string | null) {
  const s = await iniciarServidor({ porta: 0, host: '127.0.0.1', chave, raiz: 'dist', log: () => {} });
  fechar = s.fechar; return `ws://127.0.0.1:${s.porta}/espelho`;
}
const canal = (url: string, sala: string, chave: string) => { const c = canalRede(url, sala, chave); canais.push(c); return c; };

describe('servidor de rede das telas de setor', () => {
  it('repassa só para a mesma sala, sem eco, na ordem; recusa chave errada', async () => {
    const url = await servidor('segredo-de-teste');
    const a = canal(url, 'turma1', 'segredo-de-teste'), b = canal(url, 'turma1', 'segredo-de-teste'), x = canal(url, 'outra', 'segredo-de-teste');
    const errada = canal(url, 'turma1', 'errada');
    const rb: MsgEspelho[] = [], ra: MsgEspelho[] = [], rx: MsgEspelho[] = [];
    a.ouvir(m => ra.push(m)); b.ouvir(m => rb.push(m)); x.ouvir(m => rx.push(m));
    await esperar(() => a.estado === 'conectado' && b.estado === 'conectado' && x.estado === 'conectado' && errada.estado === 'recusado');
    for (let i = 0; i < 50; i++) a.enviar({ tipo: 'vivo', replica: String(i), console: null });
    await esperar(() => rb.length === 50);
    expect(rb.map(m => (m as { replica: string }).replica)).toEqual([...Array(50).keys()].map(String));
    expect(ra).toHaveLength(0); expect(rx).toHaveLength(0);
  });

  it('instrutor e tela de setor pela rede: mesma simulação; comando da tela chega ao instrutor', async () => {
    const url = await servidor('k');
    const mestre = new MestreEspelho(null); mestre.adicionarCanal(canal(url, 's', 'k'));
    const sim = mestre.iniciar({ n: 30, seed: 5, espaco: 'setorizado', operador: 'ACC-CW 3' });
    for (let k = 0; k < 60; k++) sim.passo1s();
    const cr = canal(url, 's', 'k');
    const rep = new ReplicaEspelho(cr, 'r', 'APP-SP 2'); cr.aoConectar = () => rep.ressincronizar();
    await esperar(() => !!rep.sim && rep.sim.tS === mestre.sim.tS);
    for (let k = 0; k < 60; k++) sim.passo1s();
    const alvo = rep.proxy!.trafegos[0].a.id;
    executar(rep.proxy!, `${alvo} N150`, null, 'APP-SP 2');
    await esperar(() => mestre.sim.log.lista('instrucao').some(e => e.dados?.por === 'APP-SP 2'));
    sim.passo1s();
    await esperar(() => rep.sim!.tS === mestre.sim.tS && rep.sim!.log.lista().length === mestre.sim.log.lista().length);
    const pos = (s: typeof sim) => s.trafegos.map(t => [t.a.id, t.a.x.toFixed(6), t.a.y.toFixed(6), Math.round(t.a.altFt)]);
    expect(pos(rep.sim!)).toEqual(pos(mestre.sim));
    expect(mestre.sim.cfg.consolesHumanos).toEqual(['ACC-CW 3', 'APP-SP 2']);
  });

  it('/privado/: só da pasta RADAR_PRIVADO, só .json, sem sair dela; sem a pasta, 404', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'radar-privado-'));
    writeFileSync(join(dir, 'coordenacao.json'), '{"orgaos":[]}'); writeFileSync(join(dir, 'notas.txt'), 'x');
    try {
      const s = await iniciarServidor({ porta: 0, host: '127.0.0.1', chave: null, raiz: 'dist', privado: dir, log: () => {} });
      fechar = s.fechar;
      const get = async (c: string) => { const r = await fetch(`http://127.0.0.1:${s.porta}${c}`); return [r.status, r.status === 200 ? await r.text() : '', r.headers.get('cache-control')]; };
      expect(await get('/privado/coordenacao.json')).toEqual([200, '{"orgaos":[]}', 'no-store']);
      expect((await get('/privado/notas.txt'))[0]).toBe(404);
      expect((await get('/privado/%2e%2e/package.json'))[0]).toBe(404);
      expect((await get('/privado/nao_existe.json'))[0]).toBe(404);
      await s.fechar();
      const sem = await iniciarServidor({ porta: 0, host: '127.0.0.1', chave: null, raiz: 'dist', log: () => {} });
      fechar = sem.fechar;
      expect((await fetch(`http://127.0.0.1:${sem.porta}/privado/coordenacao.json`)).status).toBe(404);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
