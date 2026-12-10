import { describe, expect, it } from 'vitest';
import { Simulacao, GEOMETRIA_PMS, PISTAS_EM_USO, cabeceira, distancia, FIXOS } from '../core';
import { geometriaPms, proximaAutorizacao, PMS_PADRAO, type SituacaoPms } from '../core/pms';

describe('Point Merge de SBGR (AIC N 50/2024, 5)', () => {
  it('pernas equidistantes do merge point e merge point no prolongamento do eixo', () => {
    const t = cabeceira('SBGR', PISTAS_EM_USO.SBGR), g = geometriaPms('SBGR', t);
    for (const p of [...g.pernaA, ...g.pernaB]) expect(distancia(p.x, p.y, g.merge.x, g.merge.y)).toBeCloseTo(PMS_PADRAO.raioNm, 6);
    expect(distancia(t.x, t.y, g.merge.x, g.merge.y)).toBeCloseTo(PMS_PADRAO.mergeNm, 6);
    expect(g.pernaA[0].altFt - g.pernaB[0].altFt).toBe(1000);
    expect(new Set([...g.pernaA, ...g.pernaB].map(p => p.kt))).toEqual(new Set([250]));
    expect(g.merge.kt).toBe(230);
    expect(FIXOS.has(GEOMETRIA_PMS.merge.nome)).toBe(true);
  });

  it('chegada de SBGR passa pela perna e pelo merge point; desligado, não', () => {
    const com = new Simulacao({ n: 40, seed: 3, pms: true }), sem = new Simulacao({ n: 40, seed: 3, pms: false });
    const gr = (s: Simulacao) => s.trafegos.filter(t => t.fluxo === 'chegada' && t.destino === 'SBGR');
    expect(gr(com).length).toBeGreaterThan(0);
    for (const t of gr(com)) expect(t.rota.some(f => f.nome === GEOMETRIA_PMS.merge.nome)).toBe(true);
    for (const t of gr(sem)) expect(t.rota.some(f => f.nome === GEOMETRIA_PMS.merge.nome)).toBe(false);
    // outras chegadas não usam o PMS
    for (const t of com.trafegos.filter(t => t.fluxo === 'chegada' && t.destino !== 'SBGR')) expect(t.rota.some(f => f.nome === GEOMETRIA_PMS.merge.nome)).toBe(false);
  });

  it('sequenciador: espera o espaçamento à frente e respeita a ordem de entrada na perna', () => {
    const s = (id: string, estado: SituacaoPms['estado'], d: number, entrouS = 0, automatico = true): SituacaoPms => ({ id, estado, distMergeNm: d, entrouS, automatico });
    const R = PMS_PADRAO.raioNm, E = PMS_PADRAO.espacamentoNm;
    expect(proximaAutorizacao([s('A', 'perna', R, 10)])).toBe('A');
    expect(proximaAutorizacao([s('A', 'perna', R, 10), s('B', 'direto', R - E + 1)])).toBeNull();
    expect(proximaAutorizacao([s('A', 'perna', R, 10), s('B', 'direto', R - E)])).toBe('A');
    expect(proximaAutorizacao([s('A', 'perna', R, 20), s('C', 'perna', R, 5)])).toBe('C');
    // setor com humano: o sistema não autoriza
    expect(proximaAutorizacao([s('A', 'perna', R, 10, false)])).toBeNull();
  });

  it('"direto" ao merge point encurta a rota pela perna', () => {
    const sim = new Simulacao({ n: 40, seed: 3, pms: true, operador: 'APP-SP' });
    const tr = sim.trafegos.find(t => t.destino === 'SBGR' && t.fluxo === 'chegada')!;
    const iM = tr.rota.findIndex(f => f.nome === GEOMETRIA_PMS.merge.nome);
    expect(sim.instruir(tr.a.id, 'direto', GEOMETRIA_PMS.merge.nome).ok).toBe(true);
    expect(tr.i).toBe(iM);
  });
});
