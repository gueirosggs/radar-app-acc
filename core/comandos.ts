/**
 * Comandos por texto — gramática curta do pseudopiloto (docs/trafego_real_exercicios_pseudopiloto.md,
 * seção 4.2) e da linha de comando do controlador. Os nomes finais virão do MCA 100-16 (conferir edição
 * vigente); por ora a gramática é do projeto.
 *
 *   [INDICATIVO] COMANDO [COMANDO ...]        ex.: "SIM110 P270D N150 V250"
 *
 * | Comando        | Exemplo            | Efeito                                              |
 * |----------------|--------------------|-----------------------------------------------------|
 * | P<proa>[D|E]   | P270 · P270D       | proa (vetoração), lado opcional                     |
 * | N<FL> · A<alt> | N150 · A050        | nível de voo (×100 ft) · altitude (×100 ft)         |
 * | V<kt>          | V250               | IAS/CAS alvo                                        |
 * | M<mach>        | M78 · M.78 · M0.78 | Mach alvo                                           |
 * | D <fixo>       | D GSP3 · DGSP3     | direto ao fixo                                      |
 * | E <fixo>       | E ISP17R           | espera no fixo (direita)                            |
 * | R              | R                  | retoma o plano automático                           |
 * | S<código>      | S4512              | código SSR                                          |
 * | X<FL>          | X150               | XFL coordenado (strip do controlador)               |
 * | ILS <pista>    | ILS 35L            | troca de pista e aproximação                        |
 * | F <freq>       | F 119.05           | frequência (só registro)                            |
 * | CF <indicativo>| SIM101 CF SIM102   | anuncia conflito entre as duas (só controlador; FO-01) |
 *
 * Sem indicativo, vale a aeronave selecionada. O texto é interpretado inteiro antes de executar: se um
 * comando for inválido, nada é executado (evita meia instrução).
 */
import type { Simulacao, TipoInstrucao } from './cenario';

export interface Comando { tipo: TipoInstrucao; valor?: number | string; sentido?: 'D' | 'E' }
export type Interpretacao = { ok: true; id: string | null; comandos: Comando[] } | { ok: false; erro: string };

const INDICATIVO = /^[A-Z]{3}\d{1,4}$/;

export function interpretar(texto: string): Interpretacao {
  const t = texto.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (!t.length) return { ok: false, erro: 'comando vazio' };
  let id: string | null = null;
  if (INDICATIVO.test(t[0])) id = t.shift()!;
  if (!t.length) return { ok: false, erro: 'faltou o comando' };
  const cmds: Comando[] = [];
  const argumento = (resto: string, k: number): [string | undefined, number] => resto ? [resto, k] : [t[k + 1], k + 1];
  for (let k = 0; k < t.length; k++) {
    const w = t[k];
    let m: RegExpMatchArray | null;
    if ((m = w.match(/^P(\d{1,3})([DE])?$/))) {
      const v = Number(m[1]); if (v < 1 || v > 360) return { ok: false, erro: `proa ${m[1]} fora de 001–360` };
      cmds.push({ tipo: 'proa', valor: v % 360, sentido: m[2] as 'D' | 'E' | undefined });
    } else if ((m = w.match(/^([NA])(\d{2,3})$/))) {
      cmds.push({ tipo: 'nivel', valor: Number(m[2]) * 100 });
    } else if ((m = w.match(/^V(\d{2,3})$/))) {
      cmds.push({ tipo: 'velocidade', valor: Number(m[1]) });
    } else if ((m = w.match(/^M(?:0?[.,])?(\d{2})$/))) {
      cmds.push({ tipo: 'mach', valor: Number(m[1]) / 100 });
    } else if ((m = w.match(/^S(\d{4})$/))) {
      cmds.push({ tipo: 'ssr', valor: m[1] });
    } else if ((m = w.match(/^X(\d{2,3})$/))) {
      cmds.push({ tipo: 'xfl', valor: Number(m[1]) * 100 });
    } else if (w === 'R') {
      cmds.push({ tipo: 'rota' });
    } else if (w === 'ILS') {
      const p = t[++k]; if (!p || !/^\d{2}[LRC]?$/.test(p)) return { ok: false, erro: 'ILS sem pista (ex.: ILS 35L)' };
      cmds.push({ tipo: 'pista', valor: p });
    } else if ((m = w.match(/^([DE])([A-Z0-9]*)$/))) {
      const [arg, nk] = argumento(m[2], k); k = nk;
      if (!arg || !/^[A-Z0-9]{2,7}$/.test(arg)) return { ok: false, erro: `${m[1] === 'D' ? 'direto' : 'espera'} sem fixo` };
      cmds.push({ tipo: m[1] === 'D' ? 'direto' : 'espera', valor: arg });
    } else if ((m = w.match(/^F([\d.,]*)$/))) {
      const [arg, nk] = argumento(m[1], k); k = nk;
      if (!arg || !/^1[1-3]\d[.,]\d{1,3}$/.test(arg)) return { ok: false, erro: 'frequência inválida (ex.: F 119.05)' };
      cmds.push({ tipo: 'frequencia', valor: arg.replace(',', '.') });
    } else return { ok: false, erro: `não entendi "${w}"` };
  }
  return { ok: true, id, comandos: cmds };
}

/** Interpreta e executa na simulação. Devolve o texto de cada comando (ou o erro). */
export function executar(sim: Simulacao, texto: string, selecionado: string | null, por: string): { ok: boolean; textos: string[] } {
  // anúncio de conflito (FO-01): não é instrução à aeronave, por isso fica fora de `interpretar` (pseudopiloto)
  const cf = texto.trim().toUpperCase().match(/^(?:([A-Z]{3}\d{1,4})\s+)?CF\s*([A-Z]{3}\d{1,4})$/);
  if (cf) {
    const a = cf[1] ?? selecionado;
    if (!a) return { ok: false, textos: ['CF: sem indicativo e sem aeronave selecionada'] };
    const m = sim.marcarConflito(a, cf[2], por); return { ok: m.ok, textos: [m.texto] };
  }
  const r = interpretar(texto);
  if (!r.ok) return { ok: false, textos: [r.erro] };
  const id = r.id ?? selecionado;
  if (!id) return { ok: false, textos: ['sem indicativo e sem aeronave selecionada'] };
  if (!sim.trafegos.some(t => t.a.id === id)) return { ok: false, textos: [`${id} não está no cenário`] };
  const res = r.comandos.map(c => sim.instruir(id, c.tipo, c.valor, c.sentido, por));
  return { ok: res.every(x => x.ok), textos: res.map(x => x.texto) };
}
