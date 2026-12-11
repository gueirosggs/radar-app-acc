/**
 * Métricas de um cenário pronto (FO-01 a FO-06, `core/roteiro.ts`), calculadas do acompanhamento do motor
 * (`Simulacao.acomp`) e do log de eventos. São EVIDÊNCIA para o instrutor e para a ficha eletrônica; nenhuma
 * delas é critério automático de aprovação ou reprovação (módulo, seção 0). Sem dado pessoal: indicativos
 * fictícios do cenário e contagens.
 *
 * Definições (de projeto; ver docs/cenarios_prontos.md):
 *  - menor separação: menor distância horizontal entre duas aeronaves com menos de 1.000 ft de diferença
 *    vertical, amostrada a cada 1 s (mínimo vertical radar de 1.000 ft: ICA 100-37 — conferir edição vigente);
 *  - milhas extras: distância voada − distância da rota planejada no momento da entrada, só de quem saiu;
 *  - espaçamento na cabeceira: intervalo entre pousos consecutivos no mesmo grupo de pista × GS do seguidor
 *    (aproximação em NM), comparado com a esteira do Doc 4444 8.7.3.4 (`ESTEIRA_NM`) ou, sem valor na tabela,
 *    com o mínimo radar da TMA (3 NM, `STCA_TMA`);
 *  - antecedência da marcação (FO-01): hora do primeiro alerta STCA do par − hora da marcação `CF`
 *    (positiva = o aluno anunciou antes do sistema);
 *  - pedidos do piloto (FO-06 passos 3 e 4): só contam depois que o pseudopiloto os fala na frequência. Atendido =
 *    primeira instrução aceita compatível com o pedido depois da fala (regra por tipo em `ConteudoPedido`, core/cenario.ts); tempo de resposta = hora dessa
 *    instrução − hora da fala. O atraso da fala (fala − pedido pronto) é evidência do pseudopiloto, não do aluno.
 */
import type { Simulacao } from '../core/cenario';
import { ESTEIRA_NM, STCA_TMA } from '../core/alerts';

export interface ConflitoRoteiro { par: string; primeiroAlertaS: number; perdaS: number | null; marcadoS: number | null; antecedenciaS: number | null }
export interface IntervaloPouso { lider: string; seguidor: string; grupo: string; intervaloS: number; aproxNm: number; exigidoNm: number }

export interface MetricasRoteiro {
  roteiro: string; fo: string; duracaoS: number;
  aeronaves: number; sairam: number;
  menorSep: { par: string; horizNm: number; vertFt: number; tS: number } | null;
  paresComPerdaStca: number; alertasEsteira: number;
  instrucoes: number; instrucoesPorAeronave: number; instrucoesRejeitadas: number;
  milhasExtrasNm: number; esperaTotalS: number; aeronavesEmEspera: number;
  pousos: number; intervalos: IntervaloPouso[]; intervalosAbaixoDoExigido: number;
  conflitos: ConflitoRoteiro[]; conflitosNaoMarcados: number; marcacoesSemAlerta: number;
  limiteSemHandoff: number;
  pedidos: number; pedidosFalados: number; pedidosAtendidos: number; respostaMediaS: number | null; atrasoFalaMedioS: number | null;
  /** Por tipo de pedido (nivel, desvio, direto, descida): falados e atendidos. */
  pedidosPorTipo: Record<string, { falados: number; atendidos: number }>;
  /** Ocorrências (TA/RA ou perda de separação) com a classificação PRELIMINAR (core/acas.ts) — evidência, não veredito. */
  ocorrencias: { id: string; par: string; aviso: string | null; classificacao: string; menorNm: number; menorFt: number }[];
  /** Relatos de RA dos pilotos; instruções dadas durante o RA (o piloto responde "impossibilitado"). */
  relatosRa: number; instrucoesDuranteRa: number;
  /** Média (s) entre "livre de conflito" e a primeira instrução aceita para a aeronave (reautorização); null = nenhuma. */
  reautorizacaoMediaS: number | null;
}

const arred = (n: number, c = 1) => Math.round(n * 10 ** c) / 10 ** c;

export function metricasRoteiro(sim: Simulacao): MetricasRoteiro | null {
  const r = sim.cfg.roteiro, ac = sim.acomp;
  if (!r || !ac) return null;
  const ev = sim.log.lista();

  // conflitos: primeiro alerta e primeira perda STCA por par; marcações CF do aluno
  const conf = new Map<string, ConflitoRoteiro>(), marc = new Map<string, number>();
  for (const e of ev) {
    if (e.tipo === 'stca') {
      const m = String(e.dados?.chave ?? '').match(/^stca:(.+):(perda|previsto)$/); if (!m) continue;
      const c = conf.get(m[1]) ?? { par: m[1], primeiroAlertaS: e.tSimS, perdaS: null, marcadoS: null, antecedenciaS: null };
      if (m[2] === 'perda' && c.perdaS === null) c.perdaS = e.tSimS;
      conf.set(m[1], c);
    } else if (e.dados?.evidencia === 'marcacao_conflito') {
      const par = String(e.dados.par); if (!marc.has(par)) marc.set(par, e.tSimS);
    }
  }
  for (const c of conf.values()) {
    const t = marc.get(c.par);
    if (t !== undefined) { c.marcadoS = t; c.antecedenciaS = c.primeiroAlertaS - t; }
  }
  const conflitos = [...conf.values()].sort((a, b) => a.primeiroAlertaS - b.primeiroAlertaS);

  // instruções do console (o pseudopiloto, PP-*, não conta)
  const instr = ev.filter(e => e.tipo === 'instrucao' && !String(e.dados?.por ?? '').startsWith('PP-'));
  const ok = instr.filter(e => e.dados?.ok !== false).length;

  // aeronaves: milhas extras (só quem saiu) e espera
  let extras = 0, espera = 0, emEspera = 0, sairam = 0;
  for (const a of ac.aeronaves.values()) {
    espera += a.esperaS; if (a.esperaS > 0) emEspera++;
    if (a.saiuS !== undefined) { sairam++; extras += Math.max(0, a.voadaNm - a.planejadaNm); }
  }

  // espaçamento na cabeceira, por grupo de pista, na ordem de pouso
  const intervalos: IntervaloPouso[] = [];
  const porGrupo = new Map<string, typeof ac.pousos>();
  for (const p of ac.pousos) porGrupo.set(p.grupo, [...(porGrupo.get(p.grupo) ?? []), p]);
  for (const [grupo, l] of porGrupo) for (let k = 1; k < l.length; k++) {
    const a = l[k - 1], b = l[k], dt = b.tS - a.tS;
    intervalos.push({ lider: a.id, seguidor: b.id, grupo, intervaloS: dt, aproxNm: arred(dt * b.gsKt / 3600),
      exigidoNm: ESTEIRA_NM[`${a.esteira}${b.esteira}`] ?? STCA_TMA.minHorizNm });
  }

  // FO-17: relatos de RA, instruções durante o RA e reautorização depois de "livre de conflito"
  const livres = ev.filter(e => e.dados?.evidencia === 'livre_conflito'), reaut: number[] = [];
  for (const l of livres) {
    const i = ev.find(e => e.tipo === 'instrucao' && e.tSimS >= l.tSimS && e.dados?.id === l.dados?.id && e.dados?.ok === true);
    if (i) reaut.push(i.tSimS - l.tSimS);
  }
  const ocs = [...sim.ocorrencias.lista, ...sim.ocorrencias.emAndamento];
  const ms = ac.menorSep, at = ac.pedidos.filter(p => p.atendidoS !== null), fal = ac.pedidos.filter(p => p.faladoS !== null);
  return {
    roteiro: r.id, fo: r.fo, duracaoS: Math.round(sim.tS),
    aeronaves: ac.aeronaves.size, sairam,
    menorSep: ms && { par: [ms.a, ms.b].sort().join('-'), horizNm: arred(ms.horizNm), vertFt: Math.round(ms.vertFt), tS: ms.tS },
    paresComPerdaStca: conflitos.filter(c => c.perdaS !== null).length,
    alertasEsteira: ev.filter(e => e.tipo === 'esteira').length,
    instrucoes: ok, instrucoesPorAeronave: arred(ok / Math.max(1, ac.aeronaves.size)), instrucoesRejeitadas: instr.length - ok,
    milhasExtrasNm: arred(extras), esperaTotalS: espera, aeronavesEmEspera: emEspera,
    pousos: ac.pousos.length, intervalos, intervalosAbaixoDoExigido: intervalos.filter(i => i.aproxNm < i.exigidoNm).length,
    conflitos, conflitosNaoMarcados: conflitos.filter(c => c.marcadoS === null).length,
    marcacoesSemAlerta: [...marc.keys()].filter(p => !conf.has(p)).length,
    limiteSemHandoff: ev.filter(e => e.dados?.evidencia === 'limite_sem_handoff').length,
    pedidos: ac.pedidos.length, pedidosFalados: fal.length, pedidosAtendidos: at.length,
    respostaMediaS: at.length ? Math.round(at.reduce((s, p) => s + (p.atendidoS! - p.faladoS!), 0) / at.length) : null,
    atrasoFalaMedioS: fal.length ? Math.round(fal.reduce((s, p) => s + (p.faladoS! - p.pedidoS), 0) / fal.length) : null,
    pedidosPorTipo: fal.reduce<Record<string, { falados: number; atendidos: number }>>((o, p) => {
      const x = (o[p.tipo] ??= { falados: 0, atendidos: 0 }); x.falados++; if (p.atendidoS !== null) x.atendidos++; return o; }, {}),
    ocorrencias: ocs.map(o => ({ id: o.id, par: o.par.join('-'), aviso: o.aviso, classificacao: o.classificacao, menorNm: arred(o.menor.hNm, 2), menorFt: Math.round(o.menor.vFt) })),
    relatosRa: ev.filter(e => e.dados?.evidencia === 'relato_ra').length,
    instrucoesDuranteRa: ev.filter(e => e.dados?.evidencia === 'instrucao_durante_ra').length,
    reautorizacaoMediaS: reaut.length ? Math.round(reaut.reduce((a, b) => a + b, 0) / reaut.length) : null,
  };
}

/** Linhas (rótulo, valor) para mostrar no painel e na ficha. Números com vírgula decimal. */
export function resumoMetricas(m: MetricasRoteiro): [string, string][] {
  const f = (n: number) => String(n).replace('.', ',');
  const l: [string, string][] = [
    ['Cenário', `${m.roteiro} (${m.fo})`],
    ['Aeronaves (saíram)', `${m.aeronaves} (${m.sairam})`],
    ['Menor separação (< 1.000 ft vertical)', m.menorSep ? `${f(m.menorSep.horizNm)} NM, ${m.menorSep.vertFt} ft — ${m.menorSep.par} em ${m.menorSep.tS} s` : '—'],
    ['Pares com perda (STCA)', String(m.paresComPerdaStca)],
    ['Instruções (por aeronave)', `${m.instrucoes} (${f(m.instrucoesPorAeronave)})`],
    ['Milhas extras voadas', `${f(m.milhasExtrasNm)} NM`],
  ];
  if (m.esperaTotalS || m.fo === 'FO-05') l.push(['Espera total (aeronaves)', `${m.esperaTotalS} s (${m.aeronavesEmEspera})`]);
  if (m.pousos) l.push(['Pousos; intervalos abaixo do exigido', `${m.pousos}; ${m.intervalosAbaixoDoExigido} de ${m.intervalos.length}`], ['Alertas de esteira', String(m.alertasEsteira)]);
  if (m.fo === 'FO-01' || m.conflitos.some(c => c.marcadoS !== null)) {
    const ant = m.conflitos.filter(c => c.antecedenciaS !== null).map(c => `${c.par}: ${c.antecedenciaS} s`).join('; ');
    l.push(['Antecedência da marcação × STCA', ant || '—'], ['Conflitos não marcados', String(m.conflitosNaoMarcados)], ['Marcações sem alerta', String(m.marcacoesSemAlerta)]);
  }
  l.push(['Limite cruzado sem handoff', String(m.limiteSemHandoff)]);
  if (m.pedidos) l.push(
    ['Pedidos do piloto atendidos (resposta média após a fala)', `${m.pedidosAtendidos} de ${m.pedidosFalados} falados${m.respostaMediaS !== null ? ` (${m.respostaMediaS} s)` : ''}`],
    ['Pedidos falados pelo pseudopiloto (atraso médio)', `${m.pedidosFalados} de ${m.pedidos}${m.atrasoFalaMedioS !== null ? ` (${m.atrasoFalaMedioS} s)` : ''}`],
  );
  if (m.ocorrencias?.length || m.fo === 'FO-17') {
    l.push(['Ocorrências (classificação preliminar)', m.ocorrencias.map(o => `${o.id} ${o.par}: ${o.aviso ?? 'sem TA/RA'}, ${o.classificacao}, ${f(o.menorNm)} NM/${o.menorFt} ft`).join('; ') || '—']);
    if (m.relatosRa || m.fo === 'FO-17') l.push(
      ['Relatos de RA; instruções durante o RA', `${m.relatosRa}; ${m.instrucoesDuranteRa}`],
      ['Reautorização após "livre de conflito" (média)', m.reautorizacaoMediaS !== null ? `${m.reautorizacaoMediaS} s` : '—']);
  }
  const tipos = Object.entries(m.pedidosPorTipo ?? {});
  if (tipos.length > 1) l.push(['Pedidos atendidos por tipo', tipos.map(([t, x]) => `${t} ${x.atendidos}/${x.falados}`).join('; ')]);
  return l;
}
