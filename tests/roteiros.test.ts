import { describe, it, expect } from 'vitest';
import { Simulacao } from '../core/cenario';
import { ROTEIROS, roteiro } from '../core/roteiro';
import { executar } from '../core/comandos';
import { metricasRoteiro } from '../assessment/metricas_roteiro';
import { evidencias } from '../assessment/evidencias';
import { lerEvidencias } from '../training/fichas';

const rodar = (id: string, ate?: number, antes?: (s: Simulacao) => void) => {
  const r = roteiro(id)!, s = new Simulacao({ roteiro: r, seed: 1, operador: r.console });
  for (let k = 0; k < (ate ?? r.duracaoS); k++) { antes?.(s); s.passo1s(); }
  return s;
};
const pares = (s: Simulacao, nivel: 'perda' | 'previsto') =>
  new Set(s.log.lista('stca').map(e => String(e.dados?.chave)).filter(c => c.endsWith(':' + nivel)).map(c => c.split(':')[1]));

describe('cenários prontos FO-01 a FO-06', () => {
  it('cada roteiro põe todas as aeronaves no ar, sem regenerar ninguém', () => {
    for (const r of ROTEIROS) {
      const s = rodar(r.id);
      expect(s.acomp!.aeronaves.size, r.id).toBe(r.itens.length);
    }
  });

  it('níveis dos itens "reta" seguem a semicircular pelo rumo magnético (ímpar < 180°)', () => {
    for (const r of ROTEIROS) for (const it of r.itens) if (it.k === 'reta')
      for (const n of [it.nivelFt, it.nivelFinalFt ?? it.nivelEmPFt ?? it.nivelFt]) expect((n / 1000) % 2 === 1, `${r.id} ${it.rumoM} ${n}`).toBe(it.rumoM < 180);
  });

  it('FO-01: sem ação, o par em conflito perde separação e os distratores não alertam', () => {
    const s = rodar('FO-01-1');
    expect([...pares(s, 'perda')]).toHaveLength(1);
    expect(pares(s, 'previsto').size).toBe(1);
  });

  it('FO-01: CF antes do alerta dá antecedência positiva; CF sem conflito é contado à parte', () => {
    const s = rodar('FO-01-1', 900, x => {
      if (x.tS !== 120) return;
      const [a, b, c] = x.trafegos.map(t => t.a.id);
      expect(executar(x, `${a} CF ${b}`, null, 'ACC-BS').ok).toBe(true);
      expect(executar(x, `CF ${c}`, a, 'ACC-BS').ok).toBe(true);
    });
    const m = metricasRoteiro(s)!;
    expect(m.conflitos).toHaveLength(1);
    expect(m.conflitos[0].antecedenciaS).toBeGreaterThan(60);
    expect(m.conflitosNaoMarcados).toBe(0);
    expect(m.marcacoesSemAlerta).toBe(1);
    expect(executar(s, 'CF ZZZ999', null, 'x').ok).toBe(false);
  });

  it('FO-02: chegadas convergentes perdem separação sem vetoração; vetorar gera milhas extras', () => {
    const s = rodar('FO-02-1');
    expect(pares(s, 'perda').size).toBeGreaterThan(0);
    expect(metricasRoteiro(s)!.milhasExtrasNm).toBeLessThan(1);
    const v = rodar('FO-02-1', 1800, x => { if (x.tS === 200) executar(x, `${x.trafegos[0].a.id} P360D`, null, 'APP-SP'); if (x.tS === 500) executar(x, `${x.trafegos[0].a.id} R`, null, 'APP-SP'); });
    const m = metricasRoteiro(v)!;
    expect(m.milhasExtrasNm).toBeGreaterThan(1);
    expect(m.instrucoes).toBe(2);
  });

  it('FO-03: os dois cruzamentos verticais perdem separação sem ação', () => {
    expect(pares(rodar('FO-03-1'), 'perda').size).toBe(2);
  });

  it('FO-04: 6 pousos, intervalos comparados com a esteira (pesado à frente exige mais)', () => {
    const m = metricasRoteiro(rodar('FO-04-1'))!;
    expect(m.pousos).toBe(6);
    expect(m.intervalos).toHaveLength(5);
    expect(m.intervalos.some(i => i.exigidoNm === 5)).toBe(true);
    expect(m.intervalosAbaixoDoExigido).toBeGreaterThan(0);
  });

  it('FO-05: espera instruída soma tempo de espera', () => {
    const s = rodar('FO-05-1', 600, x => { if (x.tS === 60) for (const t of x.trafegos.slice(0, 3)) executar(x, `${t.a.id} E ${t.rota[0].nome}`, null, 'APP-SP'); });
    const m = metricasRoteiro(s)!;
    expect(m.aeronavesEmEspera).toBe(3);
    expect(m.esperaTotalS).toBeGreaterThan(600);
  });

  it('FO-06: console ACC-CW parado → limite cruzado sem handoff fica registrado', () => {
    const s = rodar('FO-06-1');
    expect(metricasRoteiro(s)!.limiteSemHandoff).toBeGreaterThan(0);
    expect(s.cfg.operador).toBe('ACC-CW');
  });

  it('métricas saem no arquivo de evidências e a ficha as lê', () => {
    const s = rodar('FO-04-1', 300);
    const ev = lerEvidencias(JSON.stringify(evidencias(s)));
    expect(ev.fonte).toContain('FO-04-1');
    expect(ev.resumo?.some(([k]) => k.startsWith('Menor separação'))).toBe(true);
    expect(lerEvidencias(JSON.stringify(evidencias(new Simulacao({ n: 10 })))).resumo).toBeUndefined();
  });
});
