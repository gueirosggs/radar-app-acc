import { describe, it, expect } from 'vitest';
import { Simulacao, VOLUMES, usarEspaco, pontoAero, frequencia, comFrequencia, ESPACOS } from '../core/cenario';
import { setorDono } from '../core/airspace';
import { paraNM } from '../core/projection';
import { PROJ_CRCEA_SE } from '../core/projection';

describe('setorização ilustrativa (APP-SP, ACC-CW, ACC-BS) e frequências fictícias', () => {
  it('setor dono por posição e nível', () => {
    usarEspaco('setorizado');
    const d = (lat: number, lon: number, alt: number) => { const p = paraNM(PROJ_CRCEA_SE, lat, lon); return setorDono(VOLUMES, p.x, p.y, alt)?.orgao; };
    const sp = pontoAero('SBSP');
    expect(setorDono(VOLUMES, sp.x, sp.y, 3000)?.orgao).toBe('APP-SP 1');
    expect(setorDono(VOLUMES, sp.x, sp.y, 16000)?.orgao).toBe('APP-SP 4');
    expect(d(-23.0, -46.6, 10000)).toBe('APP-SP 2');
    expect(d(-24.0, -46.6, 10000)).toBe('APP-SP 3');
    expect(d(-25.5, -48.0, 20000)).toBe('ACC-CW 1');
    expect(d(-25.5, -48.0, 35000)).toBe('ACC-CW 2');
    expect(d(-25.5, -42.0, 20000)).toBe('ACC-CW 3');
    expect(d(-20.5, -42.0, 35000)).toBe('ACC-BS 4');
    usarEspaco('padrao');
  });

  it('toda posição de todo espaço tem frequência, sem repetir dentro do espaço (exceto AIP), na faixa VHF aeronáutica', () => {
    for (const e of ESPACOS) {
      const f = e.consoles.map(o => frequencia(o));
      expect(f.every(x => x !== null), e.id).toBe(true);
      // na AIP a mesma frequência serve a mais de um setor (ex.: FIR Brasília 02L e 02U, 127,000)
      if (e.id !== 'aip-vigente') expect(new Set(f).size, e.id).toBe(f.length);
      for (const x of f.filter(y => !y!.startsWith('HF')).flatMap(y => y!.split('/'))) { const v = Number(x.replace(',', '.')); expect(v).toBeGreaterThanOrEqual(118); expect(v).toBeLessThanOrEqual(136.975); expect(v).not.toBe(121.5); }
    }
    expect(comFrequencia('ACC-CW 2')).toBe('ACC-CW 2 (125,425)');
  });

  it('o motor transfere entre setores do mesmo órgão e o log da comunicação traz a frequência', () => {
    const s = new Simulacao({ n: 60, seed: 7, espaco: 'setorizado' });
    const pares = new Set<string>(), ant = new Map<string, string>();
    for (let k = 0; k < 1800; k++) { s.passo1s();
      for (const t of s.trafegos) { const a = ant.get(t.a.id), d = t.dono ?? '-'; if (a && a !== d) pares.add(`${a}>${d}`); ant.set(t.a.id, d); } }
    expect([...pares].some(p => /^ACC-CW \d>ACC-CW \d$/.test(p))).toBe(true);
    expect([...pares].some(p => /^APP-SP \d>APP-SP \d$/.test(p))).toBe(true);
    for (const p of pares) expect(p).not.toMatch(/(^|>)(APP-SP|ACC-CW|ACC-BS)$/);   // nenhum órgão sem setor
    const toc = s.log.lista('handoff').find(e => e.dados?.acao === 'transferirCom' && e.dados?.ok);
    expect(toc?.texto).toMatch(/\(\d{3},\d{3}\)$/);
    usarEspaco('padrao');
  });
});
