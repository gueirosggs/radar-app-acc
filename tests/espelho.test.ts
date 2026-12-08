import { describe, it, expect } from 'vitest';
import { MestreEspelho, ReplicaEspelho, REPLICA_SILENCIO_MS, type CanalEspelho, type MsgEspelho } from '../core/espelho';
import type { Simulacao } from '../core/cenario';
import { executar } from '../core/comandos';

/** Barramento em memória: entrega a cada outro participante, em ordem (como o BroadcastChannel). */
function barramento() {
  const ouvintes: ((m: MsgEspelho) => void)[][] = [];
  return () => {
    const meus: ((m: MsgEspelho) => void)[] = []; ouvintes.push(meus);
    const c: CanalEspelho = {
      enviar: m => { const copia = structuredClone(m); for (const l of ouvintes) if (l !== meus) for (const f of l) f(copia); },
      ouvir: cb => { meus.push(cb); },
    };
    return c;
  };
}
const foto = (s: Simulacao) => JSON.stringify({
  tS: s.tS,
  t: s.trafegos.map(t => [t.a.id, t.a.x.toFixed(6), t.a.y.toFixed(6), Math.round(t.a.altFt), t.ho, t.dono]),
  log: s.log.lista().map(e => e.texto),
  consoles: s.cfg.consolesHumanos,
});

describe('várias telas de setor: espelho por diário', () => {
  it('a réplica fica idêntica ao mestre, e as ações dela passam pelo mestre', () => {
    let relogio = 0;
    const novo = barramento(), mestre = new MestreEspelho(novo(), () => relogio);
    const sim = mestre.iniciar({ n: 40, seed: 3, espaco: 'setorizado', operador: 'ACC-CW 3' });
    for (let k = 0; k < 120; k++) sim.passo1s();
    const rep = new ReplicaEspelho(novo(), 'r1', 'APP-SP 2');     // abre depois: refaz o diário
    expect(rep.sim).not.toBeNull();
    expect(mestre.sim.cfg.consolesHumanos).toEqual(['ACC-CW 3', 'APP-SP 2']);
    for (let k = 0; k < 300; k++) {
      sim.passo1s();
      if (k === 50) {
        const alvo = rep.proxy!.trafegos[0].a.id;
        const r = executar(rep.proxy!, `${alvo} N150`, null, 'APP-SP 2');
        expect(r.ok).toBe(true);
        expect(rep.sim!.log.lista('instrucao').some(e => e.dados?.por === 'APP-SP 2')).toBe(true);   // voltou pelo diário
      }
      if (k === 80) executar(sim, `${sim.trafegos[1].a.id} P090D`, null, 'ACC-CW 3');
    }
    expect(foto(rep.sim!)).toBe(foto(mestre.sim));
    expect(rep.sim!.cfg.operador).toBe('APP-SP 2');                // console desta tela, só para a interface
    // aba fechada sem aviso: sai da lista depois do silêncio
    relogio += REPLICA_SILENCIO_MS + 1; mestre.verificar();
    expect(mestre.sim.cfg.consolesHumanos).toEqual(['ACC-CW 3']);
  });

  it('nova época no mestre recria a réplica; dois setores ao mesmo tempo', () => {
    const novo = barramento(), mestre = new MestreEspelho(novo());
    mestre.iniciar({ n: 20, seed: 1, operador: 'APP-SP' });
    const a = new ReplicaEspelho(novo(), 'a', 'ACC-CW'), b = new ReplicaEspelho(novo(), 'b', 'ACC-BS');
    const sim = mestre.iniciar({ n: 30, seed: 9, operador: 'APP-SP' });
    for (let k = 0; k < 200; k++) sim.passo1s();
    expect(a.epoca).toBe(mestre.epoca); expect(b.epoca).toBe(mestre.epoca);
    expect(mestre.sim.cfg.consolesHumanos).toEqual(['ACC-BS', 'ACC-CW', 'APP-SP']);
    expect(foto(a.sim!)).toBe(foto(mestre.sim));
    expect(foto(b.sim!)).toBe(foto(mestre.sim));
    b.proxy!.cfg.operador = 'ACC-CW';   // troca de console na tela b
    b.vivo();
    expect(mestre.sim.cfg.consolesHumanos).toEqual(['ACC-CW', 'APP-SP']);
  });
});

describe('espelho: lacuna no diário', () => {
  it('entrada perdida faz a réplica pedir o diário inteiro e voltar a ficar idêntica', () => {
    const novo = barramento(), mestre = new MestreEspelho(novo());
    const sim = mestre.iniciar({ n: 20, seed: 4, operador: 'APP-SP' });
    // canal com perda: descarta 3 entradas seguidas
    const base = novo(); let perder = 0;
    const comPerda: CanalEspelho = { enviar: m => base.enviar(m), ouvir: cb => base.ouvir(m => { if (m.tipo === 'entrada' && perder > 0) { perder--; return; } cb(m); }) };
    const rep = new ReplicaEspelho(comPerda, 'p', 'ACC-CW');
    for (let k = 0; k < 50; k++) sim.passo1s();
    perder = 3;
    for (let k = 0; k < 50; k++) sim.passo1s();
    expect(foto(rep.sim!)).toBe(foto(mestre.sim));
  });
});
