import { describe, expect, it } from 'vitest';
import { Simulacao, GEOMETRIA_PMS, PISTAS_EM_USO, cabeceira, distancia, FIXOS, pontoAero } from '../core';
import { paraNM, PROJ_CRCEA_SE } from '../core/projection';
import {
  ANCORAS, MERGE, PARA_MERGE, ZARES_A_MOLLE, encadear, porCarta, pmsSbgrGeo, rotaPms, sentidoPista,
  proximaAutorizacao, type LatLon, type SituacaoPms,
} from '../core/pms';

const nm = (p: LatLon) => paraNM(PROJ_CRCEA_SE, p.lat, p.lon);
const dist = (a: LatLon, b: LatLon) => { const p = nm(a), q = nm(b); return distancia(p.x, p.y, q.x, q.y); };

describe('Point Merge de SBGR: geometria derivada das cartas (AIRAC AMDT 2609A1)', () => {
  const geo = pmsSbgrGeo();
  const ponto = (real: string) => [...geo.oeste, ...geo.norte, ...geo.aposMerge['10'], ...geo.aposMerge['28']].find(p => p.real === real)!;

  it('caminhos independentes fecham no merge point e em MOLLE', () => {
    // SANPA pela SANPA 1A (GR262 → 232° 29,4) × pelo fim de cada arco (VUNOX 1C: GR271 → 163° 22,8; MOLLE 1A: GR277 → 234° 25,8)
    expect(dist(geo.merge, porCarta(ponto('GR271'), PARA_MERGE.interno.rumoMag, PARA_MERGE.interno.nm))).toBeLessThan(0.3);
    expect(dist(geo.merge, porCarta(ponto('GR277'), PARA_MERGE.externo.rumoMag, PARA_MERGE.externo.nm))).toBeLessThan(0.3);
    // MOLLE pela transição BUXUK × pela transição ZARES (âncoras diferentes do ENR 4.4)
    expect(dist(ponto('MOLLE'), encadear(ANCORAS.ZARES, ZARES_A_MOLLE).at(-1)!)).toBeLessThan(0.8);
  });

  it('arcos centrados no merge point: externo a 25,8 NM e interno a 22,8 NM (MOLLE 1A, VUNOX 1C)', () => {
    for (const p of geo.oeste.filter(p => p.papel === 'arco')) expect(Math.abs(dist(p, geo.merge) - PARA_MERGE.externo.nm)).toBeLessThan(0.3);
    for (const p of geo.norte.filter(p => p.papel === 'arco')) expect(Math.abs(dist(p, geo.merge) - PARA_MERGE.interno.nm)).toBeLessThan(0.3);
  });

  it('LOMEN coerente com a IAC RNP Y RWY 10R: LOMEN → 146° 5,4 NM cai no prolongamento da 10R', () => {
    const t = cabeceira('SBGR', '10R'), q = nm(porCarta(ponto('LOMEN'), 146, 5.4));
    const atras = (t.rumo + 180) * Math.PI / 180, dx = q.x - t.x, dy = q.y - t.y;
    const lateral = dx * Math.cos(atras) - dy * Math.sin(atras), aoLongo = dx * Math.sin(atras) + dy * Math.cos(atras);
    expect(Math.abs(lateral)).toBeLessThan(0.3);
    expect(aoLongo).toBeGreaterThan(6); expect(aoLongo).toBeLessThan(10);
  });

  it('merge point ao norte-noroeste de SBGR, longe de SBSP (posição anterior, 25 NM a oeste no eixo da pista, conflitava)', () => {
    const m = GEOMETRIA_PMS.merge, gr = pontoAero('SBGR'), sp = pontoAero('SBSP');
    const d = distancia(gr.x, gr.y, m.x, m.y), az = (Math.atan2(m.x - gr.x, m.y - gr.y) * 180 / Math.PI + 360) % 360;
    expect(d).toBeGreaterThan(13); expect(d).toBeLessThan(16);
    expect(az).toBeGreaterThan(335); expect(az).toBeLessThan(350);
    for (const p of [m, ...GEOMETRIA_PMS.pernaA, ...GEOMETRIA_PMS.pernaB]) expect(distancia(sp.x, sp.y, p.x, p.y)).toBeGreaterThan(20);
  });
});

describe('Point Merge de SBGR: rotas e sequenciador (AIC N 50/2024, 5)', () => {
  it('nomes sintéticos registrados como fixos; altitudes e velocidades publicadas', () => {
    const g = GEOMETRIA_PMS, todos = [g.merge, ...g.entradaA, ...g.pernaA, ...g.entradaB, ...g.pernaB, ...g.aposMerge['10'], ...g.aposMerge['28']];
    for (const p of todos) { expect(FIXOS.has(p.nome)).toBe(true); expect(p.nome).toMatch(/\d/); expect(p.real).toMatch(/^[A-Z0-9]{5}$/); }
    expect(new Set(todos.map(p => p.nome)).size).toBe(todos.length);
    expect(new Set(g.pernaA.map(p => p.altFt))).toEqual(new Set([14000]));
    expect(new Set(g.pernaB.map(p => p.altFt))).toEqual(new Set([15000]));
    expect(new Set([...g.pernaA, ...g.pernaB].map(p => p.kt))).toEqual(new Set([250]));
    expect(g.merge.kt).toBe(230); expect(MERGE.altB - MERGE.altA).toBe(1000);
  });

  it('rota pelo PMS: entrada → arco → merge point → IAF → 8 NM → cabeceira, sem subir', () => {
    for (const lado of ['A', 'B'] as const) for (const pista of ['10L', '28R']) {
      const r = rotaPms(GEOMETRIA_PMS, lado, sentidoPista(pista));
      expect(r[0].nome).toBe(lado === 'A' ? 'GRW1' : 'GRN1');
      expect(r.some(f => f.nome === 'GRM1')).toBe(true);
      expect(r.at(-1)!.real).toBe(pista.startsWith('10') ? 'LOMEN' : 'UTKUG');
      for (let k = 1; k < r.length; k++) expect(r[k].altFt).toBeLessThanOrEqual(r[k - 1].altFt);
    }
  });

  it('chegada de SBGR passa pelo PMS e vai do IAF ao fixo de 8 NM; desligado, não', () => {
    const com = new Simulacao({ n: 40, seed: 3, pms: true }), sem = new Simulacao({ n: 40, seed: 3, pms: false });
    const gr = (s: Simulacao) => s.trafegos.filter(t => t.fluxo === 'chegada' && t.destino === 'SBGR');
    expect(gr(com).length).toBeGreaterThan(0);
    for (const t of gr(com)) {
      const nomes = t.rota.map(f => f.nome);
      expect(nomes).toContain(GEOMETRIA_PMS.merge.nome);
      expect(nomes).not.toContain(`IGR${PISTAS_EM_USO.SBGR}`);
      expect(nomes.slice(-2)).toEqual([`FGR${PISTAS_EM_USO.SBGR}`, `RW${PISTAS_EM_USO.SBGR}`]);
    }
    for (const t of gr(sem)) expect(t.rota.some(f => f.nome === GEOMETRIA_PMS.merge.nome)).toBe(false);
    // outras chegadas não usam o PMS
    for (const t of com.trafegos.filter(t => t.fluxo === 'chegada' && t.destino !== 'SBGR')) expect(t.rota.some(f => f.nome === GEOMETRIA_PMS.merge.nome)).toBe(false);
  });

  it('sequenciador: espera o espaçamento à frente e respeita a ordem de entrada na perna', () => {
    const s = (id: string, estado: SituacaoPms['estado'], d: number, entrouS = 0, automatico = true): SituacaoPms => ({ id, estado, distMergeNm: d, entrouS, automatico });
    const R = PARA_MERGE.externo.nm, E = 7;
    expect(proximaAutorizacao([s('A', 'perna', R, 10)])).toBe('A');
    expect(proximaAutorizacao([s('A', 'perna', R, 10), s('B', 'direto', R - E + 1)])).toBeNull();
    expect(proximaAutorizacao([s('A', 'perna', R, 10), s('B', 'direto', R - E)])).toBe('A');
    expect(proximaAutorizacao([s('A', 'perna', R, 20), s('C', 'perna', R, 5)])).toBe('C');
    // setor com humano: o sistema não autoriza
    expect(proximaAutorizacao([s('A', 'perna', R, 10, false)])).toBeNull();
  });

  it('"direto" ao merge point encurta a rota pela perna', () => {
    const sim = new Simulacao({ n: 40, seed: 3, pms: true, operador: 'APP-SP' });
    const tr = sim.trafegos.find(t => t.destino === 'SBGR' && t.fluxo === 'chegada')!;
    const iM = tr.rota.findIndex(f => f.nome === GEOMETRIA_PMS.merge.nome);
    expect(sim.instruir(tr.a.id, 'direto', GEOMETRIA_PMS.merge.nome).ok).toBe(true);
    expect(tr.i).toBe(iM);
  });
});
