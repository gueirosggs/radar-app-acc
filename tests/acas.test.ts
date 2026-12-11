import { describe, it, expect } from 'vitest';
import { nivelSensibilidade, avisoPar } from '../core/acas';
import { novaAeronave } from '../core/sim';
import { Simulacao } from '../core/cenario';
import { roteiro, type Roteiro } from '../core/roteiro';
import { metricasRoteiro } from '../assessment/metricas_roteiro';

const anv = (id: string, x: number, y: number, altFt: number, proa: number, gsKt = 450) =>
  novaAeronave({ id, x, y, altFt, gsKt, proa, tipo: 'A320', esteira: 'M' });

describe('ACAS (TCAS II v7.1 simplificado)', () => {
  it('nível de sensibilidade pela altura e altitude (tabela 3, FAA 2011)', () => {
    expect(nivelSensibilidade(500, 3000).sl).toBe(2);
    expect(nivelSensibilidade(1500, 4000).tauRA).toBe(15);
    expect(nivelSensibilidade(30000, 35000)).toMatchObject({ sl: 7, tauTA: 48, tauRA: 35, zthrRA: 700 });
  });
  it('frontal no mesmo nível a 6 NM (900 kt de aproximação, ~24 s): RA; a 11 NM (~44 s): só TA; 1.000 ft nivelados: nada', () => {
    expect(avisoPar(anv('A', 0, 0, 35000, 90), anv('B', 6, 0, 35000, 270), 32000)?.aviso).toBe('RA');
    expect(avisoPar(anv('A', 0, 0, 35000, 90), anv('B', 11, 0, 35000, 270), 32000)?.aviso).toBe('TA');
    expect(avisoPar(anv('A', 0, 0, 35000, 90), anv('B', 6, 0, 36000, 270), 32000)).toBeNull();
    // intruso 300 ft acima → RA de descida
    expect(avisoPar(anv('A', 0, 0, 35000, 90), anv('B', 5, 0, 35300, 270), 32000)?.sentido).toBe('DESCER');
  });
});

describe('ocorrências e revisualização', () => {
  it('FO-01-1: o conflito montado gera RA, risco crítico (≤ 0,5 NM e ≤ 500 ft) e pacote com 2 min antes', () => {
    const r = roteiro('FO-01-1')!, s = new Simulacao({ roteiro: r, seed: 1 });
    for (let k = 0; k < r.duracaoS; k++) s.passo1s();
    s.ocorrencias.encerrar(s.tS);
    const o = s.ocorrencias.lista.find(x => x.aviso === 'RA')!;
    expect(o).toBeTruthy();
    expect(o.classificacao).toBe('risco crítico');
    expect(o.menor.hNm).toBeLessThanOrEqual(0.5);
    expect(o.quadros!.length).toBeGreaterThan(20);
    expect(o.quadros![0].tS).toBeLessThanOrEqual(o.inicioS - 100);
    expect(o.quadros!.some(q => q.p.some(p => p[0] === o.par[0]))).toBe(true);
    expect(s.log.lista('ocorrencia').some(e => /TCAS RA/.test(e.texto))).toBe(true);
  });
  it('paralelos a 2 NM no mesmo nível (sem aproximação): perda de separação sem TA/RA → risco potencial', () => {
    const r: Roteiro = { id: 'T-PAR', fo: 'T', nome: 'paralelos', passo: 0, console: null, objetivo: '', observar: [], duracaoS: 240,
      itens: [{ k: 'reta', por: { x: 0, y: 120 }, rumoM: 90, emS: 60, nivelFt: 35000, tipo: 'A320' },
        { k: 'reta', por: { x: 0, y: 118 }, rumoM: 90, emS: 60, nivelFt: 35000, tipo: 'A320' }] };
    const s = new Simulacao({ roteiro: r, seed: 1 });
    for (let k = 0; k < 240; k++) s.passo1s();
    s.ocorrencias.encerrar(s.tS);
    expect(s.ocorrencias.lista.length).toBe(1);
    expect(s.ocorrencias.lista[0]).toMatchObject({ aviso: null, classificacao: 'risco potencial' });
  });
});

describe('FO-17: exercícios de TA, RA, revisualização e comunicações', () => {
  const rodar = (id: string, acao?: (s: Simulacao) => void) => {
    const r = roteiro(id)!, s = new Simulacao({ roteiro: r, seed: 1 });
    for (let k = 0; k < r.duracaoS; k++) { s.passo1s(); acao?.(s); }
    s.ocorrencias.encerrar(s.tS);
    return s;
  };
  it('FO-17-1: TA sem RA, perda de separação em rota (mínimo 5 NM) → risco potencial', () => {
    const s = rodar('FO-17-1'), o = s.ocorrencias.lista;
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ aviso: 'TA', classificacao: 'risco potencial', minimoNm: 5 });
  });
  it('FO-17-2: desvio de nível → RA coordenado (sentidos opostos), manobra, relatos e retorno ao nível', () => {
    const s = rodar('FO-17-2'), o = s.ocorrencias.lista.find(x => x.aviso === 'RA')!;
    expect(o).toBeTruthy();
    expect(new Set(Object.values(o.raSentidos)).size).toBe(2);
    expect(o.menor.vFt).toBeGreaterThan(500);   // a manobra evita o risco crítico
    expect(o.classificacao).toBe('risco potencial');
    const txt = s.log.lista().map(e => e.texto).join('\n');
    expect(txt).toMatch(/deixou o FL340 sem autorização/);
    expect(txt).toMatch(/\(piloto\): TCAS RA/);
    expect(txt).toMatch(/\(piloto\): livre de conflito, retornando FL3/);
    expect(txt).toMatch(/\(piloto\): livre de conflito, FL3\d\d reassumido/);
    expect(o.comunicacoes!.some(c => /\(piloto\): TCAS RA/.test(c.texto))).toBe(true);
  });
  it('FO-17-2: instrução durante o RA é recusada ("impossibilitado, aviso de resolução") e conta como evidência', () => {
    let feito = false;
    const s = rodar('FO-17-2', x => {
      const ra = x.avisosAcas.find(v => v.aviso === 'RA');
      if (ra && !feito && x.log.lista().some(e => e.dados?.evidencia === 'relato_ra')) { feito = true; expect(x.instruir(ra.proprio, 'nivel', 33000).ok).toBe(false); }
    });
    expect(feito).toBe(true);
    expect(s.log.lista().some(e => /impossibilitado, aviso de resolução/.test(e.texto))).toBe(true);
    expect(metricasRoteiro(s)!.instrucoesDuranteRa).toBe(1);
  });
  it('FO-17-3 (TMA) e FO-17-4 (duas ocorrências): RA e TA registrados; sem a resposta ao RA o frontal seria risco crítico', () => {
    const t = rodar('FO-17-3').ocorrencias.lista.find(x => x.aviso === 'RA')!;
    expect(t.minimoNm).toBe(3);
    expect(t.classificacao).toBe('risco potencial');
    const r = { ...roteiro('FO-17-3')!, respostaRa: false }, s = new Simulacao({ roteiro: r, seed: 1 });
    for (let k = 0; k < r.duracaoS; k++) s.passo1s();
    s.ocorrencias.encerrar(s.tS);
    expect(s.ocorrencias.lista.find(x => x.aviso === 'RA')!.classificacao).toBe('risco crítico');
    const q = rodar('FO-17-4');
    expect(q.ocorrencias.lista.map(x => x.aviso).sort()).toEqual(['RA', 'TA']);
    const m = metricasRoteiro(q)!;
    expect(m.ocorrencias).toHaveLength(2);
    expect(m.relatosRa).toBeGreaterThanOrEqual(2);
  });
});
