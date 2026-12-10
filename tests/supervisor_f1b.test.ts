/**
 * Funções do órgão, F1b (core/supervisor.ts): regiões de coordenação (1 coordenador para cada 3 a 5 posições, MOP do
 * APP-SP 4.4.3), avisos e propostas ao supervisor, tráfego relacionado do assistente e previsão por aeronave.
 */
import { describe, it, expect } from 'vitest';
import {
  CaixaAvisos, ConfiguracaoSetores, LRO, MonitorCarga, RegioesLRO, centroide, coordenadoresPrevistos, nomeConsole, regioesCoordenacao, transicoesConsole,
  type CargaConsole,
} from '../core/supervisor';
import { ESPACOS, Simulacao } from '../core/cenario';

const rad = (g: number) => g * Math.PI / 180;
/** Carga de um console com n aeronaves agora (NRef/NPico de APP), pelo monitor real. */
function carga(setores: string[], n: number): CargaConsole {
  return new MonitorCarga().avaliar(0, new ConfiguracaoSetores(setores), new Map([[setores[0], n]]), new Map())[0];
}

describe('coordenadores previstos (MOP do APP-SP, 4.4.3: 1 para cada 3 a 5 posições ativas)', () => {
  it('nenhum abaixo de 3 posições; depois, 1 para cada até 5', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10, 11, 13, 15, 16].map(coordenadoresPrevistos)).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3, 4]);
  });
});

describe('centroide dos anéis', () => {
  it('quadrado; dois anéis pesados pela área; anel sem área; nenhum anel', () => {
    const q = (x: number, y: number, l: number) => [{ x, y }, { x: x + l, y }, { x: x + l, y: y + l }, { x, y: y + l }];
    expect(centroide([q(0, 0, 2)])).toEqual({ x: 1, y: 1 });
    const c = centroide([q(0, 0, 2), q(10, 10, 1)])!;   // áreas 4 e 1: (4·1 + 1·10,5) / 5
    expect(c.x).toBeCloseTo(2.9, 9); expect(c.y).toBeCloseTo(2.9, 9);
    expect(centroide([[{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 4, y: 0 }]])).toEqual({ x: 2, y: 0 });
    expect(centroide([])).toBeNull();
  });
});

describe('regiões de coordenação', () => {
  it('até 5 posições: uma região, o órgão inteiro', () => {
    const cs = ['A 1', 'A 2', 'A 3', 'A 4', 'A 5'].map(x => [x]);
    expect(regioesCoordenacao(cs, () => ({ x: 0, y: 0 }))).toEqual([{ nome: 'Órgão inteiro', consoles: cs }]);
    expect(regioesCoordenacao([], () => null)).toEqual([]);
  });
  it('dois grupos separados por azimute: corta no maior vazio e nomeia pela direção', () => {
    const az: Record<string, number> = { N1: 350, N2: 0, N3: 10, S1: 170, S2: 180, S3: 190 };
    const r = regioesCoordenacao(Object.keys(az).map(x => [x]), x => ({ x: 10 * Math.sin(rad(az[x])), y: 10 * Math.cos(rad(az[x])) }));
    expect(r.map(x => [x.nome, x.consoles.flat().sort().join(',')])).toEqual([['Sul', 'S1,S2,S3'], ['Norte', 'N1,N2,N3']]);
  });
  it('APP-SP com os 13 setores abertos (geometria da AIP): 3 regiões de 5, 4 e 4, nomes distintos, cada console uma vez', () => {
    const e = ESPACOS.find(x => x.id === 'aip-vigente')!, setores = e.consoles.filter(x => x.startsWith('APP-SP '));
    const centro = (s: string) => centroide(e.volumes.filter(v => v.props.orgao === s).flatMap(v => v.aneis));
    expect(setores.length).toBe(13);
    const r = regioesCoordenacao(setores.map(x => [x]), centro);
    expect(r.map(x => x.consoles.length)).toEqual([5, 4, 4]);
    expect(new Set(r.map(x => x.nome)).size).toBe(3);
    expect(r.flatMap(x => x.consoles.flat()).sort()).toEqual([...setores].sort());
    // contíguas no azimute: cada região ocupa um arco sem setor de outra região no meio
    const cO = centroide(setores.map(centro).map(p => [p!]))!;
    const azS = (s: string) => { const p = centro(s)!; return (Math.atan2(p.x - cO.x, p.y - cO.y) * 180 / Math.PI + 360) % 360; };
    const ordem = [...setores].sort((a, b) => azS(a) - azS(b)), reg = (s: string) => r.findIndex(x => x.consoles.flat().includes(s));
    const trocas = ordem.filter((s, i) => reg(s) !== reg(ordem[(i + 1) % ordem.length])).length;
    expect(trocas).toBe(3);
  });
});

describe('regiões de coordenação no LRO (MOP do APP-SP, 4.4.4: o agrupamento sempre consta em LRO)', () => {
  it('primeira avaliação só guarda; menos regiões = AGR, mais = DGR; sem mudança, nada', () => {
    const l = new LRO(() => ['APP-SP', 'ACC-BS']), r = new RegioesLRO();
    r.avaliar(0, new Map([['APP-SP', 1], ['ACC-BS', 4]]), l);
    r.avaliar(60, new Map([['APP-SP', 3], ['ACC-BS', 4]]), l);
    r.avaliar(120, new Map([['APP-SP', 2], ['ACC-BS', 4]]), l);
    r.avaliar(180, new Map([['APP-SP', 2], ['ACC-BS', 4]]), l);
    expect(l.registros.map(x => `${x.tS} ${x.codigo} ${x.local} ${x.operador}`)).toEqual(['60 DGR APP-SP AUTO', '120 AGR APP-SP AUTO']);
    r.reiniciar(); r.avaliar(240, new Map([['APP-SP', 1]]), l);
    expect(l.registros).toHaveLength(2);
  });
});

describe('avisos e propostas ao supervisor (MOP do APP-RJ: o assistente e o coordenador informam; o supervisor decide)', () => {
  const grupo = ['APP-SP 01', 'APP-SP 02', 'APP-SP 03'];
  it('recusa nome, setor de fora e desagrupar console de um setor; um pendente por console e tipo', () => {
    const cx = new CaixaAvisos(), c = carga(grupo, 10), so = carga(['APP-SP 04'], 9);
    expect(cx.enviar(0, 'ASSIST', 'Fulano', c).ok).toBe(false);
    expect(cx.enviar(0, 'ASSIST', 'FULANO', c).ok).toBe(false);
    expect(cx.enviar(0, 'COORD', 'CO1', c, 'APP-SP 09').ok).toBe(false);
    expect(cx.enviar(0, 'ASSIST', 'AS1', so, 'APP-SP 04')).toMatchObject({ ok: false });
    expect(cx.enviar(5, 'ASSIST', 'as1', c)).toMatchObject({ ok: true });
    expect(cx.enviar(6, 'COORD', 'CO1', c).ok).toBe(false);               // já há aviso pendente desse console
    expect(cx.enviar(7, 'COORD', 'CO1', c, 'APP-SP 02').ok).toBe(true);    // proposta é outro tipo
    expect(cx.itens.map(a => [a.id, a.funcao, a.operador, a.orgao, a.console, a.nAgora, a.nref, a.abrir, a.estado])).toEqual([
      [1, 'ASSIST', 'AS1', 'APP-SP', nomeConsole(grupo), 10, 8, null, 'pendente'],
      [2, 'COORD', 'CO1', 'APP-SP', nomeConsole(grupo), 10, 8, 'APP-SP 02', 'pendente']]);
  });
  it('aviso só recebe ciente; proposta, aprovada ou recusada; uma resposta só; código da escala', () => {
    const cx = new CaixaAvisos(), c = carga(grupo, 10);
    cx.enviar(0, 'ASSIST', 'AS1', c); cx.enviar(1, 'COORD', 'CO1', c, 'APP-SP 01');
    expect(cx.responder(1, 2, 'SUP1', 'aprovada').ok).toBe(false);
    expect(cx.responder(2, 2, 'SUP1', 'ciente').ok).toBe(false);
    expect(cx.responder(1, 2, 'Fulano', 'ciente').ok).toBe(false);
    expect(cx.responder(1, 3, 'sup1', 'ciente')).toMatchObject({ ok: true });
    expect(cx.responder(1, 4, 'SUP1', 'ciente').ok).toBe(false);
    expect(cx.responder(2, 5, 'SUP1', 'recusada')).toMatchObject({ ok: true });
    expect(cx.responder(9, 5, 'SUP1', 'ciente').ok).toBe(false);
    expect(cx.itens.map(a => [a.estado, a.resposta])).toEqual([['ciente', { tS: 3, operador: 'SUP1' }], ['recusada', { tS: 5, operador: 'SUP1' }]]);
    expect(cx.enviar(6, 'ASSIST', 'AS1', c).ok).toBe(true);               // respondido não bloqueia aviso novo
  });
  it('configuração mudou: pendentes do console que sumiu ficam superados; outro órgão e respondidos ficam como estão', () => {
    const cx = new CaixaAvisos(), c = carga(grupo, 10), bs = carga(['ACC-BS 01', 'ACC-BS 02'], 16);
    cx.enviar(0, 'ASSIST', 'AS1', c); cx.enviar(0, 'COORD', 'CO1', c, 'APP-SP 03'); cx.enviar(0, 'ASSIST', 'AS2', bs);
    cx.responder(1, 1, 'SUP1', 'ciente');
    expect(cx.superar(10, new Set(['APP-SP 01 + APP-SP 02', 'APP-SP 03']), ['APP-SP'])).toBe(1);
    expect(cx.itens.map(a => a.estado)).toEqual(['ciente', 'superado', 'pendente']);
    expect(cx.itens[1].resposta).toEqual({ tS: 10, operador: 'AUTO' });
    expect(cx.doOrgao(['ACC-BS']).map(a => a.operador)).toEqual(['AS2']);
  });
});

describe('tráfego relacionado do console (assistente)', () => {
  it('primeira troca dentro ↔ fora no horizonte; passagem entre setores do mesmo console não conta', () => {
    const agora = new Map([['A', 'APP-SP 05'], ['B', 'APP-SP 01'], ['C', 'APP-SP 02'], ['D', ''], ['E', 'APP-SP 01']]);
    const donos = new Map<string, (string | null)[]>([
      ['A', ['APP-SP 05', 'APP-SP 01', 'APP-SP 01']],   // entra no 2º minuto
      ['B', ['APP-SP 01', null, null]],                  // sai (pouso ou fim) no 2º minuto
      ['C', ['APP-SP 01', 'APP-SP 01', 'APP-SP 02']],   // fica no console
      ['D', [null, null, null]],                          // fora o tempo todo
      ['E', ['APP-SP 04', 'APP-SP 01', 'APP-SP 04']],   // sai no 1º minuto (só a primeira troca)
    ]);
    expect(transicoesConsole(['APP-SP 01', 'APP-SP 02'], agora, donos)).toEqual([
      { id: 'E', min: 1, de: 'APP-SP 01', para: 'APP-SP 04', entrada: false },
      { id: 'A', min: 2, de: 'APP-SP 05', para: 'APP-SP 01', entrada: true },
      { id: 'B', min: 2, de: 'APP-SP 01', para: null, entrada: false }]);
  });
});

describe('previsão por aeronave (Simulacao.previsaoDonos) e por setor', () => {
  it('a contagem por setor é a soma dos donos; um vetor por aeronave do cenário', () => {
    const s = new Simulacao({ n: 60, seed: 7, espaco: 'aip-vigente' });
    for (let k = 0; k < 120; k++) s.passo1s();
    const donos = s.previsaoDonos(20), porSetor = s.previsaoSetores(20, 60, donos);
    expect(donos.size).toBe(s.trafegos.length);
    expect([...donos.values()].every(v => v.length === 20)).toBe(true);
    expect(porSetor).toEqual(s.previsaoSetores(20));
    for (let k = 0; k < 20; k++)
      expect([...porSetor.values()].reduce((t, v) => t + v[k], 0)).toBe([...donos.values()].filter(v => v[k] !== null).length);
  });
});
