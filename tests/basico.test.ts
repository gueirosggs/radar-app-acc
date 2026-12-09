/**
 * Bloco básico ATM002 (training/basico.ts): limiares do curso nas bordas, itens reproduzíveis,
 * evidência no formato da ficha e A5 em passos igual ao A5 em lote.
 */
import { describe, expect, it } from 'vitest';
import {
  BASICO, corrigir, evidenciasBasico, gerarItens, nivelAngulo, nivelCurva, nivelDistancia, nivelEto, nivelVelocidade, resumir,
} from '../training/basico';
import { CONFIG_A5_PADRAO, iniciarA5, instruirA5, passoA5, procedimentoReferencia, resultadoA5, simularA5, terminouA5 } from '../training/a5_rosa';
import { lerEvidencias } from '../training/fichas';
import { distancia } from '../core/geo';

describe('limiares ATM002 (docs/atm002_atm015.md §3.1)', () => {
  it('proa/rumo: < 5 N1, 5–10 N2, ≥ 10 N3', () => {
    expect([4.9, 5, 9.9, 10, -12].map(nivelAngulo)).toEqual(['N1', 'N2', 'N2', 'N3', 'N3']);
  });
  it('distância: faixas diferentes até 15 NM e acima', () => {
    expect([nivelDistancia(10, 1.9), nivelDistancia(10, 2), nivelDistancia(10, 4)]).toEqual(['N1', 'N2', 'N3']);
    expect([nivelDistancia(15, 2.5), nivelDistancia(16, 2.5), nivelDistancia(30, 5.9), nivelDistancia(30, -6)]).toEqual(['N2', 'N1', 'N2', 'N3']);
  });
  it('velocidade: ≤ 10% N1, ≤ 20% N2, > 20% N3', () => {
    expect([nivelVelocidade(300, 30), nivelVelocidade(300, 60), nivelVelocidade(300, -61)]).toEqual(['N1', 'N2', 'N3']);
  });
  it('ETO: 2–3 min fica N2 com aviso de faixa ausente no manual', () => {
    expect(nivelEto(0.9)).toEqual({ nivel: 'N1', semFaixa: false });
    expect(nivelEto(1.5)).toEqual({ nivel: 'N2', semFaixa: false });
    expect(nivelEto(2.5)).toEqual({ nivel: 'N2', semFaixa: true });
    expect(nivelEto(-3)).toEqual({ nivel: 'N3', semFaixa: false });
  });
  it('ângulo de curva: < 30 N1, até 45 N2, > 45 N3', () => {
    expect([29, 30, 45, 46].map(nivelCurva)).toEqual(['N1', 'N2', 'N2', 'N3']);
  });
});

describe('itens', () => {
  it('mesma semente gera os mesmos itens; outra semente, outros', () => {
    const a = gerarItens('proa', 5, 7), b = gerarItens('proa', 5, 7), c = gerarItens('proa', 5, 8);
    expect(a).toEqual(b); expect(a).not.toEqual(c);
  });
  it('alvos e fixos dentro da tela; distância alterna faixas ≤ 15 e > 15 NM', () => {
    for (const t of ['proa', 'distancia', 'rumo', 'velocidade', 'eto', 'mapa'] as const)
      for (const it of gerarItens(t, 12, 3))
        for (const p of [...it.alvos, ...it.fixos]) expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(BASICO.raioTelaNm);
    const d = gerarItens('distancia', 6, 3);
    d.forEach((it, i) => expect(it.real <= 15).toBe(i % 2 === 0));
    for (const it of d) expect(distancia(it.alvos[0].x, it.alvos[0].y, it.alvos[1].x, it.alvos[1].y)).toBeCloseTo(it.real, 6);
  });
  it('ETO: valor real = distância / velocidade', () => {
    for (const it of gerarItens('eto', 5, 2)) {
      const a = it.alvos[0], f = it.fixos[0];
      expect(it.real).toBeCloseTo(distancia(a.x, a.y, f.x, f.y) / a.gsKt * 60, 6);
    }
  });
  it('correção de proa pelo menor ângulo (355 × 002 = 7°)', () => {
    const it = { ...gerarItens('proa', 1, 1)[0], real: 2 };
    const r = corrigir(it, 355);
    expect(Math.abs(r.erro)).toBe(7); expect(r.nivel).toBe('N2');
  });
});

describe('resumo e evidência', () => {
  it('4 ou mais N3 marca objetivo não atingido (indicativo) e a ficha lê o arquivo', () => {
    const its = gerarItens('velocidade', 5, 4);
    const rs = its.map((it, k) => corrigir(it, k < 4 ? it.real * 1.5 : it.real));
    const s = resumir(rs);
    expect(s.n3Total).toBe(4); expect(s.objetivoNaoAtingidoIndicativo).toBe(true);
    const ev = lerEvidencias(JSON.stringify(evidenciasBasico(rs, 120, 4)));
    expect(ev.contagem.velocidade_N3).toBe(4);
    expect(ev.resumo?.some(([k]) => k === 'N3 na sessão')).toBe(true);
  });
});

describe('A5 em passos (tela interativa) = A5 em lote', () => {
  it('mesmas instruções dão o mesmo resultado', () => {
    const cfg = { ...CONFIG_A5_PADRAO, n: 4 as const, distanciaNm: 50 };
    const lote = simularA5(cfg, () => procedimentoReferencia(30, 50));
    const e = iniciarA5(cfg);
    for (const a of e.ac) instruirA5(a, { tipo: 'curva', graus: 30 });
    const limite = (3 * 50 / 250) * 3600;
    while (!terminouA5(e) && e.passos < limite) {
      passoA5(e);
      for (const a of e.ac) if (a.instrucoesRecebidas === 1 && a.voadaNm >= 50) instruirA5(a, { tipo: 'direto_gate' });
    }
    const r = resultadoA5(e);
    expect(r.noGate).toBe(lote.noGate);
    expect(r.separacaoMinimaNm).toBeCloseTo(lote.separacaoMinimaNm, 6);
    expect(r.totalInstrucoes).toBe(lote.totalInstrucoes);
  });
});
