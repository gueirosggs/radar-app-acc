import { describe, expect, it } from 'vitest';
import cat from '../data/exercicios_catalogo.json';
import { porFinalidade, validarCatalogo, type Catalogo } from '../core';

const c = cat as Catalogo;
describe('catálogo de exercícios', () => {
  it('é íntegro: ids únicos, fonte existente, métrica e finalidade em todos', () => {
    expect(validarCatalogo(c)).toEqual([]);
  });
  it('cobre as três finalidades', () => {
    for (const f of ['formar', 'perfil', 'reciclar'] as const) expect(porFinalidade(c, f).length).toBeGreaterThan(0);
  });
  it('A5 aparece como implementado', () => {
    expect(c.exercicios.find(e => e.id === 'PF-08')?.estado).toBe('implementado');
  });
});
