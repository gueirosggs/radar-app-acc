import { describe, it, expect } from 'vitest';
import { nref, efetivoOrgao } from '../core/efetivo';

describe('efetivo por movimento (MCA 100-26 + ICA 63-33)', () => {
  it('NRef: fórmula básica até 900 s e logarítmica acima, máximo 18', () => {
    expect(nref(900, 80)).toBeCloseTo(11.25, 6);          // exemplo do Anexo IV 5.4 b: 900/80 ≈ 11
    expect(nref(600, 80)).toBeCloseTo(7.5, 6);
    expect(nref(8160 + 840, 75)).toBeCloseTo(18, 6);       // log_8160(8160) = 1 → máximo
    expect(nref(1200, 75)).toBeGreaterThan(12); expect(nref(1200, 75)).toBeLessThan(18);
    expect(nref(900, 40)).toBeCloseTo(22.5, 6);            // Fb ≥ 18: vale a fórmula básica
  });
  it('controle + assistente por posição; supervisor e coordenador com 3+; chefe com 7+ operacionais', () => {
    for (const [o, ns] of [['APP-SP', 13], ['APP-RJ', 8], ['ACC-BS', 19], ['ACC-CW', 12]] as const) {
      const e = efetivoOrgao(o, ns);
      expect(e.controle).toBeGreaterThanOrEqual(1); expect(e.controle).toBeLessThanOrEqual(ns);
      expect(e.assistentes).toBe(e.controle);
      expect(e.supervisores).toBe(e.controle >= 3 ? 1 : 0);
      expect(e.chefes).toBe(e.npo + e.supervisores >= 7 ? 1 : 0);
      expect(e.total).toBe(e.npo + e.supervisores + e.chefes);
    }
  });
  it('limita ao número de setores (saturado) e garante 1 posição', () => {
    const e = efetivoOrgao('APP-SP', 2); expect(e.controle).toBe(2); expect(e.saturado).toBe(true);
    expect(efetivoOrgao('ACC-CW', 10, 10).controle).toBe(1);
    expect(efetivoOrgao('ACC-CW', 0).controle).toBe(0);
  });
});
