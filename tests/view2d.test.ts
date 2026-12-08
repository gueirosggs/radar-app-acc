/** F1 — tela 2D: etiqueta, contraste, cenário (reprodutível, setor dono, varredura) e instruções. */
import { describe, expect, it } from 'vitest';
import { linhasEtiqueta, altCentenas, gsDezenas } from '../core/etiqueta';
import { razaoContraste, luminancia, TEMAS, relatorioContraste, piscaAceso } from '../view2d/temas';
import { Simulacao, VOLUMES, CENTROS_APP, DELEGACAO, cabeceira, naFinal } from '../core/cenario';
import { setorDono } from '../core/airspace';
import { distancia } from '../core/geo';

describe('etiqueta (prompt principal: "040 21")', () => {
  it('L2 = altitude em centenas de pés + GS em dezenas de nós', () => {
    expect(linhasEtiqueta({ indicativo: 'SIM101', altFt: 4000, gsKt: 210, vsFpm: 0, tipo: 'A320', esteira: 'M' }, false)).toEqual(['SIM101', '040 21']);
  });
  it('arredonda e preenche com zeros', () => { expect(altCentenas(14960)).toBe('150'); expect(gsDezenas(96)).toBe('10'); expect(altCentenas(450)).toBe('005'); });
  it('estendida: CFL + seta + tipo/esteira', () => {
    expect(linhasEtiqueta({ indicativo: 'X', altFt: 9000, gsKt: 250, vsFpm: -1500, cfl: 50, tipo: 'B763', esteira: 'H' }, true)[2]).toBe('050↓ B763/H');
    expect(linhasEtiqueta({ indicativo: 'X', altFt: 9000, gsKt: 250, vsFpm: 0, tipo: 'A320', esteira: 'M' }, true)[2]).toBe('---  A320/M');   // seta vazia vira espaço: colunas alinhadas
  });
});

describe('contraste (WCAG 2.1)', () => {
  it('valores de referência: branco/preto 21:1, igual 1:1, cinza #777 sobre branco ≈ 4,48', () => {
    expect(razaoContraste('#ffffff', '#000000')).toBeCloseTo(21, 6);
    expect(razaoContraste('#123456', '#123456')).toBe(1);
    expect(razaoContraste('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(luminancia('#fff')).toBe(1);
  });
  it('temas padrão: todos os itens ≥ 3:1 e rótulo da posição ≥ 4,5:1', () => {
    for (const t of Object.values(TEMAS)) {
      const r = relatorioContraste(t);
      expect(r.every(x => x.razao >= 3)).toBe(true);
      expect(r.find(x => x.item === 'rotulo')!.razao).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('tema Sala iluminada (estudo, decisão 1)', () => {
  const t = TEMAS.iluminada;
  it('fundo #9B9B9B (ITWP), dono preto 7,6:1, demais #404040 ≥ 3:1', () => {
    expect(t.fundo).toBe('#9b9b9b');
    expect(razaoContraste(t.rotulo, t.fundo)).toBeCloseTo(7.56, 1);
    expect(razaoContraste(t.esmaecido, t.fundo)).toBeGreaterThanOrEqual(3);
  });
  it('caixas de estado: texto ≥ 4,5:1 sobre a caixa (alerta 6,5; saída 7,9; cautela 16,6; entrada 21)', () => {
    const r = (k: 'alerta' | 'cautela' | 'hoEntrada' | 'hoSaida') => razaoContraste(t.caixas![k]!.texto, t.caixas![k]!.fundo);
    expect(r('alerta')).toBeCloseTo(6.48, 1); expect(r('hoSaida')).toBeCloseTo(7.88, 1);
    expect(r('cautela')).toBeCloseTo(16.6, 1); expect(r('hoEntrada')).toBe(21);
    expect(t.caixas!.alerta!.pisca && t.caixas!.hoEntrada!.pisca).toBe(true);
  });
  it('piscar a 2 Hz: 250 ms aceso, 250 ms apagado', () => {
    expect([0, 249, 250, 499, 500].map(piscaAceso)).toEqual([true, true, false, false, true]);
  });
});

describe('cenário F1', () => {
  it('mesmo seed → mesmo cenário (reprodutível)', () => {
    const a = new Simulacao({ n: 40, seed: 3 }), b = new Simulacao({ n: 40, seed: 3 });
    for (let i = 0; i < 120; i++) { a.passo1s(); b.passo1s(); }
    expect(a.trafegos.map(t => [t.a.id, t.a.x, t.a.y, t.a.altFt])).toEqual(b.trafegos.map(t => [t.a.id, t.a.x, t.a.y, t.a.altFt]));
  });
  it('mantém n aeronaves e o dono de cada uma é o de setorDono (fonte única 2D/3D)', () => {
    const s = new Simulacao({ n: 60, seed: 7 });
    for (let i = 0; i < 300; i++) s.passo1s();
    expect(s.trafegos.length).toBe(60);
    const fase = DELEGACAO.fases.find(f => f.fase === s.cfg.fase)!;
    for (const t of s.trafegos) expect(t.dono).toBe(setorDono(VOLUMES, t.a.x, t.a.y, t.a.altFt, fase, CENTROS_APP)?.orgao ?? null);
  });
  it('varredura: plote novo só a cada período; rastro de 5 + atual', () => {
    const s = new Simulacao({ n: 10, seed: 1, periodoVarreduraS: 5 });
    const id = s.trafegos[0].a.id, n0 = s.plotes.get(id)!.length;
    for (let i = 0; i < 4; i++) s.passo1s();
    expect(s.plotes.get(id)!.length).toBe(n0);
    s.passo1s();
    expect(s.plotes.get(id)!.length).toBe(n0 + 1);
    for (let i = 0; i < 60; i++) s.passo1s();
    for (const h of s.plotes.values()) expect(h.length).toBeLessThanOrEqual(6);
  });
  it('gera transferências, e a fase do corredor muda o dono no corredor', () => {
    const s = new Simulacao({ n: 60, seed: 7 });
    for (let i = 0; i < 900; i++) s.passo1s();
    expect(s.log.lista('transferencia').length).toBeGreaterThan(0);
    const c = s.trafegos.find(t => t.volume === 'Corredor SP-RJ');
    if (c) { s.setFase('2'); s.passo1s(); expect(['APP-SP', null]).toContain(s.trafegos.find(t => t.a.id === c.a.id)?.dono ?? null); }
  });
  it('chegada termina na cabeceira em uso, no eixo (IF a 15 NM no prolongamento)', () => {
    const t = cabeceira('SBSP', '17R'), f = naFinal(t, 15);
    expect(distancia(t.x, t.y, f.x, f.y)).toBeCloseTo(15, 9);
  });
  it('instrução do operador: proa e nível obedecidos e registrados na linha do tempo', () => {
    const s = new Simulacao({ n: 10, seed: 2 }), a = s.trafegos.find(t => t.fluxo === 'sobrevoo')!.a;
    s.instruir(a.id, 'proa', 90, 'D'); s.instruir(a.id, 'nivel', 30000);
    for (let i = 0; i < 400; i++) s.passo1s();
    const b = s.trafegos.find(t => t.a.id === a.id);
    if (b) { expect(Math.round(b.a.proa)).toBe(68); // proa 090 magnética com 22° W = 068 verdadeira
      expect(Math.round(s.magnetico(b.a.proa))).toBe(90); expect(b.a.altFt).toBe(30000); }
    expect(s.log.lista('instrucao').length).toBe(2);
  });
});

describe('rótulo de setor de ACC: centro da parte visível', async () => {
  const { centroVisivel } = await import('../view2d/tela');
  it('quadrado inteiro na tela: centro do quadrado; maior que a tela: centro da tela; fora: nulo', () => {
    expect(centroVisivel([10, 30, 30, 10], [10, 10, 30, 30], 0, 0, 100, 100)).toEqual({ x: 20, y: 20 });
    const c = centroVisivel([-500, 500, 500, -500], [-500, -500, 500, 500], 0, 0, 200, 100)!;
    expect(c.x).toBeCloseTo(100); expect(c.y).toBeCloseTo(50);
    expect(centroVisivel([300, 400, 400, 300], [10, 10, 20, 20], 0, 0, 200, 100)).toBeNull();
  });
});
