import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { AREAS, PAPEIS, areasDoPapel } from '../core/areas';
describe('áreas do sistema', () => {
  it('toda área tem fonte, papéis válidos e links que existem', () => {
    const ids = new Set(PAPEIS.map(p => p.id));
    for (const a of AREAS) {
      expect(a.fonte, a.id).toBeTruthy();
      for (const p of a.papeis) expect(ids.has(p), `${a.id}/${p}`).toBe(true);
      for (const i of a.itens) if (i.link) expect(existsSync(i.link.split('#')[0]), i.link).toBe(true);
    }
  });
  it('ATCO não vê evidências, administração nem pessoal; ADMIN vê tudo', () => {
    const atco = areasDoPapel('ATCO').map(a => a.id);
    expect(atco).not.toContain('evidencias'); expect(atco).not.toContain('admin'); expect(atco).not.toContain('pessoal');
    expect(areasDoPapel('ADMIN').length).toBe(AREAS.length);
  });
});
