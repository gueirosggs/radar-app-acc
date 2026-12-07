/**
 * Integridade de data/airports.json (gerado por tools/build_airports.py a partir da AISWEB).
 * Checa coerência geométrica, não a vigência: conferir edição vigente (AIRAC).
 */
import { describe, expect, it } from 'vitest';
import dados from '../data/airports.json';

const exigidos = ['SBBR', 'SBSP', 'SBGR', 'SBKP', 'SBMT', 'SBSJ', 'SBRJ', 'SBGL', 'SBJR'];
const dif = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe('airports.json', () => {
  it('contém os aeródromos do prompt principal e SBBR (referência do curso ATM 015)', () => {
    expect(dados.aerodromos.map(a => a.icao).sort()).toEqual([...exigidos].sort());
  });
  it('sem avisos pendentes e toda cabeceira classificada', () => {
    expect(dados.avisos).toEqual([]);
    for (const a of dados.aerodromos) for (const c of a.cabeceiras) expect(c.coord_representa).not.toBe('indeterminado');
  });
  it('cabeceiras opostas diferem 180° ± 1,5° e o número da pista bate com o rumo verdadeiro + declinação plausível', () => {
    for (const a of dados.aerodromos) {
      const m = new Map(a.cabeceiras.map(c => [c.rwy, c]));
      for (const c of a.cabeceiras) {
        const n = (parseInt(c.rwy) + 17) % 36 + 1;
        const o = m.get(`${String(n).padStart(2, '0')}${({ L: 'R', R: 'L' } as Record<string, string>)[c.rwy.slice(2)] ?? ''}`)!;
        expect(dif(c.rumo_verdadeiro_deg, o.rumo_verdadeiro_deg + 180)).toBeLessThan(1.5);
        // declinação no Sudeste/Centro-Oeste ≈ 21–24° W: rumo magnético = verdadeiro + ~22°
        const mag = (c.rumo_verdadeiro_deg + 22) % 360;
        expect(dif(mag, parseInt(c.rwy) * 10)).toBeLessThan(10);
      }
    }
  });
  it('paralelas: SBGR, SBSP e SBRJ são pista única para esteira (< 760 m); SBBR não', () => {
    const pu = (icao: string) => dados.aerodromos.find(a => a.icao === icao)!.paralelas[0].esteira_pista_unica;
    expect([pu('SBGR'), pu('SBSP'), pu('SBRJ'), pu('SBBR')]).toEqual([true, true, true, false]);
  });
});
