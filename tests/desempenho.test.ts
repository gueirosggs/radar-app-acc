/**
 * Passo 2 do estudo: atmosfera ISA, conversões CAS/TAS/Mach, razão de curva e perfis OpenAP no cenário.
 * Valores de referência: tabela da ICAO Standard Atmosphere (Doc 7488) e contas independentes indicadas.
 */
import { describe, expect, it } from 'vitest';
import { isa, casParaTasKt, tasParaCasKt, machParaTasKt, tasKtParaMach, altCrossover, razaoCurva, componenteCauda, KT, FT } from '../core/atmosfera';
import { desempenhoPadrao, nivelNoTeto, razaoVerticalFpm, tasProgramadaKt, programaVelocidade } from '../core/desempenho';
import { Simulacao } from '../core/cenario';

describe('atmosfera ISA (ICAO Doc 7488)', () => {
  it('nível do mar: 288,15 K, 101.325 Pa, 1,225 kg/m³, 340,29 m/s', () => {
    const s = isa(0);
    expect(s.T).toBe(288.15); expect(s.p).toBeCloseTo(101325, 6); expect(s.rho).toBeCloseTo(1.225, 3); expect(s.a).toBeCloseTo(340.29, 1);
  });
  it('tropopausa 11.000 m: 216,65 K, ≈ 22.632 Pa, ≈ 0,3639 kg/m³', () => {
    const s = isa(11000);
    expect(s.T).toBeCloseTo(216.65, 6); expect(s.p).toBeCloseTo(22632, -1); expect(s.rho).toBeCloseTo(0.3639, 3);
  });
  it('acima da tropopausa a temperatura é constante e a pressão cai', () => {
    expect(isa(13000).T).toBeCloseTo(216.65, 6); expect(isa(13000).p).toBeLessThan(isa(11000).p);
  });
});

describe('CAS ↔ TAS ↔ Mach', () => {
  it('ao nível do mar CAS = TAS', () => { expect(casParaTasKt(250, 0)).toBeCloseTo(250, 4); });
  it('250 kt CAS no FL100 ≈ 288 kt TAS (computador de voo)', () => { expect(casParaTasKt(250, 10000)).toBeCloseTo(288.5, 0); });
  it('ida e volta CAS→TAS→CAS', () => { for (const h of [0, 5000, 15000, 30000, 39000]) expect(tasParaCasKt(casParaTasKt(280, h), h)).toBeCloseTo(280, 6); });
  it('Mach 0,78 no FL370 ≈ 447 kt TAS (a = 295,1 m/s)', () => {
    expect(machParaTasKt(0.78, 37000)).toBeCloseTo(447.4, 0); expect(tasKtParaMach(machParaTasKt(0.78, 37000), 37000)).toBeCloseTo(0.78, 9);
  });
  it('crossover 290 kt / M0,78 entre FL280 e FL310', () => {
    const h = altCrossover(290 * KT, 0.78) / FT; expect(h).toBeGreaterThan(28000); expect(h).toBeLessThan(31000);
  });
});

describe('razão de curva e vento', () => {
  it('25° de inclinação: ≈ 2,0°/s a 250 kt; 3°/s (curva padrão) abaixo de ~170 kt', () => {
    expect(razaoCurva(250)).toBeCloseTo(2.04, 2); expect(razaoCurva(150)).toBe(3); expect(razaoCurva(450)).toBeCloseTo(1.13, 2);
  });
  it('componente de cauda: vento de 270° com proa 090 = cauda; com proa 270 = proa', () => {
    expect(componenteCauda({ deGraus: 270, kt: 30 }, 90)).toBeCloseTo(30, 9); expect(componenteCauda({ deGraus: 270, kt: 30 }, 270)).toBeCloseTo(-30, 9);
  });
});

describe('perfis (OpenAP WRAP e genéricos)', () => {
  const a320 = desempenhoPadrao().perfil('A320');
  it('A320 do WRAP: subida 151 m/s CAS (≈ 293,5 kt), Mach 0,78, teto 12.500 m (≈ 41.010 ft)', () => {
    expect(a320.subida.casKt).toBeCloseTo(293.5, 1); expect(a320.subida.mach).toBe(0.78); expect(a320.tetoFt).toBeCloseTo(41010, 0);
    expect(a320.estimado).toBe(false);
  });
  it('250 kt abaixo do FL100 e restrição do fixo valem sobre o programa', () => {
    expect(programaVelocidade(a320, 'subida', 5000).casKt).toBe(250);
    expect(programaVelocidade(a320, 'descida', 20000, 220).casKt).toBe(220);
    expect(programaVelocidade(a320, 'subida', 20000).casKt).toBeCloseTo(293.5, 1);
  });
  it('acima do crossover manda o Mach: TAS no FL370 = Mach 0,78', () => {
    expect(tasProgramadaKt(a320, 'subida', 37000)).toBeCloseTo(machParaTasKt(0.78, 37000), 6);
  });
  it('razão de subida cai com a altitude (faixa baixa > CAS constante > Mach constante)', () => {
    const r = [5000, 20000, 33000].map(h => razaoVerticalFpm(a320, 'subida', h));
    expect(r[0]).toBeGreaterThan(r[1]); expect(r[1]).toBeGreaterThan(r[2]);
  });
  it('E195 usa o WRAP do E190; AT76 e C208 são genéricos estimados (não o sinônimo AT76 → E190)', () => {
    expect(desempenhoPadrao().perfil('E195').fonte).toContain('E190');
    expect(desempenhoPadrao().perfil('AT76').estimado).toBe(true); expect(desempenhoPadrao().perfil('AT76').subida.mach).toBeUndefined();
    expect(desempenhoPadrao().perfil('XXXX').fonte).toContain('sem dados');
  });
  it('nível acima do teto vai para o maior do mesmo sentido', () => {
    expect(nivelNoTeto(37000, 25000)).toBe(25000); expect(nivelNoTeto(36000, 25000)).toBe(24000); expect(nivelNoTeto(33000, 41000)).toBe(33000);
  });
});

describe('cenário com desempenho', () => {
  it('nenhuma aeronave acima do teto do tipo; sobrevoos a jato no cruzeiro em ≈ 440–470 kt', () => {
    const s = new Simulacao({ n: 80, seed: 11 });
    for (let k = 0; k < 120; k++) s.passo1s();
    for (const t of s.trafegos) expect(t.a.altFt).toBeLessThanOrEqual(t.perf.tetoFt + 1);
    const jatos = s.trafegos.filter(t => t.fluxo === 'sobrevoo' && !t.perf.estimado && t.a.altFt >= 33000);
    expect(jatos.length).toBeGreaterThan(5);
    for (const t of jatos) { expect(t.a.gsKt).toBeGreaterThan(420); expect(t.a.gsKt).toBeLessThan(490); }
  });
  it('vento de cauda aumenta a GS do mesmo cenário', () => {
    const calmo = new Simulacao({ n: 20, seed: 5 }), vento = new Simulacao({ n: 20, seed: 5, vento: { deGraus: 0, kt: 40 } });
    const t0 = calmo.trafegos[0], t1 = vento.trafegos[0];
    const cauda = -40 * Math.cos((0 - t1.a.proa) * Math.PI / 180);
    expect(t1.a.gsKt - t0.a.gsKt).toBeCloseTo(cauda, 0);
  });
  it('instrução de nível acima do teto: mantém o teto e registra na linha do tempo', () => {
    const s = new Simulacao({ n: 30, seed: 2 }), t = s.trafegos[0];
    s.instruir(t.a.id, 'nivel', t.perf.tetoFt + 5000);
    expect(t.a.altAlvoFt).toBe(t.perf.tetoFt);
    expect(s.log.lista('instrucao').at(-1)!.texto).toContain('acima do teto');
  });
  it('velocidade instruída é CAS: no FL150 a GS (sem vento) fica acima da IAS', () => {
    const s = new Simulacao({ n: 30, seed: 2 }), t = s.trafegos.find(x => x.a.altFt > 14000 && x.a.altFt < 40000 && x.i < x.rota.length - 1)!;   // longe do fim da rota (não regenera em 120 s)
    s.instruir(t.a.id, 'velocidade', 250);
    for (let k = 0; k < 120; k++) s.passo1s();
    const v = s.velocidades(t.a.id)!;
    expect(v.casKt).toBeCloseTo(250, 0); expect(t.a.gsKt).toBeGreaterThan(260);
  });
});
