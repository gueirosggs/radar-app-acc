/**
 * Funções do órgão, F1c (core/supervisor.ts): coordenação pelo MOP de cada órgão (regiões fixas; o supervisor agrupa e
 * desagrupa), arquivo privado das regiões, LRO com origem, avisos no LRO e conferência do Chefe de Equipe.
 * As regiões do arquivo privado aqui são inventadas (as do MOP não vão ao repositório).
 */
import { describe, it, expect } from 'vitest';
import {
  CODIGOS_DE_ACAO, CODIGOS_LRO, ConfigCoordenacao, LRO, REGRA_COORD_MOP, centroide, conferePrivado, coordenacaoDoOrgao, faixaCoordenadores,
  lerArquivoCoordenacao, regioesGenericas, txtFaixa, type DefCoordenacao,
} from '../core/supervisor';
import { ESPACOS } from '../core/cenario';

const e = ESPACOS.find(x => x.id === 'aip-vigente')!;
const setoresDo = (o: string) => e.consoles.filter(x => x.split(' ')[0] === o);
const centro = (s: string) => centroide(e.volumes.filter(v => v.props.orgao === s).flatMap(v => v.aneis));
const SP = setoresDo('APP-SP'), RJ = setoresDo('APP-RJ');
/** Arquivo privado de exemplo (regiões inventadas, não as do MOP). */
const exemplo = (regioes: { nome: string; setores: string[] }[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ orgaos: [{ orgao: 'APP-SP', fonte: 'MOP de exemplo, item X', regioes, ...extra }] });
const AB = [{ nome: 'Oeste', setores: SP.slice(0, 6) }, { nome: 'Leste', setores: SP.slice(6, 10) }, { nome: 'Centro', setores: SP.slice(10) }];

describe('faixa de coordenadores (MOP do APP-SP 4.4.3: 1 para cada 3 a 5; MOP do APP-RJ 6.4.7: 1, 2 acima de 6)', () => {
  const p = { tipo: 'proporcao' as const, min: 3, max: 5 }, l = { tipo: 'limiar' as const, acimaDe: 6 };
  it('proporção: de ceil(n/5) a floor(n/3), presa às regiões; abaixo de 3, uma posição só', () => {
    expect([0, 2, 3, 5, 6, 8, 9, 10, 11, 13, 15].map(n => txtFaixa(faixaCoordenadores(p, n, 9)))).toEqual(['1', '1', '1', '1', '2', '2', '2 a 3', '2 a 3', '3', '3 a 4', '3 a 5']);
    expect(faixaCoordenadores(p, 13, 3)).toEqual({ min: 3, max: 3 });
    expect(faixaCoordenadores(p, 13, 1)).toEqual({ min: 1, max: 1 });
  });
  it('limiar: 1 abaixo de 6, 1 ou 2 em 6, 2 acima; nunca mais que as regiões', () => {
    expect([1, 5, 6, 7, 13].map(n => txtFaixa(faixaCoordenadores(l, n, 2)))).toEqual(['1', '1', '1 a 2', '2', '2']);
    expect(faixaCoordenadores(l, 7, 1)).toEqual({ min: 1, max: 1 });
  });
});

describe('arquivo privado das regiões (privado/coordenacao.json, fora do Git e do artefato)', () => {
  it('aceita a forma certa, com regra e funcional opcionais', () => {
    const r = lerArquivoCoordenacao(exemplo(AB, { regra: { tipo: 'limiar', acimaDe: 4 } }));
    expect(r.erros).toEqual([]);
    expect(r.entradas).toEqual([{ orgao: 'APP-SP', fonte: 'MOP de exemplo, item X', regioes: AB, funcional: false, regra: { tipo: 'limiar', acimaDe: 4 } }]);
  });
  it('recusa o que não serve, com o motivo; o órgão bom passa mesmo com outro ruim', () => {
    const motivo = (t: string) => lerArquivoCoordenacao(t).erros[0] ?? '';
    expect(motivo('{')).toMatch(/não é JSON/);
    expect(motivo('{"orgaos": []}')).toMatch(/falta a lista/);
    expect(motivo(JSON.stringify({ orgaos: [{ orgao: 'Fulano', regioes: AB }] }))).toMatch(/nome do órgão inválido/);
    expect(motivo(exemplo([{ nome: '<b>x</b>', setores: SP.slice(0, 2) }]))).toMatch(/nome de região inválido/);
    expect(motivo(exemplo([{ nome: 'Norte', setores: ['APP-RJ 01'] }]))).toMatch(/setores do APP-SP/);
    expect(motivo(exemplo([{ nome: 'Norte', setores: SP.slice(0, 2) }, { nome: 'Norte', setores: SP.slice(2) }]))).toMatch(/repetida/);
    expect(motivo(exemplo(AB, { regra: { tipo: 'proporcao', min: 5, max: 3 } }))).toMatch(/regra/);
    expect(motivo('x'.repeat(200_001))).toMatch(/maior que/);
    const dois = lerArquivoCoordenacao(JSON.stringify({ orgaos: [{ orgao: 'APP-SP', regioes: AB }, { orgao: 'APP-RJ', regioes: [] }] }));
    expect(dois.entradas.map(x => x.orgao)).toEqual(['APP-SP']);
    expect(dois.erros).toEqual(['APP-RJ: "regioes" deve ter de 1 a 12 regiões']);
    expect(dois.entradas[0].fonte).toBe('arquivo privado do órgão');
  });
  it('confere com o espaço aéreo: setor que não existe, setor sem região, setor em duas regiões', () => {
    const ent = (regioes: typeof AB, funcional = false) => ({ orgao: 'APP-SP', fonte: 'x', regioes, funcional, regra: null });
    expect(conferePrivado(ent(AB), SP)).toBeNull();
    expect(conferePrivado(ent([{ nome: 'A', setores: [...SP, 'APP-SP 14'] }]), SP)).toMatch(/não existem neste espaço aéreo \(ex\.: APP-SP 14\)/);
    expect(conferePrivado(ent(AB.slice(0, 2)), SP)).toMatch(/3 setor\(es\) do órgão fora de qualquer região/);
    expect(conferePrivado(ent([...AB, { nome: 'B', setores: [SP[0]] }]), SP)).toMatch(/mais de uma região/);
    expect(conferePrivado(ent([{ nome: 'Chegada', setores: SP }, { nome: 'Saída', setores: SP }], true), SP)).toBeNull();
  });
});

describe('coordenação de cada órgão: MOP do órgão, arquivo privado ou genérica', () => {
  it('APP-SP sem arquivo: regra do MOP (3 a 5) e regiões geométricas fixas sobre os 13 setores (5, 4 e 4)', () => {
    const d = coordenacaoDoOrgao('APP-SP', SP, centro);
    expect(d.regra).toEqual({ tipo: 'proporcao', min: 3, max: 5 });
    expect(d.fonteRegra).toBe(REGRA_COORD_MOP['APP-SP'].fonte);
    expect(d.regioes.map(r => r.setores.length)).toEqual([5, 4, 4]);
    expect(d.regioes.flatMap(r => r.setores).sort()).toEqual([...SP].sort());
    expect([d.privado, d.funcional, d.avisoPrivado]).toEqual([false, false, null]);
  });
  it('APP-SP com arquivo que confere: regiões do arquivo; que não confere: genérica e o motivo', () => {
    const ok = coordenacaoDoOrgao('APP-SP', SP, centro, lerArquivoCoordenacao(exemplo(AB)).entradas);
    expect([ok.privado, ok.regioes.map(r => r.nome), ok.fonteRegioes]).toEqual([true, ['Oeste', 'Leste', 'Centro'], 'MOP de exemplo, item X (arquivo privado)']);
    expect(ok.regra).toEqual(REGRA_COORD_MOP['APP-SP'].regra);
    const ruim = coordenacaoDoOrgao('APP-SP', SP, centro, lerArquivoCoordenacao(exemplo(AB.slice(0, 2))).entradas);
    expect([ruim.privado, ruim.regioes.length]).toEqual([false, 3]);
    expect(ruim.avisoPrivado).toMatch(/não serve a este espaço aéreo: 3 setor/);
    // em outro espaço aéreo (variante TMA-SP 2000) o mesmo arquivo não serve: genérica
    const v = ESPACOS.find(x => x.id === 'tma-sp-2000')!, sp2000 = v.consoles.filter(x => x.startsWith('APP-SP'));
    expect(coordenacaoDoOrgao('APP-SP', sp2000, centro, lerArquivoCoordenacao(exemplo(AB)).entradas).privado).toBe(false);
  });
  it('APP-RJ: Chegada e Saída, funcionais (todos os setores nas duas), limiar de 6 posições; ACC: genérica', () => {
    const rj = coordenacaoDoOrgao('APP-RJ', RJ, centro);
    expect([rj.funcional, rj.regra, rj.regioes.map(r => [r.nome, r.setores.length])]).toEqual([true, { tipo: 'limiar', acimaDe: 6 }, [['Chegada', 7], ['Saída', 7]]]);
    const bs = coordenacaoDoOrgao('ACC-BS', setoresDo('ACC-BS'), centro);
    expect([bs.regra.tipo, bs.regioes.length, bs.fonteRegra]).toEqual(['proporcao', 4, expect.stringMatching(/^genérica/)]);
    expect(regioesGenericas(['ACC-BS 01'], centro)).toEqual([{ nome: 'Órgão inteiro', setores: ['ACC-BS 01'] }]);
  });
});

describe('posições de coordenador: o supervisor agrupa e desagrupa; o sistema recomenda', () => {
  const um = (xs: string[]) => xs.map(x => [x]);
  const sp = (): DefCoordenacao => coordenacaoDoOrgao('APP-SP', SP, centro, lerArquivoCoordenacao(exemplo(AB)).entradas);
  it('início: o mínimo da faixa, juntando as posições com menos consoles', () => {
    expect(new ConfigCoordenacao([sp()], () => um(SP)).grupos('APP-SP')).toEqual([['Oeste'], ['Leste'], ['Centro']]);
    // 7 consoles: 2 coordenadores; Leste (1 console) e Centro (1) juntam, Oeste (5) fica
    expect(new ConfigCoordenacao([sp()], () => [...um(SP.slice(0, 4)), SP.slice(4, 6), SP.slice(6, 10), SP.slice(10)]).grupos('APP-SP')).toEqual([['Oeste'], ['Leste', 'Centro']]);
    expect(new ConfigCoordenacao([sp()], () => [SP]).grupos('APP-SP')).toEqual([['Oeste', 'Leste', 'Centro']]);
    const rj = coordenacaoDoOrgao('APP-RJ', RJ, centro);
    expect(new ConfigCoordenacao([rj], () => um(RJ)).grupos('APP-RJ')).toEqual([['Chegada'], ['Saída']]);
    expect(new ConfigCoordenacao([rj], () => um(RJ.slice(0, 6))).grupos('APP-RJ')).toEqual([['Chegada', 'Saída']]);
  });
  it('agrupar e desagrupar: validações, ordem da definição e setores de cada posição', () => {
    const c = new ConfigCoordenacao([sp()], () => um(SP));
    expect(c.agrupar('APP-SP', 'Oeste', 'Fulano').ok).toBe(false);
    expect(c.desagrupar('APP-SP', 'Oeste')).toMatchObject({ ok: false, texto: 'Oeste já tem coordenador próprio' });
    expect(c.agrupar('APP-SP', 'Centro', 'Oeste')).toMatchObject({ ok: true, grupo: ['Oeste', 'Centro'] });
    expect(c.grupos('APP-SP')).toEqual([['Oeste', 'Centro'], ['Leste']]);
    expect(c.agrupar('APP-SP', 'Oeste', 'Centro')).toMatchObject({ ok: false, texto: 'Oeste e Centro já têm o mesmo coordenador' });
    expect(c.setoresDe('APP-SP', ['Oeste', 'Centro'])).toEqual([...SP.slice(0, 6), ...SP.slice(10)]);
    expect(c.desagrupar('APP-SP', 'Oeste')).toMatchObject({ ok: true });
    expect(c.grupos('APP-SP')).toEqual([['Oeste'], ['Leste'], ['Centro']]);
  });
  it('recomendação: desagrupar quando faltam coordenadores, agrupar quando sobram; nada dentro da faixa', () => {
    const c = new ConfigCoordenacao([sp()], () => um(SP));
    expect(c.avaliar('APP-SP', um(SP))).toMatchObject({ nPos: 13, faixa: { min: 3, max: 3 }, atual: 3, acao: null, recomendacao: null });
    c.agrupar('APP-SP', 'Leste', 'Centro');
    expect(c.avaliar('APP-SP', um(SP)).recomendacao).toMatch(/^Desagrupar a coordenação do APP-SP: 13 posições de controle ativas pedem 3 coordenador\(es\), 1 para cada 3 a 5 \(MOP do APP-SP 2026\/01, 4\.4\.3\); há 2$/);
    expect(c.avaliar('APP-SP', um(SP.slice(0, 5)))).toMatchObject({ acao: 'agrupar' });
    expect(c.avaliar('APP-SP', um(SP.slice(0, 2))).recomendacao).toMatch(/menos de 3 posições de controle ativas \(2\) o MOP não prevê coordenador/);
    const rj = new ConfigCoordenacao([coordenacaoDoOrgao('APP-RJ', RJ, centro)], () => um(RJ.slice(0, 3)));
    expect(rj.avaliar('APP-RJ', um(RJ)).recomendacao).toBe('Desagrupar a coordenação do APP-RJ: mais de 6 posições de controle ativas (7) — Coordenador Chegada e Coordenador Saída (MOP do APP-RJ 2026/01, 6.4.7)');
    rj.desagrupar('APP-RJ', 'Saída');
    expect(rj.avaliar('APP-RJ', um(RJ.slice(0, 6))).acao).toBeNull();
    expect(rj.avaliar('APP-RJ', um(RJ.slice(0, 5))).recomendacao).toMatch(/^Pode agrupar a coordenação do APP-RJ: menos de 6/);
  });
});

describe('LRO: origem, avisos e coordenação, conferência do Chefe de Equipe', () => {
  const locais = () => ['APP-SP', ...SP];
  it('códigos: os de ação existem na lista e ficam fora do registro manual (tela)', () => {
    expect(Object.keys(CODIGOS_LRO)).toHaveLength(24);
    expect(CODIGOS_DE_ACAO.every(c => CODIGOS_LRO[c])).toBe(true);
  });
  it('origem no CSV; local pode ser console "A + B" de setores conhecidos', () => {
    const l = new LRO(locais);
    expect(l.registrar(60, 'AVN', 'APP-SP 01 + APP-SP 02', 'as1', 'assistente')).toMatchObject({ ok: true });
    expect(l.registrar(61, 'PAB', 'APP-SP 01 + APP-SP 99', 'CO1', 'coordenador').ok).toBe(false);
    expect(l.registrar(62, 'CIE', 'APP-SP 01 + APP-SP 02', 'SUP1')).toMatchObject({ ok: true });
    l.auto(63, 'SPR', 'APP-SP 03 + APP-SP 04');
    expect(l.csv().split('\n').slice(1).map(x => x.split(';').filter((_, i) => [2, 4, 5, 6].includes(i)).join(' '))).toEqual([
      'AVN APP-SP 01 + APP-SP 02 AS1 assistente', 'CIE APP-SP 01 + APP-SP 02 SUP1 supervisor', 'SPR APP-SP 03 + APP-SP 04 AUTO sistema']);
  });
  it('coordenação: AGR/DGR com a opção adotada no local; código da escala; órgão conhecido', () => {
    const l = new LRO(locais);
    expect(l.registrarCoordenacao(10, 'AGR', 'APP-SP', ['Leste', 'Centro'], 'sup1', 'supervisor')).toMatchObject({ ok: true });
    expect(l.registrarCoordenacao(20, 'DGR', 'APP-SP', ['Centro'], 'Fulano', 'supervisor').ok).toBe(false);
    expect(l.registrarCoordenacao(20, 'DGR', 'APP-RJ', ['Saída'], 'SUP1', 'supervisor').ok).toBe(false);
    expect(l.registros.map(r => [r.codigo, r.orgao, r.local, r.operador, r.origem])).toEqual([['AGR', 'APP-SP', 'APP-SP Leste/Centro', 'SUP1', 'supervisor']]);
  });
  it('conferência: CNF cobre os anteriores do órgão; nada novo, recusa; nome, recusa', () => {
    const l = new LRO(() => ['APP-SP', 'APP-RJ', ...SP, ...RJ]);
    expect(l.conferir(5, 'APP-SP', 'CH1').ok).toBe(false);                 // LRO vazio
    l.registrar(10, 'RAD', 'APP-SP 01', 'SUP1'); l.registrar(11, 'VHF', 'APP-RJ 01', 'SUP2'); l.auto(12, 'VRM', 'APP-SP 02');
    expect(l.conferir(20, 'APP-SP', 'Fulano').ok).toBe(false);
    expect(l.conferir(20, 'APP-SP', 'ch1')).toMatchObject({ ok: true, texto: 'LRO do APP-SP conferido: 2 registro(s)' });
    expect(l.registros.at(-1)).toMatchObject({ codigo: 'CNF', local: 'APP-SP', operador: 'CH1', origem: 'chefe de equipe', auto: false });
    expect([l.ultimaConferencia('APP-SP'), l.ultimaConferencia('APP-RJ')]).toEqual([3, -1]);
    expect(l.conferir(30, 'APP-SP', 'CH1').ok).toBe(false);                // nada novo desde a última
    l.registrar(40, 'MET', 'APP-SP', 'CH1', 'chefe de equipe');            // campo próprio do chefe
    expect(l.conferir(41, 'APP-SP', 'CH1')).toMatchObject({ ok: true, texto: 'LRO do APP-SP conferido: 1 registro(s)' });
  });
});
