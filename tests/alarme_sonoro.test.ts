import { describe, it, expect } from 'vitest';
import { AlarmeSonoro, REPETE_S } from '../core/alarme_sonoro';

describe('alarme sonoro (amarelo brando, vermelho insistente)', () => {
  it('amarelo uma vez por alerta novo; vermelho ao surgir e a cada REPETE_S; reconhecer silencia', () => {
    const a = new AlarmeSonoro();
    expect(a.avaliar([], 0)).toBeNull();
    expect(a.avaliar([{ chave: 'X-Y', nivel: 'previsto' }], 1)).toBe('amarelo');
    expect(a.avaliar([{ chave: 'X-Y', nivel: 'previsto' }], 2)).toBeNull();            // não repete
    expect(a.avaliar([{ chave: 'X-Y', nivel: 'perda' }], 3)).toBe('vermelho');         // escalou
    expect(a.avaliar([{ chave: 'X-Y', nivel: 'perda' }], 4)).toBeNull();
    expect(a.avaliar([{ chave: 'X-Y', nivel: 'perda' }], 3 + REPETE_S)).toBe('vermelho');
    a.reconhecer();
    expect(a.avaliar([{ chave: 'X-Y', nivel: 'perda' }], 3 + 2 * REPETE_S)).toBeNull();
    expect(a.vermelhosAtivos).toBe(0);
    expect(a.avaliar([], 20)).toBeNull();                                                // saiu
    expect(a.avaliar([{ chave: 'X-Y', nivel: 'perda' }], 21)).toBe('vermelho');        // voltou: toca de novo
    expect(a.avaliar([{ chave: 'X-Y', nivel: 'perda' }, { chave: 'Z-W', nivel: 'esteira' }], 22)).toBe('amarelo');
  });
});
