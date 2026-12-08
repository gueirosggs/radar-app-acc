import { describe, it, expect } from 'vitest';
import { Simulacao, setoresDoConsole, juntarConsole, frequencia, ESPACOS } from '../core/cenario';

const APP6 = ESPACOS.find(e => e.id === 'tma-sp-2000')!.agrupamentos![0].setores;

describe('console com setores agrupados (APP-SP 2000)', () => {
  it('formato do console e frequências acopladas', () => {
    const c = juntarConsole(['APP-SP S4', 'APP-SP S5']);
    expect(c).toBe('APP-SP S4 + APP-SP S5');
    expect(setoresDoConsole(c)).toEqual(['APP-SP S4', 'APP-SP S5']);
    expect(frequencia(c)).toMatch(/^\d{3},\d{3}\/\d{3},\d{3}$/);
    expect(APP6).toHaveLength(6);
  });

  it('passagem entre setores do mesmo console é automática; os de fora seguem automáticos', () => {
    const s = new Simulacao({ n: 80, seed: 3, espaco: 'tma-sp-2000', operador: juntarConsole(['APP-SP S1', 'APP-SP S2', 'APP-SP S3', 'APP-SP S4', 'APP-SP S5']) });
    for (let k = 0; k < 2400; k++) s.passo1s();
    const ho = s.log.lista('handoff');
    const internos = ho.filter(e => e.dados?.interno);
    expect(internos.length).toBeGreaterThan(0);
    for (const e of internos) expect(setoresDoConsole(s.cfg.operador).includes(String(e.dados?.por))).toBe(true);
    // nenhuma oferta pendente entre dois setores do mesmo console
    for (const t of s.trafegos) if (t.ho.oferta) expect(s.mesmoConsole(t.ho.oferta.de, t.ho.oferta.para)).toBe(false);
    // setores fora do console (ex.: VFR, ACC) continuam agindo sozinhos
    expect(ho.some(e => e.dados?.automatico && !e.dados?.interno)).toBe(true);
  });

  it('console de um setor só: passagem para o vizinho continua à mão (oferta pendente fica esperando)', () => {
    const s = new Simulacao({ n: 80, seed: 3, espaco: 'tma-sp-2000', operador: 'APP-SP S3' });
    for (let k = 0; k < 2400; k++) s.passo1s();
    expect(s.log.lista('handoff').some(e => e.dados?.interno)).toBe(false);
  });

  it('ação de handoff pelo console agrupado age com o setor certo', () => {
    const s = new Simulacao({ n: 80, seed: 3, espaco: 'tma-sp-2000', operador: juntarConsole(['APP-SP S4', 'APP-SP S5']) });
    for (let k = 0; k < 3000; k++) {
      s.passo1s();
      const t = s.trafegos.find(x => x.ho.oferta && setoresDoConsole(s.cfg.operador).includes(x.ho.oferta.para));
      if (t) {
        const para = t.ho.oferta!.para;
        expect(s.estadoHandoff(t.a.id, s.cfg.operador!)).toBe('pendenteEntrada');
        expect(s.handoff(t.a.id, 'aceitar', s.cfg.operador!)).toBe(true);
        expect(t.ho.controle).toBe(para);
        return;
      }
    }
    throw new Error('nenhuma oferta para S4/S5 em 3000 s');
  });
});
