import { describe, expect, it } from 'vitest';
import airports from '../data/airports.json';
import delegacao from '../data/delegacao.json';
import tmaSp from '../data/airspace/tma_sp.geojson?raw';
import tmaRj from '../data/airspace/tma_rj.geojson?raw';
import corr from '../data/airspace/corredor_ponte_aerea.geojson?raw';
import accBs from '../data/airspace/acc_bs.geojson?raw';
import accCw from '../data/airspace/acc_cw.geojson?raw';
import {
  PROJ_CRCEA_SE, paraNM, paraLatLon, novaAeronave, passo, instruirCurva, instruirNivel, instruirProa,
  stcaPar, stca, STCA_TMA, esteira, carregarVolumes, setorDono, LogEventos,
} from '../core';

const apt = (icao: string) => airports.aerodromos.find(a => a.icao === icao)!;

// Vincenty (WGS-84) de referência, só para o teste da projeção
function vincenty(f1: number, l1: number, f2: number, l2: number): number {
  const a = 6378137, f = 1 / 298.257223563, b = a * (1 - f), r = Math.PI / 180;
  const L = (l2 - l1) * r, U1 = Math.atan((1 - f) * Math.tan(f1 * r)), U2 = Math.atan((1 - f) * Math.tan(f2 * r));
  let lam = L, s = 0, cs = 0, sg = 0, c2a = 0, c2m = 0;
  for (let i = 0; i < 200; i++) {
    const sl = Math.sin(lam), cl = Math.cos(lam);
    s = Math.hypot(Math.cos(U2) * sl, Math.cos(U1) * Math.sin(U2) - Math.sin(U1) * Math.cos(U2) * cl);
    cs = Math.sin(U1) * Math.sin(U2) + Math.cos(U1) * Math.cos(U2) * cl; sg = Math.atan2(s, cs);
    const sa = (Math.cos(U1) * Math.cos(U2) * sl) / s; c2a = 1 - sa * sa; c2m = cs - (2 * Math.sin(U1) * Math.sin(U2)) / c2a;
    const C = (f / 16) * c2a * (4 + f * (4 - 3 * c2a)), lp = lam;
    lam = L + (1 - C) * f * sa * (sg + C * s * (c2m + C * cs * (-1 + 2 * c2m * c2m)));
    if (Math.abs(lam - lp) < 1e-12) break;
  }
  const u2 = (c2a * (a * a - b * b)) / (b * b), A = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
  const B = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const ds = B * s * (c2m + (B / 4) * (cs * (-1 + 2 * c2m * c2m) - (B / 6) * c2m * (-3 + 4 * s * s) * (-3 + 4 * c2m * c2m)));
  return (b * A * (sg - ds)) / 1852;
}

describe('projection', () => {
  it('ida e volta lat/lon → NM → lat/lon', () => {
    const { x, y } = paraNM(PROJ_CRCEA_SE, -23.6, -46.65);
    const r = paraLatLon(PROJ_CRCEA_SE, x, y);
    expect(r.lat).toBeCloseTo(-23.6, 9); expect(r.lon).toBeCloseTo(-46.65, 9);
  });
  it('distâncias entre aeródromos da área: erro < 0,5% contra Vincenty/WGS-84', () => {
    const pares = [['SBSP', 'SBRJ'], ['SBGR', 'SBGL'], ['SBKP', 'SBSJ'], ['SBKP', 'SBGL']];
    for (const [u, v] of pares) {
      const A = apt(u).arp, B = apt(v).arp;
      const p = paraNM(PROJ_CRCEA_SE, A.lat, A.lon), q = paraNM(PROJ_CRCEA_SE, B.lat, B.lon);
      const proj = Math.hypot(p.x - q.x, p.y - q.y), ref = vincenty(A.lat, A.lon, B.lat, B.lon);
      expect(Math.abs(proj - ref) / ref).toBeLessThan(0.005);
    }
  });
});

describe('sim', () => {
  it('curva de 90° à direita a 3°/s leva 30 s; raio ≈ V/ω', () => {
    const a = novaAeronave({ id: 'T', x: 0, y: 0, altFt: 5000, gsKt: 180, proa: 0 });
    instruirCurva(a, 90);
    for (let i = 0; i < 29; i++) passo(a, 1);
    expect(a.proa).toBeCloseTo(87, 9);
    passo(a, 1); expect(a.proa).toBe(90);
  });
  it('"curva à esquerda 270°" respeita o lado, não o menor ângulo', () => {
    const a = novaAeronave({ id: 'T', x: 0, y: 0, altFt: 5000, gsKt: 180, proa: 0 });
    instruirProa(a, 90, 'E'); passo(a, 1);
    expect(a.proa).toBe(357);
  });
  it('subida a 1.500 ft/min: 3.000 ft em 120 s', () => {
    const a = novaAeronave({ id: 'T', x: 0, y: 0, altFt: 5000, gsKt: 180, proa: 0 });
    instruirNivel(a, 8000);
    for (let i = 0; i < 120; i++) passo(a, 1);
    expect(a.altFt).toBe(8000); expect(a.cfl).toBe(80);
  });
});

describe('STCA (casos unitários)', () => {
  const av = (id: string, x: number, y: number, alt: number, proa: number, gs = 250) => novaAeronave({ id, x, y, altFt: alt, gsKt: gs, proa });
  it('perda atual: 2 NM e 500 ft', () => {
    expect(stcaPar(av('A', 0, 0, 10000, 90), av('B', 2, 0, 10500, 90), STCA_TMA)?.nivel).toBe('perda');
  });
  it('sem alerta: 2 NM mas 1.000 ft (vertical exatamente no mínimo conta como separado)', () => {
    expect(stcaPar(av('A', 0, 0, 10000, 90), av('B', 2, 0, 11000, 90), STCA_TMA)).toBeNull();
  });
  it('previsto: frente a frente a 12 NM, mesmo nível, ~1 min para perder 3 NM', () => {
    const al = stcaPar(av('A', 0, 0, 10000, 90), av('B', 12, 0, 10000, 270), STCA_TMA)!;
    expect(al.nivel).toBe('previsto'); expect(al.emS).toBeGreaterThan(60); expect(al.emS).toBeLessThanOrEqual(70);
  });
  it('sem alerta: divergentes', () => {
    expect(stcaPar(av('A', 0, 0, 10000, 270), av('B', 4, 0, 10000, 90), STCA_TMA)).toBeNull();
  });
  it('previsto por razão vertical: cruzando o nível do outro dentro do horizonte', () => {
    const a = av('A', 0, 0, 12000, 90); instruirNivel(a, 8000);
    expect(stcaPar(a, av('B', 1, 0, 10000, 90), STCA_TMA)?.nivel).toBe('previsto');
  });
  it('varredura completa encontra só o par em conflito', () => {
    const l = [av('A', 0, 0, 10000, 90), av('B', 2, 0, 10200, 90), av('C', 50, 50, 10000, 0)];
    expect(stca(l, () => STCA_TMA).map(x => `${x.a}-${x.b}`)).toEqual(['A-B']);
  });
});

describe('esteira (Doc 4444 8.7.3.4)', () => {
  const ch = (id: string, cat: 'J' | 'H' | 'M' | 'L', dist: number, g = 'SBGR-10') =>
    ({ a: novaAeronave({ id, x: -dist, y: 0, altFt: 3000, gsKt: 160, proa: 90, esteira: cat }), grupoPista: g, distThrNm: dist });
  it('H seguido de L a 5 NM: exige 6, falta 1', () => {
    const r = esteira([ch('H1', 'H', 5), ch('L1', 'L', 10)], 3);
    expect(r).toHaveLength(1); expect(r[0].exigidoNm).toBe(6); expect(r[0].faltaNm).toBeCloseTo(1, 9);
  });
  it('M seguido de M a 3 NM: sem valor de esteira, vale o mínimo radar (3) → sem alerta', () => {
    expect(esteira([ch('M1', 'M', 5), ch('M2', 'M', 8)], 3)).toEqual([]);
  });
  it('pistas em grupos diferentes não se comparam', () => {
    expect(esteira([ch('H1', 'H', 5, 'SBGR-10'), ch('L1', 'L', 6, 'SBKP-15')], 3)).toEqual([]);
  });
});

describe('airspace (polígonos ILUSTRATIVOS)', () => {
  const vols = carregarVolumes([tmaSp, tmaRj, corr, accBs, accCw].flatMap(t => JSON.parse(t).features), PROJ_CRCEA_SE);
  const p = (icao: string) => paraNM(PROJ_CRCEA_SE, apt(icao).arp.lat, apt(icao).arp.lon);
  const centros = { 'APP-SP': p('SBSP'), 'APP-RJ': p('SBGL') };
  const fase = (f: string) => delegacao.fases.find(x => x.fase === f)!;
  it('SBSP a 5.000 ft é do APP-SP; a FL300 é do ACC (TMA só até FL195)', () => {
    expect(setorDono(vols, p('SBSP').x, p('SBSP').y, 5000)?.orgao).toBe('APP-SP');
    expect(setorDono(vols, p('SBSP').x, p('SBSP').y, 30000)?.orgao).toMatch(/^ACC-/);
  });
  it('SBGL a 3.000 ft é do APP-RJ', () => {
    expect(setorDono(vols, p('SBGL').x, p('SBGL').y, 3000)?.orgao).toBe('APP-RJ');
  });
  it('corredor da ponte aérea: titular ACC-CW; fase 3 delega ao APP-RJ; fase 1 ao APP mais próximo', () => {
    const m = paraNM(PROJ_CRCEA_SE, -23.2, -44.5);
    expect(setorDono(vols, m.x, m.y, 10000)?.orgao).toBe('ACC-CW');
    expect(setorDono(vols, m.x, m.y, 10000, fase('3'), centros)?.orgao).toBe('APP-RJ');
    const ladoSp = paraNM(PROJ_CRCEA_SE, -23.3, -45.7);
    expect(setorDono(vols, ladoSp.x, ladoSp.y, 10000, fase('1'), centros)?.orgao).toBe('APP-SP');
  });
});

describe('events', () => {
  it('alerta só é registrado na borda de subida', () => {
    const log = new LogEventos();
    const k = new Map([['stca:A-B', 'STCA A-B']]);
    log.alertas(0, 'stca', k); log.alertas(5, 'stca', k);
    expect(log.lista('stca')).toHaveLength(1);
    log.alertas(10, 'stca', new Map()); log.alertas(15, 'stca', k);
    expect(log.lista('stca')).toHaveLength(2);
  });
});

describe('corredor SP-RJ alinhado a 090/270°M', async () => {
  const { EIXO_CORREDOR, FIXOS, Simulacao } = await import('../core/cenario');
  const { paraMagnetico, rumo: rumoV } = await import('../core/geo');
  it('eixo do polígono em 090°M e trilha da ponte paralela ao eixo', () => {
    expect(paraMagnetico(EIXO_CORREDOR.rumoV, 22)).toBeCloseTo(90, 0);
    const e = FIXOS.get('PTE1E')!, sP = FIXOS.get('PTE1S')!, e2 = FIXOS.get('PTE2E')!, s2 = FIXOS.get('PTE2S')!;
    expect(paraMagnetico(rumoV(e.x, e.y, sP.x, sP.y), 22)).toBeCloseTo(90, 0);
    expect(paraMagnetico(rumoV(e2.x, e2.y, s2.x, s2.y), 22)).toBeCloseTo(270, 0);
  });
  it('ponte SP→RJ voa PTE1E → PTE1 → PTE1S em nível ímpar (15.000 ft)', () => {
    const s = new Simulacao({ n: 80, seed: 1 }), p = s.trafegos.find(t => t.fluxo === 'ponte' && t.destino === 'SBRJ')!;
    expect(p.rota.filter(f => f.nome?.startsWith('PTE1')).map(f => [f.nome, f.altFt])).toEqual([['PTE1E', 15000], ['PTE1', 15000], ['PTE1S', 11000]]);
  });
});
