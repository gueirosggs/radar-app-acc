import { describe, it, expect } from 'vitest';
import { lerCsv, mapearColunas, lerDataHora, perfilDemanda, simultaneas } from '../core/demanda';
import { Simulacao } from '../core/cenario';

// Arquivo FICTÍCIO no formato provável do VRA (nomes de coluna a conferir no dicionário de dados da ANAC).
// Empresas e números são inventados; o importador não os lê.
const CAB = '"Sigla ICAO Empresa Aérea";"Número Voo";"Modelo Equipamento";"Sigla ICAO Aeroporto Origem";"Descrição Aeroporto Origem";"Partida Prevista";"Partida Real";"Sigla ICAO Aeroporto Destino";"Descrição Aeroporto Destino";"Chegada Prevista";"Chegada Real";"Situação Voo"';
// 07/12/2026 e 14/12/2026 são segundas-feiras
function linha(eq: string, or: string, de: string, pP: string, cP: string, sit = 'REALIZADO', pR = '', cR = '') {
  return `"XXX";"1";"${eq}";"${or}";"Aeroporto; com ponto e vírgula";"${pP}";"${pR}";"${de}";"Nome";"${cP}";"${cR}";"${sit}"`;
}
const CSV = [CAB,
  linha('A320', 'SBPA', 'SBGR', '07/12/2026 08:30', '07/12/2026 10:15'),             // chegada SBGR na janela
  linha('B738', 'SBSV', 'SBGR', '07/12/2026 08:00', '07/12/2026 11:40'),             // chegada SBGR na janela
  linha('E195', 'SBCF', 'SBKP', '14/12/2026 09:30', '14/12/2026 10:30'),             // chegada SBKP, outra segunda
  linha('A320', 'SBSP', 'SBRJ', '07/12/2026 10:00', '07/12/2026 11:00'),             // ponte SP→RJ
  linha('A320', 'SBRJ', 'SBSP', '14/12/2026 11:00', '14/12/2026 12:00'),             // ponte RJ→SP
  linha('B738', 'SBGR', 'SBRF', '07/12/2026 10:30', '07/12/2026 13:30'),             // partida SBGR
  linha('A320', 'SBPA', 'SBGR', '07/12/2026 08:30', '07/12/2026 10:20', 'CANCELADO'), // cancelado
  linha('A320', 'SBPA', 'SBGR', '08/12/2026 08:30', '08/12/2026 10:20'),             // terça: fora
  linha('A320', 'SBPA', 'SBGR', '07/12/2026 11:30', '07/12/2026 13:20'),             // fora da faixa
  linha('XYZ9', 'SBBR', 'SBGL', '07/12/2026 09:00', '07/12/2026 10:45'),             // tipo desconhecido
  linha('B738', 'SBPA', 'SBGR', '07/12/2026 08:30', '07/12/2026 12:30', 'REALIZADO', '', '07/12/2026 11:50'), // real na janela, previsto fora
].join('\r\n');

describe('importador de demanda (VRA/SIROS)', () => {
  it('lê CSV com ; dentro de aspas e BOM', () => {
    const l = lerCsv('﻿' + CSV);
    expect(l[0][0]).toBe('Sigla ICAO Empresa Aérea');
    expect(l[1][4]).toBe('Aeroporto; com ponto e vírgula');
    expect(l.every(x => x.length === 12)).toBe(true);
  });

  it('acha as colunas por apelido sem pegar as descritivas nem as reais no lugar das previstas', () => {
    const m = mapearColunas(lerCsv(CSV)[0]);
    expect(m).toMatchObject({ origem: 3, destino: 7, partidaPrev: 5, partidaReal: 6, chegadaPrev: 9, chegadaReal: 10, equipamento: 2, situacao: 11 });
  });

  it('converte data e hora com o fuso do arquivo', () => {
    expect(new Date(lerDataHora('07/12/2026 07:00', -3)!).toISOString()).toBe('2026-12-07T10:00:00.000Z');
    expect(new Date(lerDataHora('2026-12-07T10:00:00', 0)!).toISOString()).toBe('2026-12-07T10:00:00.000Z');
    expect(lerDataHora('', 0)).toBeNull();
  });

  it('monta taxas por hora (média por dia), ponte, partidas e mistura, sem indicativos', () => {
    const p = perfilDemanda(CSV, { fonte: 'teste fictício' });
    expect(p.dias).toBe(2);
    // SBGR: 3 chegadas (2 previstas + 1 pelo horário real) / 2 dias / 2 h = 0,75
    expect(p.chegadasH).toEqual({ SBGL: 0.25, SBGR: 0.75, SBKP: 0.25 });
    expect(p.ponteH).toEqual({ 'SBRJ-SBSP': 0.25, 'SBSP-SBRJ': 0.25 });
    expect(p.partidasH).toEqual({ SBGR: 0.25 });
    expect(p.contagem.cancelados).toBe(1);
    expect(p.contagem.tipoDesconhecido).toBe(1);
    expect(p.tipos.reduce((s, t) => s + t.p, 0)).toBeCloseTo(100, 0);
    expect(p.tipos[0]).toMatchObject({ tipo: 'A320', est: 'M' });
    expect(JSON.stringify(p)).not.toMatch(/XXX|Número/);
    expect(p.avisos.some(a => a.includes('XYZ9'))).toBe(true);
  });

  it('erro claro quando faltam colunas', () => {
    expect(() => perfilDemanda('a;b\n1;2')).toThrow(/Colunas não encontradas: origem, destino/);
  });

  it('Lei de Little: 20/h com 15 min na rota → 5 simultâneas', () => {
    expect(simultaneas(20, 900)).toBe(5);
    expect(simultaneas(0.2, 900)).toBe(1);
    expect(simultaneas(0, 900)).toBe(0);
  });

  it('cenário com demanda: chegadas por aeródromo seguem a taxa e a mistura vem do arquivo', () => {
    const d = perfilDemanda(CSV);
    d.chegadasH = { SBGR: 24, SBKP: 4 }; d.ponteH = { 'SBSP-SBRJ': 4 };
    d.tipos = [{ tipo: 'B738', est: 'M', p: 100 }];
    const sim = new Simulacao({ n: 20, seed: 3, demanda: d });
    const ch = (ic: string) => sim.trafegos.filter(t => t.fluxo === 'chegada' && t.destino === ic).length;
    expect(ch('SBGR')).toBeGreaterThan(ch('SBKP'));
    expect(ch('SBSP')).toBe(0);
    expect(sim.trafegos.filter(t => t.fluxo === 'sobrevoo').length).toBe(8);
    expect(sim.trafegos.every(t => t.a.tipo === 'B738')).toBe(true);
    expect(sim.trafegos.every(t => /^(SIM|TRN|EXR|CRX)\d+$/.test(t.a.id))).toBe(true);
    expect(sim.log.lista().some(e => e.texto.includes('Demanda importada'))).toBe(true);
  });
});

describe('declinação magnética 22° W', () => {
  it('converte nos dois sentidos e a proa instruída é magnética', async () => {
    const { paraMagnetico, paraVerdadeiro } = await import('../core/geo');
    expect(paraMagnetico(0)).toBe(22); expect(paraVerdadeiro(10)).toBe(348);
    const s = new Simulacao({ n: 6, seed: 4 }), a = s.trafegos[0].a;
    const r = s.instruir(a.id, 'proa', 360);
    expect(r.texto).toMatch(/proa 360 magnética/);
    expect(a.proaAlvo).toBe(338);
    // declinação configurável (0 = tudo verdadeiro)
    const z = new Simulacao({ n: 6, seed: 4, declinacaoW: 0 }); z.instruir(z.trafegos[0].a.id, 'proa', 90);
    expect(z.trafegos[0].a.proaAlvo).toBe(90);
  });
});
