import { describe, it, expect } from 'vitest';
import { Simulacao, FIXOS, SID_NM, cabeceira, PISTAS_EM_USO, DISTRIBUICAO, repartir, VOLUMES, CENTROS_APP } from '../core/cenario';
import { setorDono } from '../core/airspace';
import { distancia } from '../core/geo';

describe('partidas por SID ilustrativa', () => {
  const sim = new Simulacao({ n: 60, seed: 11 });
  const deps = () => sim.trafegos.filter(t => t.fluxo === 'partida');

  it('mistura padrão: partidas dos APP pela distribuição por órgão (n = 60 → APP-SP 5 + APP-RJ 2), dos 5 aeródromos', () => {
    expect(deps().length).toBe(7);
    expect(new Set(deps().map(t => t.origem)).size).toBe(5);
  });

  it('fixos D e S registrados e com nome sintético (dígito, não 5 letras)', () => {
    for (const ic of Object.keys(PISTAS_EM_USO)) {
      const t = cabeceira(ic, PISTAS_EM_USO[ic]), d = FIXOS.get(`D${ic.slice(2)}${PISTAS_EM_USO[ic]}`)!;
      expect(distancia(t.x, t.y, d.x, d.y)).toBeCloseTo(SID_NM.fixoD, 5);
      for (let k = 1; k <= 5; k++) { const s = FIXOS.get(`S${ic.slice(2)}${k}`)!; expect(distancia(t.x, t.y, s.x, s.y)).toBeCloseTo(SID_NM.portao, 5); }
    }
  });

  it('níveis pela regra semicircular magnética: saída FL170/180 e cruzeiro ímpar/par coerentes', () => {
    for (const t of deps()) {
      const saidaFt = t.rota[2].altFt, cruz = t.rota[3].altFt;
      expect([17000, 18000]).toContain(saidaFt);
      expect((saidaFt / 1000) % 2).toBe((cruz / 1000) % 2);   // mesmo sentido → mesma paridade
    }
  });

  it('sobe, respeita 250 kt abaixo do FL100 e deixa a área', () => {
    const s = new Simulacao({ n: 30, seed: 5 });
    const t = s.trafegos.find(x => x.fluxo === 'partida' && x.i <= 1)!;
    const id = t.a.id, alt0 = t.a.altFt;
    let maxCasBaixo = 0, subiu = false;
    for (let k = 0; k < 900; k++) {
      s.passo1s();
      const x = s.trafegos.find(y => y.a.id === id); if (!x) break;
      if (x.a.altFt > alt0 + 3000) subiu = true;
      const v = s.velocidades(id);
      if (v && x.a.altFt < 9500) maxCasBaixo = Math.max(maxCasBaixo, v.casKt);
    }
    expect(subiu).toBe(true);
    expect(maxCasBaixo).toBeLessThanOrEqual(251);
  });

  it('comando de direto aceita o fixo de saída', () => {
    const s = new Simulacao({ n: 30, seed: 5 }), t = s.trafegos.find(x => x.fluxo === 'partida')!;
    expect(s.instruir(t.a.id, 'direto', `S${t.origem!.slice(2)}3`).ok).toBe(true);
  });
});

describe('distribuição do tráfego pelos 4 órgãos (CGNA jan/2024)', () => {
  it('repartir: soma exata e proporção dos pesos', () => {
    const r = repartir(60, DISTRIBUICAO.pesos);
    expect(Object.values(r).reduce((a, b) => a + b, 0)).toBe(60);
    expect(r).toEqual({ 'APP-SP': 21, 'APP-RJ': 9, 'ACC-BS': 19, 'ACC-CW': 11 });
  });
  it('AIP vigente: sobrevoos de ACC nascem marcados e cruzando setores do próprio órgão', () => {
    const s = new Simulacao({ n: 60, seed: 5, espaco: 'aip-vigente' });
    const so = s.trafegos.filter(t => t.alvo);
    expect(so.length).toBe(30);
    expect(so.filter(t => t.alvo === 'ACC-BS').length).toBe(19);
    // ponto do meio da rota (sorteado dentro do órgão): dono é um setor do órgão
    const ok = so.filter(t => setorDono(VOLUMES, t.rota[1].x, t.rota[1].y, t.rota[1].altFt, s.fase, CENTROS_APP)?.orgao.startsWith(t.alvo!)).length;
    expect(ok).toBe(so.length);
  });
});
