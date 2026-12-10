/** Posição supervisor, F1 (core/supervisor.ts): capacidade (MCA 100-26), alerta, configuração de setores, recomendação e LRO. */
import { describe, it, expect } from 'vitest';
import tabelas from '../data/capacidade_setor.json';
import { capacidadePorT, capacidadeSetor, capacidadeConsole, nivelAlerta, ConfiguracaoSetores, MonitorCarga, LRO, CODIGOS_LRO, OPERADOR_OK, PARAM_SUPERVISOR, rotuloConsole, AlertasLRO, orgaoDoLocal, type TipoSetor } from '../core/supervisor';
import { Simulacao } from '../core/cenario';

describe('capacidade: NRef e NPico pelo T (MCA 100-26, Anexo IV, Tab. 17–19)', () => {
  it('pares da tabela, com T fora da tabela preso nas pontas', () => {
    expect(capacidadePorT('ACC', 20)).toEqual({ nref: 15, npico: 19 });
    expect(capacidadePorT('ACC', 10)).toEqual({ nref: 8, npico: 10 });
    expect(capacidadePorT('ACC', 200)).toEqual({ nref: 18, npico: 25 });
    expect(capacidadePorT('ACC', 1)).toEqual({ nref: 2, npico: 3 });
    expect(capacidadePorT('APP', 10)).toEqual({ nref: 8, npico: 9 });
    expect(capacidadePorT('APP', 30)).toEqual({ nref: 11, npico: 14 });
    expect(capacidadePorT('APP_FINAL', 10)).toEqual({ nref: 6, npico: 8 });
  });
  it('transcrição coerente: NRef e NPico não diminuem com o T, NPico ≥ NRef, intervalos contínuos', () => {
    for (const tipo of ['ACC', 'APP', 'APP_FINAL'] as TipoSetor[]) {
      const tab = (tabelas as unknown as Record<string, number[][]>)[tipo];
      tab.forEach((l, k) => {
        expect(l[3]).toBeGreaterThanOrEqual(l[2]);
        if (k) { expect(l[0]).toBe(tab[k - 1][1] + 1); expect(l[2]).toBeGreaterThanOrEqual(tab[k - 1][2]); expect(l[3]).toBeGreaterThanOrEqual(tab[k - 1][3]); }
      });
    }
  });
  it('setor pelo tipo (T estimado: APP 10 min, ACC 20 min); agrupamento = menor NRef e menor NPico', () => {
    expect(capacidadeSetor('APP-SP 05')).toEqual({ nref: 8, npico: 9 });
    expect(capacidadeSetor('ACC-BS 04')).toEqual({ nref: 15, npico: 19 });
    expect(capacidadeConsole(['ACC-BS 04', 'APP-SP 05'])).toEqual({ nref: 8, npico: 9 });
  });
});

describe('nível de alerta (vermelho acima do NRef)', () => {
  it('verde, amarelo (no limite ou previsão acima) e vermelho (agora acima)', () => {
    expect(nivelAlerta(9, 9, 8)).toBe('vermelho');
    expect(nivelAlerta(8, 8, 8)).toBe('amarelo');     // no NRef: ainda não acima
    expect(nivelAlerta(7, 7, 8)).toBe('amarelo');     // a 1 do NRef (margem)
    expect(nivelAlerta(6, 7, 8)).toBe('verde');
    expect(nivelAlerta(6, 9, 8)).toBe('amarelo');     // vai passar do NRef no horizonte
  });
});

describe('configuração de setores', () => {
  const area = ['APP-SP 01', 'APP-SP 02', 'APP-SP 03', 'ACC-CW 01', 'ACC-CW 02'];
  const particao = (c: ConfiguracaoSetores) => expect(c.consoles.flat().sort()).toEqual([...area].sort());
  it('começa com um console por órgão; o do aluno fica como está e travado', () => {
    const c = new ConfiguracaoSetores(area, ['APP-SP 01']);
    expect(c.consoles).toEqual([['APP-SP 01'], ['APP-SP 02', 'APP-SP 03'], ['ACC-CW 01', 'ACC-CW 02']]);
    expect(c.abrir('APP-SP 01').ok).toBe(false);
    expect(c.agrupar('APP-SP 02', 'APP-SP 01').ok).toBe(false);
  });
  it('abrir e agrupar mantêm cada setor em exatamente um console; recusas explicam', () => {
    const c = new ConfiguracaoSetores(area);
    expect(c.abrir('APP-SP 02').ok).toBe(true); particao(c);
    expect(c.consoleDe('APP-SP 02')).toEqual(['APP-SP 02']);
    expect(c.abrir('APP-SP 02')).toMatchObject({ ok: false });             // já aberto
    expect(c.agrupar('APP-SP 02', 'ACC-CW 01')).toMatchObject({ ok: false }); // órgãos diferentes
    expect(c.agrupar('APP-SP 02', 'APP-SP 03').ok).toBe(true); particao(c);
    expect(c.consoleDe('APP-SP 02')).toEqual(c.consoleDe('APP-SP 01'));
    expect(c.abrir('XYZ 9').ok).toBe(false);
  });
});

describe('monitor de carga: recomendação e regra dos 19 min', () => {
  const area = ['APP-SP 01', 'APP-SP 02', 'APP-SP 03'];
  const prev = (vals: Record<string, number>) => new Map(Object.entries(vals).map(([s, v]) => [s, new Array(PARAM_SUPERVISOR.horizonteMin).fill(v)]));
  it('console agrupado acima do NRef → abrir o setor de maior carga; verde sem recomendação', () => {
    const cfg = new ConfiguracaoSetores(area), m = new MonitorCarga();
    const [c] = m.avaliar(0, cfg, new Map([['APP-SP 01', 2], ['APP-SP 02', 5], ['APP-SP 03', 3]]), prev({ 'APP-SP 01': 2, 'APP-SP 02': 5, 'APP-SP 03': 3 }));
    expect(c).toMatchObject({ nAgora: 10, nref: 8, npico: 9, nivel: 'vermelho', abrir: 'APP-SP 02', acimaNPico: true, saturacao: true });
    expect(c.recomendacao).toContain('Abrir APP-SP 02');
    const [v] = new MonitorCarga().avaliar(0, cfg, new Map([['APP-SP 01', 2]]), prev({ 'APP-SP 01': 2 }));
    expect(v).toMatchObject({ nivel: 'verde', recomendacao: null, abrir: null });
  });
  it('previsão acima do NRef: amarelo com o minuto em que passa', () => {
    const cfg = new ConfiguracaoSetores(area), pv = new Map([['APP-SP 01', [3, 4, 5, 9, 9, ...new Array(15).fill(9)]]]);
    const [c] = new MonitorCarga().avaliar(0, cfg, new Map([['APP-SP 01', 3]]), pv);
    expect(c).toMatchObject({ nivel: 'amarelo', minutosAteNRef: 4, prevMax: 9, abrir: 'APP-SP 01' });
  });
  it('saturação só depois de mais de 19 min acima do NRef na hora (sem passar do NPico); composição nova recomeça', () => {
    const cfg = new ConfiguracaoSetores(['APP-SP 01']), m = new MonitorCarga(), ag = new Map([['APP-SP 01', 9]]);   // NRef 8 < 9 ≤ NPico 9
    let c = m.avaliar(0, cfg, ag, new Map())[0];
    for (let k = 1; k <= 19; k++) c = m.avaliar(k * 60, cfg, ag, new Map())[0];
    expect(c.acimaNRefMin).toBe(20); expect(c.saturacao).toBe(true);
    const m2 = new MonitorCarga(); let d = m2.avaliar(0, cfg, ag, new Map())[0];
    for (let k = 1; k <= 18; k++) d = m2.avaliar(k * 60, cfg, ag, new Map())[0];
    expect(d.acimaNRefMin).toBe(19); expect(d.saturacao).toBe(false);
    expect(d.recomendacao).toContain('medidas ATFM');   // setor sozinho: não há como abrir mais
  });
});

describe('LRO só com códigos', () => {
  it('recusa nome, código e local desconhecidos; aceita código da escala', () => {
    const l = new LRO(() => ['APP-SP 01']);
    expect(OPERADOR_OK.test('FULANO')).toBe(false);
    expect(l.registrar(10, 'RAD', 'APP-SP 01', 'Fulano').ok).toBe(false);
    expect(l.registrar(10, 'XXX', 'APP-SP 01', 'C07').ok).toBe(false);
    expect(l.registrar(10, 'RAD', 'Sala 3', 'C07').ok).toBe(false);
    expect(l.registrar(3725, 'RAD', 'APP-SP 01', 'c07').ok).toBe(true);
    l.auto(3800, 'VRM', 'APP-SP 01');
    expect(l.csv().split('\n')).toEqual(['T+;orgao;codigo;descricao;local;operador;origem', `01:02:05;APP-SP;RAD;${CODIGOS_LRO.RAD};APP-SP 01;C07;supervisor`, `01:03:20;APP-SP;VRM;${CODIGOS_LRO.VRM};APP-SP 01;AUTO;sistema`]);
  });
  it('cada órgão com o seu LRO (ICA 63-33, 1.3.43): filtro e CSV por órgão', () => {
    const l = new LRO(() => ['APP-SP', 'APP-SP 01', 'ACC-BS', 'ACC-BS 05']);
    expect(l.registrar(60, 'RAD', 'APP-SP', 'SUP1').ok).toBe(true);
    expect(l.registrar(70, 'VHF', 'ACC-BS 05', 'SUP2').ok).toBe(true);
    l.auto(80, 'VRM', 'APP-SP 01 + APP-SP 02');
    expect(l.doOrgao(['APP-SP']).map(r => r.codigo)).toEqual(['RAD', 'VRM']);
    expect(l.csv(['ACC-BS']).split('\n')).toEqual(['T+;orgao;codigo;descricao;local;operador;origem', `00:01:10;ACC-BS;VHF;${CODIGOS_LRO.VHF};ACC-BS 05;SUP2;supervisor`]);
    expect(orgaoDoLocal('APP-SP 05 + APP-RJ 01')).toBe('APP-SP/APP-RJ');
  });
});

describe('previsão de carga por setor (Simulacao.previsaoSetores)', () => {
  it('uma contagem por minuto; nunca mais aeronaves que as do cenário; quem termina a rota sai da conta', () => {
    const s = new Simulacao({ n: 60, seed: 7, espaco: 'aip-vigente' });
    for (let k = 0; k < 120; k++) s.passo1s();
    const p = s.previsaoSetores(20);
    const porMin = Array.from({ length: 20 }, (_, k) => [...p.values()].reduce((t, v) => t + v[k], 0));
    for (const v of p.values()) expect(v).toHaveLength(20);
    for (const n of porMin) expect(n).toBeLessThanOrEqual(s.trafegos.length);
    expect(porMin[0]).toBeGreaterThan(0);
    expect(porMin[19]).toBeLessThanOrEqual(porMin[0] + 5);   // sem entradas novas na previsão
  });
});

describe('F1: rótulo, saturação do momento e LRO automático com histerese', () => {
  it('rótulo curto do console', () => {
    expect(rotuloConsole(['APP-SP 01'])).toBe('APP-SP 01');
    expect(rotuloConsole(['APP-SP 01', 'APP-SP 02', 'APP-SP 03'])).toBe('APP-SP 01+02+03');
    expect(rotuloConsole(Array.from({ length: 13 }, (_, k) => `APP-SP ${String(k + 1).padStart(2, '0')}`))).toBe('APP-SP (13 setores)');
  });
  it('saturação é do momento: a carga volta ao verde, a saturação acaba (os minutos da hora continuam contados)', () => {
    const cfg = new ConfiguracaoSetores(['APP-SP 01']), m = new MonitorCarga();
    for (let k = 0; k <= 20; k++) m.avaliar(k * 60, cfg, new Map([['APP-SP 01', 9]]), new Map());
    const c = m.avaliar(21 * 60, cfg, new Map([['APP-SP 01', 3]]), new Map())[0];
    expect(c).toMatchObject({ nivel: 'verde', saturacao: false, acimaNRefMin: 21 });
  });
  it('VRM ao entrar no vermelho, SAT uma vez, NRM após 1 min até o NRef; oscilação não repete', () => {
    const cfg = new ConfiguracaoSetores(['APP-SP 01']), m = new MonitorCarga(), al = new AlertasLRO(), l = new LRO(() => ['APP-SP 01']);
    // NRef 8, NPico 9: vermelho, saturação, volta (amarelo), vermelho de novo em 30 s, volta e fica 60 s, vermelho
    const seq: [number, number][] = [[0, 9], [60, 10], [120, 8], [150, 9], [210, 8], [270, 8], [330, 9]];
    for (const [t, n] of seq) al.avaliar(t, m.avaliar(t, cfg, new Map([['APP-SP 01', n]]), new Map()), l);
    expect(l.registros.map(r => `${r.tS}${r.codigo}`)).toEqual(['0VRM', '60SAT', '270NRM', '330VRM']);
    expect(l.registros.every(r => r.auto && r.operador === 'AUTO' && r.local === 'APP-SP 01')).toBe(true);
  });
  it('abrir setor: o console que fica herda o alerta (sem VRM repetido); o setor aberto começa do zero', () => {
    const area = ['APP-SP 01', 'APP-SP 02', 'APP-SP 03'], ag = new Map([['APP-SP 01', 5], ['APP-SP 02', 5], ['APP-SP 03', 1]]);
    const cfg = new ConfiguracaoSetores(area), m = new MonitorCarga(), al = new AlertasLRO(), l = new LRO(() => area);
    al.avaliar(0, m.avaliar(0, cfg, ag, new Map()), l);   // 11 > NPico 9: VRM e SAT
    cfg.abrir('APP-SP 03');                                // fica 01+02 com 10 > NRef 8: segue o mesmo alerta
    al.avaliar(10, m.avaliar(10, cfg, ag, new Map()), l);
    expect(l.registros.map(r => r.codigo)).toEqual(['VRM', 'SAT']);
    cfg.abrir('APP-SP 02');                                // 01 com 5 e 02 com 5: 01 herda e normaliza em 60 s; 02 sem alerta
    for (const t of [20, 80]) al.avaliar(t, m.avaliar(t, cfg, ag, new Map()), l);
    expect(l.registros.map(r => `${r.tS}${r.codigo} ${r.local}`)).toEqual(['0VRM APP-SP 01 + APP-SP 02 + APP-SP 03', '0SAT APP-SP 01 + APP-SP 02 + APP-SP 03', '80NRM APP-SP 01']);
  });
});
