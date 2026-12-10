/** Pseudopiloto pela sala do artefato (ui/sala.ts): partes ≤ 4 KiB, junção, validação e escolha da tela. */
import { describe, it, expect } from 'vitest';
import { dividir, Juntador, EscolhaMestre, lerDoMestre, lerParaOMestre, ehParaMim, novoId, LIMITE_BYTES, SILENCIO_MS, type ParteEstado } from '../ui/sala';
import type { Estado, ItemPiloto, ParaEstacao } from '../core/pseudopiloto';

const item = (k: number): ItemPiloto => ({
  id: `SIM${100 + k}`, tipo: 'A320', esteira: 'M', ssr: '4512', posicao: 'P1', altFt: 15000, cfl: 150, vsFpm: 0, proa: 270, proaAlvo: 270,
  casKt: 250, mach: 0.45, gsKt: 300, modo: 'rota', proximoFixo: 'GSP3', destino: 'SBGR', origem: 'SBRJ', pista: '10L', instruida: null,
  pedido: { texto: 'Controle, solicita nível 200', falado: 'x'.repeat(120), resumo: 'subir FL200', n: k, prontoS: 10 },
});
const alvo = (k: number) => ({ id: `SIM${100 + k}`, x: -150 + k * 0.7, y: 80.3 - k * 0.4, fl: 100 + k, gs: 250 + k, rumo: (k * 7) % 360 });
const estado = (n: number, operador = 'APP-SP 02', nAlvos = n): Estado => ({ tS: 100, operador, posicoes: ['P1', 'P2'], itens: Array.from({ length: n }, (_, k) => item(k)),
  alvos: Array.from({ length: nAlvos }, (_, k) => alvo(k)), declW: 22, espaco: 'aip-vigente' });
const bytes = (o: unknown) => new TextEncoder().encode(JSON.stringify(o)).length;
/** Como viaja: envelope da tela do controlador, serializado e lido de volta pela estação. */
const viagem = (de: string, p: unknown) => lerDoMestre(JSON.parse(JSON.stringify({ de, p })));

describe('sala do artefato: estado em partes', () => {
  it('estado pequeno vai inteiro; grande vai em partes dentro do limite, com o envelope abaixo de 4 KiB', () => {
    expect(dividir({ tipo: 'estado', estado: estado(2) }, 1)).toHaveLength(1);
    // console agrupado: o nome do operador é longo (todos os setores) e só a parte 0 o leva
    const m: ParaEstacao = { tipo: 'estado', estado: estado(40, Array.from({ length: 48 }, (_, k) => `ACC-BS ${k}AL`).join(' + ')) };
    const partes = dividir(m, 7) as ParteEstado[];
    expect(partes.length).toBeGreaterThan(1);
    for (const p of partes) { expect(bytes(p)).toBeLessThanOrEqual(LIMITE_BYTES); expect(bytes({ de: novoId(), p })).toBeLessThanOrEqual(4096); }
    expect(partes.slice(1).every(p => p.operador === null && p.posicoes.length === 0)).toBe(true);
    // chega fora de ordem e junta na ordem certa
    const j = new Juntador(); let fim: Estado | null = null;
    for (const p of [...partes].reverse()) { const d = viagem('tela1', p)!; fim = j.receber(d.p as ParteEstado) ?? fim; }
    expect(fim).toEqual(m.estado);
  });
  it('escopo: 300 alvos e 12 aeronaves na frequência cabem em partes ≤ 4 KiB e chegam iguais (alvo viaja como lista)', () => {
    const m: ParaEstacao = { tipo: 'estado', estado: estado(12, 'APP-SP 02', 300) };
    const partes = dividir(m, 3) as ParteEstado[];
    for (const p of partes) expect(bytes({ de: novoId(), p })).toBeLessThanOrEqual(4096);
    expect(partes.length).toBeLessThanOrEqual(8);
    expect(Array.isArray(partes[partes.length - 1].alvos[0])).toBe(true);
    expect(partes.slice(1).every(p => p.espaco === '' && p.declW === 0)).toBe(true);   // cabeçalho só na parte 0
    const j = new Juntador(); let fim: Estado | null = null;
    for (const p of partes) { const d = viagem('tela1', p)!; fim = j.receber(d.p as ParteEstado) ?? fim; }
    expect(fim).toEqual(m.estado);
  });
  it('parte de um envio antigo é descartada; parte perdida não entrega estado incompleto', () => {
    const j = new Juntador(), novo = dividir({ tipo: 'estado', estado: estado(40) }, 2) as ParteEstado[], velho = dividir({ tipo: 'estado', estado: estado(40) }, 1) as ParteEstado[];
    j.receber(novo[0]); expect(j.receber(velho[1])).toBeNull();
    const k = new Juntador(); for (const p of novo.slice(1)) expect(k.receber(p)).toBeNull();   // faltou a parte 0
  });
});

describe('sala do artefato: o que chega é dado, nunca marcação', () => {
  it('estado da tela do controlador é saneado (tipos trocados, marcação e excesso)', () => {
    const sujo = { tS: '<b>', operador: 'APP-SP 02', posicoes: ['P1', '<img src=x onerror=alert(1)>'], itens: [
      { ...item(1), casKt: '<img src=x>', cfl: '<script>', mach: 'x', tipo: '<svg onload=1>ABCDEFGH' },
      { ...item(2), id: '<b>x</b>' }, null, 'lixo'] };
    const d = viagem('tela1', { tipo: 'estado', estado: sujo })!;
    const e = (d.p as { estado: Estado }).estado;
    expect(e.tS).toBe(0); expect(e.posicoes).toEqual(['P1']);
    expect(e.itens).toHaveLength(1);                       // id fora do padrão e lixo são descartados
    expect(e.itens[0].casKt).toBe(0); expect(e.itens[0].cfl).toBe(0); expect(e.itens[0].mach).toBe(0);
    expect(e.itens[0].tipo.length).toBeLessThanOrEqual(8);
    expect(viagem('TELA COM ESPAÇO', { tipo: 'estado', estado: estado(1) })).toBeNull();
    // alvos: indicativo fora do padrão, fora da área e lixo saem; FL, GS e proa ficam no intervalo; espaço só [a-z0-9-]
    const ea = (viagem('tela1', { tipo: 'estado', estado: { ...estado(0), espaco: '<b>x</b>', declW: 999, alvos: [
      { ...alvo(1), fl: 5000, gs: -3, rumo: -90 }, { ...alvo(2), id: '<img>' }, { ...alvo(3), x: 1e9 }, ['SIM9', 1, 2, 3, 4, 5], 'lixo', null] } })!.p as { estado: Estado }).estado;
    expect(ea.alvos.map(a => a.id)).toEqual(['SIM101', 'SIM9']);
    expect(ea.alvos[0]).toMatchObject({ fl: 999, gs: 0, rumo: 270 });
    expect(ea.espaco).toBe(''); expect(ea.declW).toBe(40);
    expect(viagem('tela1', { tipo: 'estado-parte', seq: 1, k: 5, de: 2, tS: 1, operador: null, posicoes: [], itens: [] })).toBeNull();
    expect(viagem('tela1', { tipo: 'comando' })).toBeNull();
  });
  it('envio da estação: valida forma e destinatário', () => {
    const cmd = { tipo: 'comando', posicao: 'P1', texto: 'N150', selecionada: 'SIM101', n: 1 };
    expect(lerParaOMestre({ para: 'tela1', m: cmd })?.m).toEqual(cmd);
    expect(lerParaOMestre({ para: 'tela1', m: { ...cmd, texto: 'x'.repeat(500) } })).toBeNull();
    expect(lerParaOMestre({ para: 'tela1', m: { ...cmd, posicao: '<b>' } })).toBeNull();
    expect(lerParaOMestre({ para: 'tela1', m: { tipo: 'estado' } })).toBeNull();
    expect(lerParaOMestre(cmd)).toBeNull();                                   // sem envelope
    expect(lerParaOMestre({ para: 'tela1', m: { tipo: 'falado', posicao: 'P1', id: 'SIM101', pedido: 3, n: 2 } })?.m.tipo).toBe('falado');
    // comando só para a tela endereçada; "olá" também sem destinatário
    expect(ehParaMim(lerParaOMestre({ para: 'tela1', m: cmd })!, 'tela1')).toBe(true);
    expect(ehParaMim(lerParaOMestre({ para: 'tela2', m: cmd })!, 'tela1')).toBe(false);
    expect(ehParaMim(lerParaOMestre({ para: null, m: cmd })!, 'tela1')).toBe(false);
    expect(ehParaMim(lerParaOMestre({ para: null, m: { tipo: 'ola' } })!, 'tela1')).toBe(true);
    expect(ehParaMim(lerParaOMestre({ para: 'tela2', m: { tipo: 'ola' } })!, 'tela1')).toBe(false);
  });
  it('identidade da tela passa na própria validação', () => {
    for (let k = 0; k < 50; k++) expect(viagem(novoId(), { tipo: 'estado', estado: estado(1) })).not.toBeNull();
  });
});

describe('sala do artefato: a estação fica com uma tela do controlador', () => {
  it('fica com a primeira; ignora a segunda enquanto a primeira fala; troca depois do silêncio', () => {
    const e = new EscolhaMestre();
    expect(e.atual(0)).toBeNull();
    expect(e.aceitar('a', 0)).toBe(true);
    expect(e.aceitar('b', 1000)).toBe(false);
    expect(e.aceitar('a', 2000)).toBe(true);
    expect(e.atual(2500)).toBe('a');
    expect(e.atual(2000 + SILENCIO_MS)).toBeNull();           // calou: envios ficam sem destinatário (só o "olá" passa)
    expect(e.aceitar('b', 2000 + SILENCIO_MS)).toBe(true);
    expect(e.atual(2100 + SILENCIO_MS)).toBe('b');
  });
  it('a tela da própria pessoa tem preferência sobre a de outra', () => {
    const e = new EscolhaMestre();
    expect(e.aceitar('alheia', 0, false)).toBe(true);
    expect(e.aceitar('minha', 500, true)).toBe(true);
    expect(e.aceitar('alheia', 900, false)).toBe(false);
    expect(e.aceitar('outraMinha', 1000, true)).toBe(false);  // entre duas próprias, vale a primeira
  });
});
