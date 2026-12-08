/**
 * Passo 4: plano de voo, instruções e comandos por texto (core/cenario.ts, core/comandos.ts).
 * Cenário fictício; valores de espera conferidos contra a tabela do código (ICAO Doc 8168 — conferir edição vigente).
 */
import { describe, expect, it } from 'vitest';
import { FIXOS, Simulacao, SSR_RESERVADOS } from '../core/cenario';
import { executar, interpretar } from '../core/comandos';
import { parametrosEspera, limitarInstrucao } from '../core/desempenho';
import { distancia } from '../core/geo';

const rodar = (s: Simulacao, n: number) => { for (let k = 0; k < n; k++) s.passo1s(); };

describe('interpretador de comandos', () => {
  it('indicativo e vários comandos numa linha', () => {
    const r = interpretar('sim110 p270d n150 v250 m.78 s4512 x160 r');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.id).toBe('SIM110');
    expect(r.comandos).toEqual([
      { tipo: 'proa', valor: 270, sentido: 'D' }, { tipo: 'nivel', valor: 15000 }, { tipo: 'velocidade', valor: 250 },
      { tipo: 'mach', valor: 0.78 }, { tipo: 'ssr', valor: '4512' }, { tipo: 'xfl', valor: 16000 }, { tipo: 'rota' }]);
  });
  it('direto/espera com ou sem espaço, ILS, frequência, altitude, proa 360 = 000', () => {
    const r = interpretar('D GSP3 EISP17R ILS 35L F 119,05 A050 P360');
    expect(r.ok && r.comandos).toEqual([
      { tipo: 'direto', valor: 'GSP3' }, { tipo: 'espera', valor: 'ISP17R' }, { tipo: 'pista', valor: '35L' },
      { tipo: 'frequencia', valor: '119.05' }, { tipo: 'nivel', valor: 5000 }, { tipo: 'proa', valor: 0, sentido: undefined }]);
  });
  it('um comando inválido anula a linha inteira (nada é executado)', () => {
    const s = new Simulacao({ n: 10, seed: 3 }), id = s.trafegos[0].a.id, antes = s.log.lista('instrucao').length;
    const r = executar(s, `${id} N150 P999`, null, 'teste');
    expect(r.ok).toBe(false); expect(r.textos[0]).toContain('fora de 001–360');
    expect(s.log.lista('instrucao').length).toBe(antes);
    expect(interpretar('XYZ').ok).toBe(false);
  });
  it('sem indicativo usa a selecionada; sem seleção, recusa', () => {
    const s = new Simulacao({ n: 10, seed: 3 }), id = s.trafegos[0].a.id;
    expect(executar(s, 'N200', null, 't').ok).toBe(false);
    expect(executar(s, 'N200', id, 't').ok).toBe(true);
    expect(s.log.lista('instrucao').at(-1)!.dados).toMatchObject({ id, tipo: 'nivel', por: 't', ok: true });
  });
});

describe('plano de voo e instruções', () => {
  it('fixos nomeados são sintéticos (têm dígito; nenhum tem 5 letras)', () => {
    expect(FIXOS.size).toBeGreaterThan(30);
    for (const n of FIXOS.keys()) { expect(n).toMatch(/\d/); expect(n).not.toMatch(/^[A-Z]{5}$/); }
  });
  it('chegada entra por portão nomeado e tem IF/F8 nomeados', () => {
    const s = new Simulacao({ n: 30, seed: 4 }), c = s.trafegos.find(t => t.fluxo === 'chegada')!;
    const nomes = c.rota.map(f => f.nome);
    expect(nomes.at(-3)).toBe(`I${c.destino!.slice(2)}${c.pista}`);
    expect(nomes.at(-1)).toBe(`RW${c.pista}`);
  });
  it('SSR: octal, único na geração, reservados recusados, duplicado avisado', () => {
    const s = new Simulacao({ n: 60, seed: 4 }), cods = s.trafegos.map(t => t.pv.ssr);
    for (const c of cods) expect(c).toMatch(/^[0-7]{4}$/);
    expect(new Set(cods).size).toBe(cods.length);
    const [a, b] = s.trafegos;
    for (const c of SSR_RESERVADOS) expect(s.instruir(a.a.id, 'ssr', c).ok).toBe(false);
    expect(s.instruir(a.a.id, 'ssr', '4518').ok).toBe(false);
    const r = s.instruir(a.a.id, 'ssr', b.pv.ssr); expect(r.ok).toBe(true); expect(r.texto).toContain('mesmo código');
  });
  it('nível instruído não tira da rota; proa tira', () => {
    const s = new Simulacao({ n: 20, seed: 5 }), t = s.trafegos.find(x => x.fluxo === 'sobrevoo')!;
    s.instruir(t.a.id, 'nivel', t.a.altFt - 2000);
    expect(t.manual).toBe(false);
    rodar(s, 200);
    const u = s.trafegos.find(x => x.a.id === t.a.id);
    if (u) { expect(u.a.altFt).toBe(t.nivelInstruido); expect(u.a.cfl).toBe(Math.round(u.a.altFt / 100)); }
    s.instruir(t.a.id, 'proa', 90); expect(t.manual).toBe(true);
  });
  it('velocidade instruída é ALVO: acima do programa também é obedecida (até a VMO)', () => {
    const s = new Simulacao({ n: 30, seed: 2 }), t = s.trafegos.find(x => x.fluxo === 'sobrevoo' && x.perf.vmoKt && x.a.altFt < 36000)!;
    const alvo = Math.min(t.perf.vmoKt!, Math.round(s.velocidades(t.a.id)!.casKt) + 20);
    s.instruir(t.a.id, 'velocidade', alvo); rodar(s, 120);
    if (s.trafegos.includes(t)) expect(s.velocidades(t.a.id)!.casKt).toBeCloseTo(alvo, 0);
  });
  it('Mach instruído e limites do tipo (MMO, VMO, aproximação)', () => {
    const s = new Simulacao({ n: 30, seed: 2 }), t = s.trafegos.find(x => x.fluxo === 'sobrevoo' && x.perf.mmo && x.perf.mmo >= 0.78)!;
    s.instruir(t.a.id, 'mach', 0.76); rodar(s, 120);
    if (s.trafegos.includes(t)) expect(s.velocidades(t.a.id)!.mach).toBeCloseTo(0.76, 2);
    const p = t.perf;
    expect(limitarInstrucao(p, { mach: p.mmo! + 0.1 }).mach).toBe(p.mmo);
    expect(limitarInstrucao(p, { casKt: 50 }).casKt).toBe(p.aproximacao.casKt);
    if (p.vmoKt) expect(limitarInstrucao(p, { casKt: p.vmoKt + 50 }).nota).toContain('VMO');
  });
  it('direto a fixo da rota pula para ele; a outro fixo nomeado, insere antes do próximo', () => {
    const s = new Simulacao({ n: 30, seed: 4 }), c = s.trafegos.find(t => t.fluxo === 'chegada' && t.i <= t.rota.length - 3 && !!t.rota[t.i].nome?.startsWith('I'))!;
    const ifNome = c.rota.at(-3)!.nome!;
    expect(s.instruir(c.a.id, 'direto', ifNome).ok).toBe(true);
    expect(c.rota[c.i].nome).toBe(ifNome);
    const n0 = c.rota.length;
    expect(s.instruir(c.a.id, 'direto', 'PTE1').ok).toBe(true);
    expect(c.rota.length).toBe(n0 + 1); expect(c.rota[c.i].nome).toBe('PTE1');
    expect(s.instruir(c.a.id, 'direto', 'NADA1').ok).toBe(false);
  });
  it('espera: curvas à direita, perna de 1 min até 14.000 ft, velocidade limitada, fica perto do fixo', () => {
    expect(parametrosEspera(10000)).toEqual({ casKt: 230, pernaS: 60 });
    expect(parametrosEspera(18000)).toEqual({ casKt: 240, pernaS: 90 });
    expect(parametrosEspera(30000)).toEqual({ casKt: 265, pernaS: 90 });
    expect(parametrosEspera(37000)).toEqual({ mach: 0.83, pernaS: 90 });
    const s = new Simulacao({ n: 30, seed: 4 }), c = s.trafegos.find(t => t.fluxo === 'chegada' && t.i <= t.rota.length - 3 && !!t.rota[t.i].nome?.startsWith('I'))!;
    const g = c.rota.at(-3)!.nome!;   // o IF, ainda à frente
    s.instruir(c.a.id, 'nivel', 9000); s.instruir(c.a.id, 'espera', g);
    let maxD = 0, voltaDireita = true;
    for (let k = 0; k < 1500; k++) {
      s.passo1s();
      const girando = Math.abs(((c.a.proa - c.a.proaAlvo + 540) % 360) - 180) > 2;
      if (girando && (c.espera!.fase === 'curvaSaida' || c.espera!.fase === 'curvaVolta')) voltaDireita &&= c.a.sentidoCurva === 'D';
      if (c.espera!.voltas > 0) maxD = Math.max(maxD, distancia(c.a.x, c.a.y, FIXOS.get(g)!.x, FIXOS.get(g)!.y));
    }
    expect(c.espera!.voltas).toBeGreaterThanOrEqual(2);
    expect(voltaDireita).toBe(true);
    expect(maxD).toBeLessThan(12);   // ~1 min de perna + diâmetro de curva a ~230 kt
    expect(s.velocidades(c.a.id)!.casKt).toBeLessThanOrEqual(231);
    expect(s.instruir(c.a.id, 'rota').ok).toBe(true); expect(c.espera).toBeUndefined();
  });
  it('troca de pista refaz a final; pista inexistente recusada', () => {
    const s = new Simulacao({ n: 30, seed: 4 }), c = s.trafegos.find(t => t.destino === 'SBGR')!;
    expect(s.instruir(c.a.id, 'pista', '28R').ok).toBe(true);
    expect(c.pista).toBe('28R'); expect(c.rota[0].nome).toBe('IGR28R'); expect(c.i).toBe(0);
    expect(s.instruir(c.a.id, 'pista', '99X').ok).toBe(false);
  });
  it('XFL fica no plano de voo e vai para a linha do tempo como coordenação', () => {
    const s = new Simulacao({ n: 20, seed: 5 }), t = s.trafegos[0];
    s.instruir(t.a.id, 'xfl', 16000);
    expect(t.pv.xfl).toBe(16000);
    expect(s.log.lista('coordenacao').at(-1)!.texto).toContain('XFL 160');
  });
});
