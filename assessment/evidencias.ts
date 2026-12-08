/**
 * Evidências do exercício para a ficha eletrônica (training/fichas.ts): contagem de eventos do log por tipo
 * e duração. Sai do simulador como arquivo JSON (botão do painel) e entra na ficha do tablet. Sem indicativos
 * nem dados pessoais: só contagens. Evidência, não critério de reprovação (módulo, seção 0).
 */
import type { Simulacao } from '../core/cenario';
import { metricasRoteiro } from './metricas_roteiro';

export const TIPO_EVIDENCIAS = 'evidencias-radar-app-acc';

export function evidencias(sim: Simulacao) {
  const c: Record<string, number> = {};
  const mais = (k: string) => { c[k] = (c[k] ?? 0) + 1; };
  for (const e of sim.log.lista()) {
    if (e.tipo === 'stca') mais(String(e.dados?.chave ?? '').endsWith(':perda') ? 'stca_perda' : 'stca_previsto');
    else if (e.tipo === 'instrucao') mais(String(e.dados?.por ?? '').startsWith('PP-') ? 'instrucao_pseudopiloto' : e.dados?.ok === false ? 'instrucao_rejeitada' : 'instrucao');
    else if (e.tipo !== 'sistema') mais(e.tipo);
  }
  return {
    tipo: TIPO_EVIDENCIAS, fonte: `simulador radar APP/ACC, console ${sim.cfg.operador ?? 'todos'}${sim.cfg.roteiro ? `, cenário ${sim.cfg.roteiro.id}` : ''}, seed ${sim.cfg.seed}, exportado ${new Date().toISOString()}`,
    duracaoS: Math.round(sim.tS), contagem: c,
    /** Só em cenário pronto (FO-01 a FO-06): métricas do exercício, com indicativos fictícios. */
    roteiro: metricasRoteiro(sim),
  };
}
