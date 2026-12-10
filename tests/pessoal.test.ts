import { describe, it, expect } from 'vitest';
import { composicao, rendicao, classeOrgao, pessoalOrgao } from '../core/efetivo';

describe('pessoal com fadiga (ICA 63-33)', () => {
  it('APP-SP no pico (MOP): 13 controles, 10 assistentes (T9–T11 sem), 3 coordenadores, 2 supervisores, chefe', () => {
    const c = composicao(13, { pico: true, supervisoresPico: 2, semAssistente: 3, setoresOrgao: 13 });
    expect([c.controle, c.assistentes, c.coordenadores, c.supervisores, c.chefe, c.npo]).toEqual([13, 10, 3, 2, 1, 29]);
  });
  it('coordenador e supervisor só com 3+ posições controle; 1 coordenador por 3–5', () => {
    expect(composicao(2).coordenadores).toBe(0); expect(composicao(2).supervisores).toBe(0);
    expect(composicao(5).coordenadores).toBe(1); expect(composicao(6).coordenadores).toBe(2);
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
    expect(p.picoControle).toBe(13); expect(p.turnos[0].comp.npo).toBe(29);
    expect(p.turnos[0].ini).toBe(5.5); expect(p.turnos[2].pcrcc).toBe(true);
    expect(p.eoRendicao).toBeGreaterThan(p.eo);
    // turnos do MOP com M T N F F: 24,75 h a cada 5 dias × 6 ciclos (mês de 30 dias) = 148,5 h ≤ 150 h (classe 1)
    expect(p.verificacoes.find(v => v.regra === 'Horas/mês de um ATCO no ciclo')?.valor).toBe('148.5 h');
    expect(p.verificacoes.filter(v => v.fonte.startsWith('MOP')).length).toBe(3);
  });
});

describe('sequência dos turnos', () => {
  it('APP-SP: noite sobe ao mínimo do MOP (11 ATCO na sala, MOP 10.2.3)', () => {
    const p = pessoalOrgao('APP-SP', 13), n = p.turnos.find(t => t.id === 'N')!;
    expect(n.sala).toBeGreaterThanOrEqual(11);
    expect(n.ajusteMop).toBe(2);
    expect([n.comp.controle, n.comp.assistentes, n.comp.coordenadores, n.comp.supervisores]).toEqual([4, 3, 1, 1]);
    expect(p.verificacoes.filter(v => v.fonte.startsWith('MOP')).every(v => v.ok)).toBe(true);
  });
  it('T → M → N viola o descanso de 8 h com a passagem de serviço', async () => {
    const { verificarCiclo, pessoalOrgao } = await import('../core/efetivo');
    const p = pessoalOrgao('ACC-BS', 28), m = new Map(p.turnos.map(t => [t.id, t])); // turnos 06-14/14-22/22-06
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
    expect(composicao(4, { regioes: 3, pico: false }).supervisores).toBe(1);
    expect(pessoalOrgao('APP-RJ', 7).ciclo).toEqual(['M', 'T', 'P', 'F', 'F']);
  });
});
