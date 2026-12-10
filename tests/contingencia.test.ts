import { describe, it, expect } from 'vitest';
import { CONTINGENCIAS, RegistroContingencia, mesclarPrivado, evidenciaCsv, CSV_CABECALHO, resumoIntegridade } from '../core/contingencia';
import cat from '../training/exercicios_catalogo.json';

const meta = { exercicio: 'RC-02', orgao: 'APP-SP', aluno: 'A017', instrutor: 'I03', inicio: '2026-12-10T10:00', versaoApp: 'teste' };
const rdt = CONTINGENCIAS.find(c => c.id === 'CT-RDT')!;

describe('contingências', () => {
  it('toda ação cita fonte e todo exercício citado existe no catálogo', () => {
    const ids = new Set((cat as { exercicios: { id: string }[] }).exercicios.map(e => e.id));
    for (const c of CONTINGENCIAS) {
      for (const a of c.acoes) expect(a.fonte, `${c.id}/${a.id}`).toBeTruthy();
      for (const e of c.exercicios) expect(ids.has(e), e).toBe(true);
      for (const a of c.acoes) for (const d of a.depoisDe ?? []) expect(c.acoes.some(b => b.id === d), d).toBe(true);
    }
  });
  it('métricas: primeira resposta, no prazo, fora de ordem, omitidas, perdas de separação', () => {
    const r = new RegistroContingencia(rdt, 100, meta);
    r.marcar('detectar', 'ATCO', 110); r.marcar('separacao', 'ATCO', 250); r.marcar('tecnico', 'SUP', 105);
    r.separacao(4.2, 5); r.separacao(6, 5);
    const e = r.fechar(600);
    expect(e.primeiraRespostaS).toBe(5);
    expect(e.feitas).toBe(3); expect(e.esperadas).toBe(6);
    expect(e.acoes.find(a => a.id === 'separacao')!.noPrazo).toBe(true); // 150 s ≤ 180 s
    expect(e.acoes.find(a => a.id === 'tecnico')!.foraDeOrdem).toBe(true); // antes de detectar
    expect(e.perdasSeparacao).toBe(1); expect(e.menorSeparacaoNm).toBe(4.2);
    expect(e.aviso).toMatch(/não é critério automático/);
    expect(evidenciaCsv(e).split(';').length).toBe(CSV_CABECALHO.split(';').length);
  });
  it('F4: recusa nome no lugar de código', () => {
    expect(() => new RegistroContingencia(rdt, 0, { ...meta, aluno: 'Fulano de Tal' })).toThrow();
  });
  it('arquivo privado acrescenta e troca ações sem remover as genéricas', () => {
    const m = mesclarPrivado(CONTINGENCIAS, [{ id: 'CT-RDT', acoes: [{ id: 'fase1', papel: 'COORD', texto: 'x', fonte: 'MOP' }, { id: 'detectar', papel: 'ATCO', texto: 'y', prazoS: 20, fonte: 'MOP' }] }]);
    const c = m.find(x => x.id === 'CT-RDT')!;
    expect(c.acoes.length).toBe(rdt.acoes.length + 1); expect(c.acoes[0].prazoS).toBe(20);
  });
  it('integridade: alterar o registro muda o SHA-256', async () => {
    const e = new RegistroContingencia(rdt, 0, meta).fechar(10);
    const h1 = await resumoIntegridade(e); const h2 = await resumoIntegridade({ ...e, feitas: 9 });
    expect(h1).toMatch(/^[0-9a-f]{64}$/); expect(h1).not.toBe(h2);
  });
});
