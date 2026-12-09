import { describe, it, expect } from 'vitest';
import { composicao, rendicao, classeOrgao, pessoalOrgao } from '../core/efetivo';

describe('pessoal com fadiga (ICA 63-33)', () => {
  it('APP-SP no pico: 13 × 2 + 3 supervisores (+ chefe)', () => {
    const c = composicao(13);
    expect([c.controle, c.assistentes, c.supervisores, c.chefe, c.npo]).toEqual([13, 13, 3, 1, 30]);
  });
  it('rendição: classe 1/2 → 2 h + 30 min (×1,25); classe 3/4 → 3 h + 15 min', () => {
    expect(rendicao(26, 1)).toBe(33); expect(rendicao(4, 2)).toBe(5); expect(rendicao(12, 3)).toBe(13);
  });
  it('classe pelo movimento anual (Tab. 1)', () => {
    expect(classeOrgao('APP-SP', 702648)).toBe(1); expect(classeOrgao('APP-RJ', 298128)).toBe(2);
    expect(classeOrgao('APP-X', 90000)).toBe(4); expect(classeOrgao('ACC-X', 150000)).toBe(3);
  });
  it('efetivo APP-SP: NMH, EB e EO, e todas as regras de sequência atendidas', () => {
    const p = pessoalOrgao('APP-SP', 13);
    expect(p.picoControle).toBe(13); expect(p.turnos[0].comp.npo).toBe(30); expect(p.turnos[0].sala).toBe(37);
    expect(p.turnos[2].pcrcc).toBe(true);
    expect(p.eoRendicao).toBeGreaterThan(p.eo);
    for (const v of p.verificacoes) expect(v.ok, v.regra).toBe(true);
  });
});

describe('sequência dos turnos', () => {
  it('T → M → N viola o descanso de 8 h com a passagem de serviço', async () => {
    const { verificarCiclo, pessoalOrgao } = await import('../core/efetivo');
    const p = pessoalOrgao('APP-SP', 13), m = new Map(p.turnos.map(t => [t.id, t]));
    const v = verificarCiclo(['T', 'M', 'N', 'F', 'F'], m, 1, 100).find(x => x.regra === 'Não trabalho após o turno')!;
    expect(v.ok).toBe(false);
    const w = verificarCiclo(['M', 'M', 'M', 'M', 'M', 'M', 'M', 'F'], m, 1, 100).find(x => x.regra.startsWith('Dias consecutivos'))!;
    expect(w.ok).toBe(false);
  });
});

describe('regiões do órgão', () => {
  it('ACC-BS com 3 regiões: 3 supervisores no pico; ACC-CW com 2', async () => {
    const { pessoalOrgao, composicao } = await import('../core/efetivo');
    expect(pessoalOrgao('ACC-BS', 28).turnos[0].comp.supervisores).toBe(3);
    expect(pessoalOrgao('ACC-CW', 18).turnos[0].comp.supervisores).toBe(2);
    expect(composicao(2, 3, false).supervisores).toBe(1);
    expect(composicao(13).supervisores).toBe(3);
  });
});
