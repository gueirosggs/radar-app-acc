/** Passo 3 do estudo: máquina de estados de handoff + transferência de comunicações (core/handoff.ts) no cenário. */
import { describe, expect, it } from 'vitest';
import { aplicar, estadoPara, novoRegistro } from '../core/handoff';
import { Simulacao } from '../core/cenario';

describe('máquina de estados (pura)', () => {
  it('ciclo completo: assumido → oferecido → aceito (transferido) → comunicação transferida', () => {
    const r = novoRegistro('APP-SP');
    expect(estadoPara(r, 'APP-SP')).toBe('assumido');
    expect(estadoPara(r, 'ACC-CW', 'ACC-CW')).toBe('notificado');
    expect(aplicar(r, 'oferecer', 'APP-SP', 10, 'ACC-CW').ok).toBe(true);
    expect(estadoPara(r, 'APP-SP')).toBe('pendenteSaida'); expect(estadoPara(r, 'ACC-CW')).toBe('pendenteEntrada');
    expect(aplicar(r, 'aceitar', 'ACC-CW', 20).ok).toBe(true);
    // controle e comunicação são eventos distintos: aceito o controle, a frequência ainda é a do APP
    expect(r.controle).toBe('ACC-CW'); expect(r.comunicacao).toBe('APP-SP');
    expect(estadoPara(r, 'APP-SP')).toBe('transferido'); expect(estadoPara(r, 'ACC-CW')).toBe('assumido');
    expect(aplicar(r, 'transferirCom', 'APP-SP', 25).ok).toBe(true);
    expect(r.comunicacao).toBe('ACC-CW'); expect(estadoPara(r, 'APP-SP')).toBe('comTransferida');
  });
  it('ações fora do estado são recusadas sem mudar nada', () => {
    const r = novoRegistro('APP-RJ'), antes = JSON.stringify(r);
    expect(aplicar(r, 'oferecer', 'ACC-CW', 0, 'APP-SP').ok).toBe(false);   // não tem o controle
    expect(aplicar(r, 'aceitar', 'ACC-CW', 0).ok).toBe(false);              // não há oferta
    expect(aplicar(r, 'transferirCom', 'APP-RJ', 0).ok).toBe(false);        // não foi aceito
    expect(aplicar(r, 'oferecer', 'APP-RJ', 0, 'APP-RJ').ok).toBe(false);   // destino inválido
    expect(JSON.stringify(r)).toBe(antes);
  });
  it('recusar e retomar devolvem ao assumido do transferidor', () => {
    const r = novoRegistro('ACC-BS');
    aplicar(r, 'oferecer', 'ACC-BS', 0, 'ACC-CW'); aplicar(r, 'recusar', 'ACC-CW', 5);
    expect(estadoPara(r, 'ACC-BS')).toBe('assumido');
    aplicar(r, 'oferecer', 'ACC-BS', 6, 'ACC-CW'); aplicar(r, 'retomar', 'ACC-BS', 7);
    expect(r.oferta).toBeUndefined(); expect(r.controle).toBe('ACC-BS');
  });
});

describe('handoff no cenário', () => {
  const rodar = (s: Simulacao, n: number) => { for (let k = 0; k < n; k++) s.passo1s(); };

  it('sem operador, todos automáticos: ofertas, aceites e TOC acontecem e quase ninguém cruza sem handoff', () => {
    const s = new Simulacao({ n: 60, seed: 7 }); rodar(s, 900);
    const ev = s.log.lista('handoff');
    const n = (re: RegExp) => ev.filter(e => re.test(e.texto)).length;
    expect(n(/handoff oferecido/)).toBeGreaterThan(20);
    expect(n(/handoff aceito/)).toBeGreaterThan(20);
    expect(n(/comunicação transferida/)).toBeGreaterThan(20);
    // evidência de limite sem handoff deve ser rara (previsão pela rota com 120 s de antecedência)
    expect(n(/sem handoff aceito/)).toBeLessThan(n(/handoff aceito/) * 0.1);
  });
  it('começa sem rajada de ofertas: cada aeronave sob controle do setor onde está', () => {
    const s = new Simulacao({ n: 60, seed: 7 });
    for (const t of s.trafegos) expect(t.ho.controle).toBe(t.dono ?? 'EXT');
  });
  it('operador no APP-SP: ofertas a ele ficam pendentes até aceitar; ao aceitar, assume o controle', () => {
    const s = new Simulacao({ n: 60, seed: 7, operador: 'APP-SP' }); rodar(s, 600);
    const pend = s.trafegos.filter(t => t.ho.oferta?.para === 'APP-SP');
    expect(pend.length).toBeGreaterThan(0);
    const t = pend[0];
    expect(s.estadoHandoff(t.a.id, 'APP-SP')).toBe('pendenteEntrada');
    expect(s.handoff(t.a.id, 'aceitar', 'APP-SP')).toBe(true);
    expect(t.ho.controle).toBe('APP-SP');
    // o setor automático que entregou transfere a comunicação logo depois
    rodar(s, 10);
    expect(t.ho.comunicacao).toBe('APP-SP');
  });
  it('operador que não age gera evidência na linha do tempo (não é reprovação automática)', () => {
    const s = new Simulacao({ n: 60, seed: 7, operador: 'APP-SP' }); rodar(s, 900);
    const ev = s.log.lista('handoff').filter(e => (e.dados as { evidencia?: string } | undefined)?.evidencia === 'limite_sem_handoff');
    expect(ev.length).toBeGreaterThan(0);
  });
  it('ação recusada também vai para a linha do tempo', () => {
    const s = new Simulacao({ n: 20, seed: 3, operador: 'APP-RJ' });
    const t = s.trafegos.find(x => x.ho.controle !== 'APP-RJ')!;
    expect(s.handoff(t.a.id, 'oferecer', 'APP-RJ', 'ACC-CW')).toBe(false);
    expect(s.log.lista('handoff').at(-1)!.texto).toContain('recusado');
  });
  it('chegada: APP oferece à TWR antes da cabeceira', () => {
    const s = new Simulacao({ n: 60, seed: 7 }); rodar(s, 900);
    expect(s.log.lista('handoff').some(e => /→ TWR-SB..$/.test(e.texto) && /oferecido/.test(e.texto))).toBe(true);
  });
});
