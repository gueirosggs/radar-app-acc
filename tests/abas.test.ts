/** Links entre abas (ui/abas.ts): no artefato só "#nome" simples passa ao location.hash. */
import { describe, it, expect } from 'vitest';
import { urlAba, posicaoDaUrl, URL_ARTEFATO } from '../ui/abas';

describe('abas', () => {
  it('na moldura do artefato usa a URL pública + #nome; fora dela, link relativo', () => {
    expect(urlAba('pseudopiloto', true)).toBe(`${URL_ARTEFATO}#pseudopiloto`);
    expect(urlAba('pseudopiloto', false)).toBe('#pseudopiloto');
    expect(() => urlAba('pseudopiloto?pos=P2', true)).toThrow();
  });
  it('posição do pseudopiloto: forma nova e antiga', () => {
    expect(posicaoDaUrl('#pseudopiloto-p3')).toBe('P3');
    expect(posicaoDaUrl('#pseudopiloto?pos=P2')).toBe('P2');
    expect(posicaoDaUrl('#pseudopiloto')).toBe('P1');
  });
});
