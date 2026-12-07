/**
 * Teste de aceite A5 — Rosa dos ventos (módulo, seção 6). Obrigatório no CI.
 * Compara o motor (core/) com a tabela gerada pela referência oficial tests/ref/rosa_ref.py:
 * separação mínima ±0,3 NM e número de aeronaves no gate exato.
 */
import { describe, expect, it } from 'vitest';
import tabela from './ref/rosa_tabela_secao6.json';
import { CONFIG_A5_PADRAO, procedimentoReferencia, simularA5 } from '../training';
import { avaliarA5 } from '../assessment';

const TOL_NM = 0.3;

describe('A5 rosa dos ventos × referência oficial', () => {
  for (const c of tabela.cenarios)
    tabela.angulos.forEach((X, k) => {
      it(`${c.n} anv ${c.R} NM +${X}°`, () => {
        const r = simularA5({ ...CONFIG_A5_PADRAO, n: c.n as 4 | 8, distanciaNm: c.R },
          () => procedimentoReferencia(X, c.R));
        expect(Math.abs(r.separacaoMinimaNm - c.sep[k])).toBeLessThanOrEqual(TOL_NM);
        expect(r.noGate).toBe(c.gate);
      });
    });
});

describe('A5 regras de avaliação (seção 3)', () => {
  it('8 anv 30 NM +10°: passa no gate, mas há perda de separação (3,9 < 5 NM) → não é sucesso', () => {
    const r = simularA5({ ...CONFIG_A5_PADRAO, n: 8, distanciaNm: 30 }, () => procedimentoReferencia(10, 30));
    const a = avaliarA5(r, CONFIG_A5_PADRAO);
    expect(r.noGate).toBe(8);
    expect(a.perdaSeparacao).toBe(true);
    expect(a.sucesso).toBe(false);
  });
  it('procedimento de referência = 2 instruções por aeronave → ideal', () => {
    const r = simularA5({ ...CONFIG_A5_PADRAO, n: 4, distanciaNm: 50 }, () => procedimentoReferencia(30, 50));
    const a = avaliarA5(r, CONFIG_A5_PADRAO);
    expect(r.totalInstrucoes).toBe(8);
    expect(a.classificacaoInstrucoes).toBe('ideal');
    expect(a.sucesso).toBe(true);
  });
  it('sem instrução, todas convergem ao centro (separação ~0)', () => {
    const r = simularA5({ ...CONFIG_A5_PADRAO, n: 4, distanciaNm: 30 }, () => []);
    expect(r.separacaoMinimaNm).toBeLessThan(0.5);
  });
});
