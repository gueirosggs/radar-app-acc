import { describe, it, expect } from 'vitest';
import { MODELOS, novoRegistro, codigoValido, registrarIntervencao, avaliar, conceito, lerEvidencias, paraCsv, rendimentoAnexoC } from '../training/fichas';
import { evidencias, TIPO_EVIDENCIAS } from '../assessment/evidencias';
import { Simulacao } from '../core/cenario';
import catalogo from '../training/exercicios_catalogo.json';

const m = (id: string) => MODELOS.find(x => x.id === id)!;

describe('fichas eletrônicas', () => {
  it('códigos: aceita AL-023/INS07, recusa nome, CPF, SARAM e e-mail', () => {
    expect(codigoValido('AL-023')).toBe(true);
    expect(codigoValido('INS07')).toBe(true);
    for (const c of ['JOAO SILVA', '12345678901', '123.456.789-01', '1234567', 'a@b.com', 'al-023', 'X']) expect(codigoValido(c)).toBe(false);
  });

  it('escala A–E: Σ(valor × peso) ÷ Σ(7 × peso), não observado fora da conta; conceitos da Sistemática 2022', () => {
    const mo = m('pratica-integrada'), r = novoRegistro(mo);
    r.respostas.consciencia_situacional.nivel = 'A';
    r.respostas.separacao_conflitos = { nivel: 'C', obs: '', peso: 3 };
    r.respostas.comunicacao.nivel = 'NO';
    const v = avaliar(mo, r);
    expect(v.percentual).toBe(Math.round(1000 * (7 + 15) / (7 + 21)) / 10);   // 78,6
    expect(v.conceito).toBe('Regular');
    expect(v.naoObservados).toBe(1);
    expect([conceito(90), conceito(89.9), conceito(70), conceito(69.9)]).toEqual(['Ótimo', 'Bom', 'Regular', 'Insuficiente']);
  });

  it('escala N: sem nota; 4 N3 marca objetivo não atingido (indicativo)', () => {
    const mo = m('atm002-vetoracao'), r = novoRegistro(mo);
    for (const id of ['proa', 'vel', 'eto']) r.respostas[id].nivel = 'N3';
    expect(avaliar(mo, r)).toMatchObject({ percentual: null, n3: 3, objetivoNaoAtingido: false });
    r.respostas.curva.nivel = 'N3';
    expect(avaliar(mo, r).objetivoNaoAtingido).toBe(true);
  });

  it('intervenções com tempo do cronômetro e taxa por hora', () => {
    const mo = m('acompanhamento'), r = novoRegistro(mo);
    r.acumuladoS = 1800;
    registrarIntervencao(r, 'correcao', 'separacao_conflitos');
    registrarIntervencao(r, 'boa_pratica', null);
    const v = avaliar(mo, r);
    expect(r.intervencoes[0].tS).toBe(1800);
    expect(v.intervencoesPorHora).toBe(4);
    expect(v.porCompetencia.separacao_conflitos.intervencoes).toBe(1);
  });

  it('evidências do simulador: export e import, sem indicativos', () => {
    const sim = new Simulacao({ n: 10, seed: 2, operador: 'APP-SP' });
    sim.instruir(sim.trafegos[0].a.id, 'nivel', 9000);
    for (let i = 0; i < 120; i++) sim.passo1s();
    const e = evidencias(sim), txt = JSON.stringify(e);
    expect(e.tipo).toBe(TIPO_EVIDENCIAS);
    expect(e.contagem.instrucao).toBe(1);
    expect(txt).not.toMatch(/(SIM|TRN|EXR|CRX)\d/);
    expect(lerEvidencias(txt).duracaoS).toBe(120);
    expect(() => lerEvidencias('{"a":1}')).toThrow();
  });

  it('CSV traz itens e intervenções, só com códigos', () => {
    const mo = m('acompanhamento'), r = novoRegistro(mo, { codigoAluno: 'AL-001', exercicio: 'FO-02' });
    registrarIntervencao(r, 'sugestao', 'comunicacao', 'fraseologia "padrão"');
    const csv = paraCsv(mo, r).trim().split('\r\n');
    expect(csv.length).toBe(1 + 10 + 1);
    expect(csv.at(-1)).toContain('"fraseologia ""padrão"""');
  });

  it('modelos válidos: escalas existem e exercícios do catálogo são selecionáveis', () => {
    for (const mo of MODELOS) expect(mo.itens.length).toBeGreaterThan(0);
    expect((catalogo as { exercicios: unknown[] }).exercicios.length).toBeGreaterThanOrEqual(37);
  });
});

describe('Anexo C da CIRCEA 100-51 (PAELS)', () => {
  const m = MODELOS.find(x => x.id === 'paels-anexo-c')!;
  it('tem as 11 áreas (A–K) e 48 itens', () => {
    expect(new Set(m.itens.map(i => i.area)).size).toBe(11);
    expect(m.itens.length).toBe(48);
    expect(m.fonte).toMatch(/CIRCEA 100-51.*conferir edição vigente/);
  });
  it('rendimento = (4·O + 2·B + R) ÷ N + 6', () => {
    expect(rendimentoAnexoC(10, 0, 0, 10)).toBe(10);
    expect(rendimentoAnexoC(0, 10, 0, 10)).toBe(8);
    expect(rendimentoAnexoC(0, 0, 10, 10)).toBe(7);
    expect(rendimentoAnexoC(0, 0, 0, 10)).toBe(6);
    expect(rendimentoAnexoC(2, 1, 1, 4)).toBe(8.75);
    expect(rendimentoAnexoC(0, 0, 0, 0)).toBeNull();
  });
  it('avaliar: NA fora da conta; NS marca NC', () => {
    const r = novoRegistro(m);
    r.respostas.A1.nivel = 'O'; r.respostas.A2.nivel = 'B'; r.respostas.A3.nivel = 'NA'; r.respostas.B1.nivel = 'R';
    let v = avaliar(m, r);
    expect(v.obr).toMatchObject({ O: 1, B: 1, R: 1, NS: 0, NA: 1, avaliados: 3, rendimento: 8.33, nc: false });
    expect(v.percentual).toBeNull();
    r.respostas.B2.nivel = 'NS'; v = avaliar(m, r);
    expect(v.obr).toMatchObject({ avaliados: 4, rendimento: 7.75, nc: true });
  });
});
