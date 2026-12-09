import { describe, it, expect } from 'vitest';
import { Simulacao, VOLUMES, usarEspaco, pontoAero, ESPACOS, frequencia, comFrequencia } from '../core/cenario';
import { setorDono } from '../core/airspace';
import geo from '../data/variantes/aip_vigente.geojson?raw';

// Variante 'aip-vigente': setores da AIP Brasil ENR 2.1, AIRAC A 23-2026 (conferir edição vigente).
describe('setorização AIP vigente (ENR 2.1)', () => {
  const fc = JSON.parse(geo) as { features: { properties: Record<string, unknown>; geometry: { coordinates: number[][][] } }[] };

  it('50 setores (+ complementos do envelope da TMA), todos citando a AIP, polígonos fechados', () => {
    expect(fc.features.filter(f => !String(f.properties.nome).includes('complemento')).length).toBe(50);
    expect(ESPACOS.find(x => x.id === 'aip-vigente')!.consoles.length).toBe(50);
    for (const f of fc.features) {
      expect(String(f.properties.fonte)).toMatch(/AIP Brasil ENR 2\.1.*conferir edição vigente/);
      const a = f.geometry.coordinates[0];
      expect(a[0]).toEqual(a[a.length - 1]);
      expect(JSON.stringify(f.properties)).not.toMatch(/MHZ|\d{3}\.\d{3}/);
    }
    expect(fc.features.some(f => String(f.properties.nome).endsWith('F'))).toBe(false);   // setores "F" fora
  });

  it('setor dono nos aeródromos (setor embutido de teto mais baixo vence)', () => {
    usarEspaco('aip-vigente');
    const d = (icao: string, alt: number) => { const p = pontoAero(icao); return setorDono(VOLUMES, p.x, p.y, alt)?.orgao; };
    expect(d('SBSP', 3000)).toBe('APP-SP 10');
    expect(d('SBGR', 3000)).toBe('APP-SP 09');
    expect(d('SBGR', 15000)).toBe('APP-SP 07');
    expect(d('SBKP', 3000)).toBe('APP-SP 11');
    expect(d('SBGL', 2000)).toBe('APP-RJ 06');
    expect(d('SBRJ', 2000)).toBe('APP-RJ 07');
    // envelope da TMA-RJ (união dos setores até FL245): sobre SBRJ/SBGL acima do setor baixo continua APP-RJ
    expect(d('SBRJ', 15000)).toBe('APP-RJ 07');
    expect(d('SBGL', 20000)).toBe('APP-RJ 06');
    expect(d('SBGR', 20000)).toBe('APP-SP 07');
    expect(d('SBRJ', 30000)).toBe('ACC-CW 08');
    // fronteiras laterais: FIR Brasília 02L/03L sem sobreposição (vértices embaralhados na página, A 23-2026)
    const g = Object.fromEntries(fc.features.map(f => [f.properties.nome, f.geometry.coordinates[0]]));
    const dentro = (x: number, y: number, p: number[][]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    let sob = 0; for (let x = -45; x < -44; x += 1 / 60) for (let y = -20.2; y < -19.2; y += 1 / 60) if (dentro(x, y, g['ACC-BS 02L']) && dentro(x, y, g['ACC-BS 03L'])) sob++;
    expect(sob).toBe(0);
    // vizinhos que cobrem a caixa: ES (FIR Recife 15) e oceano (FIR Atlântico 08, só HF)
    expect(d('SBRJ', 30000)).not.toBeUndefined();
    expect(frequencia('ACC-AO 08')).toMatch(/^HF /);
    expect(d('SBSP', 30000)).toBe('ACC-BS 04');
    usarEspaco('padrao');
  });

  it('frequências publicadas (ENR 2.1) nos setores da AIP; cenários APP-SP, APP-RJ e ACC', () => {
    expect(comFrequencia('APP-SP 01')).toBe('APP-SP 01 (134,900)');
    expect(frequencia('APP-RJ 06')).toBe('119,350');
    expect(frequencia('ACC-CW 08')).toBe('124,000/125,350');
    expect(frequencia('APP-SP 1')).toBe('119,825');   // variante ilustrativa continua fictícia
    const e = ESPACOS.find(x => x.id === 'aip-vigente')!;
    expect(e.agrupamentos!.slice(0, 3).map(g => g.nome.split(' (')[0])).toEqual(['Cenário APP-SP', 'Cenário APP-RJ', 'Cenário ACC']);
    expect(e.agrupamentos![2].setores.length).toBe(28);
  });

  it('agrupamentos só usam setores do espaço e o motor roda sem órgão genérico', () => {
    const e = ESPACOS.find(x => x.id === 'aip-vigente')!;
    for (const g of e.agrupamentos ?? []) for (const s of g.setores) expect(e.consoles).toContain(s);
    const s = new Simulacao({ n: 40, seed: 11, espaco: 'aip-vigente' });
    const donos = new Set<string>();
    for (let k = 0; k < 900; k++) { s.passo1s(); for (const t of s.trafegos) if (t.dono) donos.add(t.dono); }
    for (const o of donos) expect(o).not.toMatch(/^(APP-SP|APP-RJ|ACC-CW|ACC-BS)$/);
    expect([...donos].some(o => o.startsWith('APP-SP '))).toBe(true);
    usarEspaco('padrao');
  });
});
