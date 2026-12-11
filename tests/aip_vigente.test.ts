import { describe, it, expect } from 'vitest';
import { Simulacao, VOLUMES, usarEspaco, pontoAero, ESPACOS, frequencia, comFrequencia } from '../core/cenario';
import { setorDono } from '../core/airspace';
import { paraNM, PROJ_CRCEA_SE } from '../core/projection';
import { setoresDoConsole as desenhados } from '../ui/ficha_desenho';
import geo from '../data/variantes/aip_vigente.geojson?raw';

// Variante 'aip-vigente': setores da AIP Brasil ENR 2.1, AIRAC A 23-2026 (conferir edição vigente).
describe('setorização AIP vigente (ENR 2.1)', () => {
  const fc = JSON.parse(geo) as { features: { properties: Record<string, unknown>; geometry: { coordinates: number[][][] } }[] };

  it('50 setores + 2 frações (TMA-RJ 03F/04F) (+ complementos do envelope da TMA), todos citando a AIP, polígonos fechados', () => {
    expect(fc.features.filter(f => !String(f.properties.nome).includes('complemento')).length).toBe(52);
    expect(ESPACOS.find(x => x.id === 'aip-vigente')!.consoles.length).toBe(50);
    for (const f of fc.features) {
      expect(String(f.properties.fonte)).toMatch(/AIP Brasil ENR 2\.1.*conferir edição vigente/);
      const a = f.geometry.coordinates[0];
      expect(a[0]).toEqual(a[a.length - 1]);
      expect(JSON.stringify(f.properties)).not.toMatch(/MHZ|\d{3}\.\d{3}/);
    }
    // setores "F" alternativos fora; TMA-RJ 03F/04F (área sem outro setor) entram como fração do 03 e do 04
    const f = fc.features.filter(x => /\d{2}F( |$)/.test(String(x.properties.nome))).map(x => `${x.properties.nome}→${x.properties.orgao}`);
    expect(f).toEqual(['APP-RJ 03F→APP-RJ 03', 'APP-RJ 04F→APP-RJ 04', 'APP-RJ 04F (complemento)→APP-RJ 04']);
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
    // área oeste da TMA-RJ (03F/04F; antes da correção caía no ACC-CW 08): 03 até o FL120, 04 até o FL245
    const ll = (lat: number, lon: number, alt: number) => { const p = paraNM(PROJ_CRCEA_SE, lat, lon); return setorDono(VOLUMES, p.x, p.y, alt)?.orgao; };
    for (const [lat, lon] of [[-22.52, -44.10], [-23.01, -44.32], [-22.47, -43.83]]) {   // Volta Redonda, Angra, Barra do Piraí
      expect([5000, 11900, 12000, 19400, 19500, 24400].map(a => ll(lat, lon, a))).toEqual(['APP-RJ 03', 'APP-RJ 03', 'APP-RJ 04', 'APP-RJ 04', 'APP-RJ 04', 'APP-RJ 04']);
      expect(ll(lat, lon, 24500)).toMatch(/^ACC-/);
    }
    // corredor do T-2 (SCR) pelo MOP (decisão do idealizador, 11/12/2026): 02 abaixo de 6500 ft; acima, 03/03F e 04F
    expect([5000, 6400, 6500, 11900, 12000, 19500, 24400].map(a => ll(-22.85, -43.78, a)))   // Itaguaí (parte norte)
      .toEqual(['APP-RJ 02', 'APP-RJ 02', 'APP-RJ 03', 'APP-RJ 03', 'APP-RJ 04', 'APP-RJ 04', 'APP-RJ 04']);
    expect([5000, 6500, 19400, 19500, 24400].map(a => ll(-23.12, -43.80, a)))   // Marambaia (parte sul)
      .toEqual(['APP-RJ 02', 'APP-RJ 03', 'APP-RJ 03', 'APP-RJ 03', 'APP-RJ 03']);
    // ficha de desenho: o console APP-RJ 03 destaca também a fração 03F
    expect(desenhados('APP-RJ 03').map(s => s.nome)).toEqual(['APP-RJ 03', 'APP-RJ 03F']);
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
