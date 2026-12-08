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
    for (const r of ROTEIROS) for (const it of r.itens) if (it.k === 'reta' && it.nivelFt >= 14000)   // abaixo: vetorado na TMA
      for (const n of [it.nivelFt, it.nivelFinalFt ?? it.nivelEmPFt ?? it.nivelFt]) expect((n / 1000) % 2 === 1, `${r.id} ${it.rumoM} ${n}`).toBe(it.rumoM < 180);
  });

  it('progressão: FO-01 a FO-06 têm os passos 1, 2 e 3 (FO-06 tem também o passo 4, extensão do projeto)', () => {
    for (const fo of ['FO-01', 'FO-02', 'FO-03', 'FO-04', 'FO-05', 'FO-06'])
      expect(ROTEIROS.filter(r => r.fo === fo).map(r => r.passo), fo).toEqual(fo === 'FO-06' ? [1, 2, 3, 4] : [1, 2, 3]);
  });

  it('todo conflito do gabarito perde separação sem ação do aluno', () => {
    for (const r of ROTEIROS.filter(x => x.conflitos?.length)) {
      const s = rodar(r.id), perda = pares(s, 'perda');
      const id = new Map([...s.acomp!.aeronaves].map(([k, v]) => [v.item, k]));
      for (const [a, b] of r.conflitos!) expect(perda.has([id.get(a), id.get(b)].sort().join('-')), `${r.id} ${a}×${b}`).toBe(true);
      // FO-01: só os conflitos do gabarito; distratores não alertam
      if (r.fo === 'FO-01') { expect(perda.size, r.id).toBe(r.conflitos!.length); expect(pares(s, 'previsto').size, r.id).toBe(r.conflitos!.length); }
    }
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

  it('FO-04 passos 2 e 3: 9 e 12 pousos, todos os intervalos comparados com um mínimo', () => {
    for (const [id, n] of [['FO-04-2', 9], ['FO-04-3', 12]] as const) {
      const m = metricasRoteiro(rodar(id))!;
      expect(m.pousos, id).toBe(n);
      expect(m.intervalos.every(i => i.exigidoNm >= 3)).toBe(true);
    }
  });

  it('FO-05 passo 3: chegadas para SBSP e SBGR', () => {
    expect(new Set(roteiro('FO-05-3')!.itens.map(i => i.k === 'chegada' ? i.aero : '')).size).toBe(2);
  });

  it('FO-06 passo 3: pedido falado e atendido conta o tempo de resposta a partir da fala', () => {
    const s = rodar('FO-06-3', 900, x => {
      for (const p of x.pedidosAFalar()) if (x.tS === p.pedidoS + 10) x.pedidoFalado(p.n, 'PP-P1', `pedido ${p.n}`);
      const p = x.acomp!.pedidos.find(q => q.faladoS !== null && q.atendidoS === null && x.tS === q.faladoS + 30);
      if (p?.tipo === 'nivel') executar(x, `${p.id} N${p.nivelFt / 100}`, null, 'ACC-CW');
    });
    const m = metricasRoteiro(s)!;
    expect(m.pedidos).toBe(3);
    expect(m.pedidosFalados).toBe(3);
    expect(m.atrasoFalaMedioS).toBe(10);
    expect(m.pedidosAtendidos).toBeGreaterThanOrEqual(2);
    expect(m.respostaMediaS).toBe(30);
  });

  it('FO-06 passo 3: sem fala, o pedido fica pendente e não aparece ao controlador', () => {
    const s = rodar('FO-06-3', 900);
    const m = metricasRoteiro(s)!;
    expect(m.pedidos).toBe(3);
    expect(m.pedidosFalados).toBe(0);
    expect(s.log.lista('coordenacao').some(e => e.dados?.evidencia === 'pedido_piloto')).toBe(false);
  });

  it('FO-06 passo 4: desvio, direto e descida atendidos só por instrução compatível', () => {
    let errado = false;
    const s = rodar('FO-06-4', 900, x => {
      for (const p of x.pedidosAFalar()) if (x.tS === p.pedidoS + 5) x.pedidoFalado(p.n, 'PP-P1', `pedido ${p.n}`);
      for (const p of x.acomp!.pedidos) {
        if (p.faladoS === null || p.atendidoS !== null) continue;
        const ref = p.refFala ?? 0, mag = (v: number) => String(Math.round(((v % 360) + 360) % 360) || 360).padStart(3, '0');
        if (x.tS === p.faladoS + 10) {   // primeiro uma instrução incompatível: não atende
          if (p.tipo === 'desvio') executar(x, `${p.id} P${mag(ref - 30)}E`, null, 'ACC-CW');
          if (p.tipo === 'descida') executar(x, `${p.id} N${Math.round(ref / 100) + 10}`, null, 'ACC-CW');
          if (p.tipo === 'direto') executar(x, `${p.id} D GSP3`, null, 'ACC-CW');
          if (p.tipo !== 'nivel') errado = true;
        }
        if (x.tS === p.faladoS + 40) {
          if (p.tipo === 'desvio') executar(x, `${p.id} P${mag(ref + p.graus)}D`, null, 'ACC-CW');
          if (p.tipo === 'descida') executar(x, `${p.id} N${Math.round(ref / 100) - 40}`, null, 'ACC-CW');
          if (p.tipo === 'direto') executar(x, `${p.id} D ${p.fixo}`, null, 'ACC-CW');
        }
      }
    });
    expect(errado).toBe(true);
    const m = metricasRoteiro(s)!;
    expect(m.pedidos).toBe(5);
    expect(Object.keys(m.pedidosPorTipo).sort()).toEqual(['descida', 'desvio', 'direto', 'nivel']);
    for (const t of ['descida', 'desvio', 'direto']) expect(m.pedidosPorTipo[t]).toEqual({ falados: 1, atendidos: 1 });
    for (const p of s.acomp!.pedidos.filter(q => q.tipo !== 'nivel')) expect(p.atendidoS! - p.faladoS!).toBe(40);
    const ev = s.log.lista('coordenacao').filter(e => e.dados?.evidencia === 'pedido_piloto');
    expect(ev).toHaveLength(5);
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
