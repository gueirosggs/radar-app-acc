import { describe, it, expect } from 'vitest';
import gradeJson from '../data/siros_grade.json';
import { gradeParaRoteiro, perfilDoDia, localParaUtc, utcParaLocal, type Grade } from '../core/grade';
import { Simulacao } from '../core/cenario';

const G = gradeJson as unknown as Grade;

describe('grade SIROS (ANAC) → cenário por lista', () => {
  it('perfil automático pelo dia local e conversão local ↔ UTC (UTC−3)', () => {
    expect(perfilDoDia('AUTO', new Date('2026-12-14T12:00:00Z'))).toBe('UTIL');   // segunda
    expect(perfilDoDia('AUTO', new Date('2026-12-19T12:00:00Z'))).toBe('SAB');
    expect(perfilDoDia('AUTO', new Date('2026-12-21T02:00:00Z'))).toBe('DOM');    // 23:00 local de domingo
    expect(localParaUtc(7 * 60)).toBe(10 * 60);
    expect(utcParaLocal(1 * 60)).toBe(22 * 60);
  });

  it('janela de pico (seg, 10–11 UTC): indicativos reais, únicos, nos quatro tipos de movimento', () => {
    const { roteiro, linhas } = gradeParaRoteiro(G, { perfil: 'UTIL', inicioMinUtc: 600, duracaoMin: 60 });
    const ids = roteiro.itens.map(i => i.ind!);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.some(i => /^(TAM|GLO|AZU)\d+$/.test(i))).toBe(true);
    const mov = new Set(linhas.map(l => l.mov));
    for (const m of ['ARR', 'DEP', 'PTE', 'SOB']) expect(mov.has(m as never)).toBe(true);
    expect(roteiro.itens.every(i => (i.entraS ?? 0) >= 0 && (i.entraS ?? 0) <= 3600)).toBe(true);
  });

  it('janela que atravessa a meia-noite UTC (23:30–00:30) entra inteira', () => {
    const { linhas } = gradeParaRoteiro(G, { perfil: 'UTIL', inicioMinUtc: 23 * 60 + 30, duracaoMin: 60 });
    expect(linhas.some(l => l.entraS < 1800)).toBe(true);
    expect(linhas.some(l => l.entraS > 1800)).toBe(true);
  });

  it('o motor põe no ar os indicativos da grade, sem fictícios', () => {
    const { roteiro } = gradeParaRoteiro(G, { perfil: 'UTIL', inicioMinUtc: 600, duracaoMin: 20 });
    const s = new Simulacao({ roteiro, seed: 1 });
    for (let k = 0; k < 20 * 60; k++) s.passo1s();
    const grade = new Set(roteiro.itens.map(i => i.ind));
    const vistos = [...s.acomp!.aeronaves.keys()];
    expect(vistos.length).toBe(roteiro.itens.length);
    expect(vistos.every(id => grade.has(id))).toBe(true);
  });
});
