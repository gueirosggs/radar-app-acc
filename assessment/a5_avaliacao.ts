/**
 * Avaliação do exercício A5 (módulo, seção 3). Transforma as medidas da simulação em evidência.
 * Nunca é critério automático de reprovação (seção 0); a decisão segue a ICA 100-18 e a cadeia de comando.
 */
import type { ConfigA5, ResultadoA5 } from '../training/a5_rosa';

export interface AvaliacaoA5 {
  perdaSeparacao: boolean;   // menor separação < mínimo (5 ou 3 NM — ICA 100-37, conferir edição vigente)
  sucesso: boolean;          // todas no gate E sem perda de separação
  instrucoesPorAeronave: number;
  classificacaoInstrucoes: 'ideal' | 'aceitavel' | 'abaixo_do_padrao'; // ≤2 ideal; ≤3 aceitável; >3 abaixo
}

export function avaliarA5(r: ResultadoA5, cfg: Pick<ConfigA5, 'minimoSeparacaoNm'>): AvaliacaoA5 {
  const perda = r.separacaoMinimaNm < cfg.minimoSeparacaoNm;
  const porAnv = r.totalInstrucoes / r.total;
  return {
    perdaSeparacao: perda,
    sucesso: r.noGate === r.total && !perda,
    instrucoesPorAeronave: porAnv,
    classificacaoInstrucoes: porAnv <= 2 ? 'ideal' : porAnv <= 3 ? 'aceitavel' : 'abaixo_do_padrao',
  };
}
