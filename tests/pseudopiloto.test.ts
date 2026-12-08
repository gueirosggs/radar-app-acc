/** Estação do pseudopiloto, modo A (core/pseudopiloto.ts) e razão de curva por exercício. */
import { describe, expect, it } from 'vitest';
import { Simulacao } from '../core/cenario';
import { AERONAVES_POR_PILOTO, Distribuidor, EXCEDENTE, montarEstado, receberComando } from '../core/pseudopiloto';
import { razaoCurvaPadrao } from '../core/atmosfera';

const ids = (n: number) => Array.from({ length: n }, (_, k) => `SIM${100 + k}`);

describe('distribuição pelas posições', () => {
  it('no máximo 6 por posição; o resto fica excedente', () => {
    const d = new Distribuidor(2), m = d.atualizar(ids(15));
    for (const p of d.posicoes) expect([...m.values()].filter(v => v === p).length).toBe(AERONAVES_POR_PILOTO);
    expect([...m.values()].filter(v => v === EXCEDENTE).length).toBe(3);
  });
  it('estável: quem fica na frequência mantém a posição; vaga liberada recebe o excedente', () => {
    const d = new Distribuidor(1), a = d.atualizar(ids(7));
    expect(a.get('SIM106')).toBe(EXCEDENTE);
    const b = d.atualizar(ids(7).filter(i => i !== 'SIM100'));
    for (const i of ids(6).slice(1)) expect(b.get(i)).toBe(a.get(i));
    expect(b.get('SIM106')).toBe('P1');
  });
  it('equilibra a carga entre posições', () => {
    const m = new Distribuidor(3).atualizar(ids(9));
    for (const p of ['P1', 'P2', 'P3']) expect([...m.values()].filter(v => v === p).length).toBe(3);
  });
});

describe('estado e comandos', () => {
  const preparar = () => {
    const s = new Simulacao({ n: 60, seed: 7, operador: 'APP-SP' }), d = new Distribuidor(2);
    return { s, d, e: montarEstado(s, d) };
  };
  it('só aeronaves na frequência do console', () => {
    const { s, e } = preparar();
    expect(e.itens.length).toBeGreaterThan(0);
    for (const i of e.itens) expect(s.trafegos.find(t => t.a.id === i.id)!.ho.comunicacao).toBe('APP-SP');
  });
  it('sem console escolhido, lista vazia', () => {
    const s = new Simulacao({ n: 30, seed: 7 });
    expect(montarEstado(s, new Distribuidor()).itens).toEqual([]);
  });
  it('posição comanda a própria aeronave (autor PP-<posição>) e é recusada na do colega', () => {
    const { s, e } = preparar(), minha = e.itens.find(i => i.posicao === 'P1')!, outra = e.itens.find(i => i.posicao === 'P2');
    const r = receberComando(s, e, { tipo: 'comando', posicao: 'P1', texto: 'N060', selecionada: minha.id, n: 1 });
    expect(r).toMatchObject({ tipo: 'resposta', ok: true, n: 1 });
    expect(s.log.lista('instrucao').at(-1)!.dados).toMatchObject({ id: minha.id, por: 'PP-P1' });
    if (outra) expect(receberComando(s, e, { tipo: 'comando', posicao: 'P1', texto: `${outra.id} N060`, selecionada: null, n: 2 })).toMatchObject({ ok: false });
    expect(receberComando(s, e, { tipo: 'comando', posicao: 'P1', texto: 'ZZZ999 N060', selecionada: null, n: 3 })).toMatchObject({ ok: false });
  });
});

describe('razão de curva por exercício', () => {
  it('padrão ATM002: 3°/s até 14.000 ft, 1,5°/s acima; raio ≈ 0,5% da TAS', () => {
    expect(razaoCurvaPadrao(14000)).toBe(3); expect(razaoCurvaPadrao(14100)).toBe(1.5);
    const r = 180 / 3600 / (3 * Math.PI / 180);   // NM, a 180 kt
    expect(r).toBeCloseTo(180 * 0.005, 0);
  });
  it('o cenário aplica o modo escolhido', () => {
    const s = new Simulacao({ n: 20, seed: 3, curva: 'padrao' }); s.passo1s();
    for (const t of s.trafegos) expect(t.a.razaoCurvaGrausS).toBe(t.a.altFt <= 14000 ? 3 : 1.5);
  });
});
