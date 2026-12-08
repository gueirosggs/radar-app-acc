import { describe, it, expect } from 'vitest';
import { Simulacao, VOLUMES, ESPACO_ATIVO, usarEspaco, pontoAero } from '../core/cenario';
import { setorDono } from '../core/airspace';
import { pedidoNivel } from '../core/fala';

describe('variante TMA-SP anos 2000 (reconstrução ilustrativa)', () => {
  it('troca os volumes e volta ao padrão', () => {
    new Simulacao({ n: 5, espaco: 'tma-sp-2000' });
    expect(ESPACO_ATIVO.id).toBe('tma-sp-2000');
    expect(VOLUMES.some(v => v.props.orgao === 'APP-SP S4')).toBe(true);
    expect(VOLUMES.some(v => v.props.nome === 'TMA-SP')).toBe(false);
    new Simulacao({ n: 5 });
    expect(ESPACO_ATIVO.id).toBe('padrao');
    expect(VOLUMES.some(v => v.props.nome === 'TMA-SP')).toBe(true);
  });

  it('setores por posição e altitude: finais, alimentação, transição, VFR', () => {
    usarEspaco('tma-sp-2000');
    const sp = pontoAero('SBSP'), gr = pontoAero('SBGR'), kp = pontoAero('SBKP');
    const d = (p: { x: number; y: number }, alt: number) => setorDono(VOLUMES, p.x, p.y, alt)?.orgao;
    expect(d(sp, 3000)).toBe('APP-SP S5');
    expect(d(gr, 3000)).toBe('APP-SP S4');
    expect(d(sp, 15000)).toBe('APP-SP S3');
    expect(d(kp, 8000)).toBe('APP-SP S2');           // "cabeça" do boneco de neve, ao norte
    expect(d({ x: sp.x, y: sp.y - 30 }, 8000)).toBe('APP-SP S1');
    expect(d({ x: sp.x, y: sp.y - 30 }, 1000)).toBe('APP-SP VFR');
    usarEspaco('padrao');
  });

  it('o motor transfere entre setores do APP-SP e o corredor delegado ao APP-SP vai para o S3', () => {
    const s = new Simulacao({ n: 60, seed: 7, espaco: 'tma-sp-2000', fase: '2' });
    const donos = new Set<string>();
    for (let k = 0; k < 1200; k++) { s.passo1s(); for (const t of s.trafegos) if (t.dono) donos.add(t.dono); }
    for (const o of ['APP-SP S1', 'APP-SP S2', 'APP-SP S5']) expect(donos.has(o), o).toBe(true);
    expect(donos.has('APP-SP')).toBe(false);
    expect(pedidoNivel('APP-SP S1', 'SIM101', 9000, 'x').texto.startsWith('Controle São Paulo,')).toBe(true);
    usarEspaco('padrao');
  });
});
