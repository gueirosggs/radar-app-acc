import { describe, it, expect } from 'vitest';
import { lerRotulos, salvarRotulos, soEssencial, ROTULOS_TODOS, ROTULOS_ESSENCIAL, CHAVE_ROTULOS } from '../view2d/rotulos';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('rótulos do mapa (declutter)', () => {
  it('padrão: tudo visível; sem armazenamento também', () => {
    expect(lerRotulos(mem())).toEqual(ROTULOS_TODOS);
    expect(lerRotulos(null)).toEqual(ROTULOS_TODOS);
  });
  it('salva e lê a escolha', () => {
    const a = mem(); salvarRotulos(a, { ...ROTULOS_TODOS, aerodromos: false });
    expect(lerRotulos(a)).toEqual({ ...ROTULOS_TODOS, aerodromos: false });
  });
  it('valor corrompido ou campo inválido volta ao padrão', () => {
    const a = mem(); a.setItem(CHAVE_ROTULOS, '{x'); expect(lerRotulos(a)).toEqual(ROTULOS_TODOS);
    a.setItem(CHAVE_ROTULOS, '{"setores":"não","aneis":false}'); expect(lerRotulos(a)).toEqual({ ...ROTULOS_TODOS, aneis: false });
  });
  it('só essencial = todos ocultos', () => {
    expect(soEssencial(ROTULOS_ESSENCIAL)).toBe(true);
    expect(soEssencial({ ...ROTULOS_ESSENCIAL, aneis: true })).toBe(false);
  });
});
