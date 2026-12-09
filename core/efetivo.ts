/**
 * Efetivo por órgão em função do movimento: posições controle abertas na hora-pico (MCA 100-26, Anexo IV)
 * e posições de apoio ativadas pela ICA 63-33 (conferir edições vigentes). Parâmetros em data/efetivo_orgaos.json.
 * Simplificação: carga repartida por igual entre os setores do órgão (falta movimento e permanência por setor).
 */
import cfg from '../data/efetivo_orgaos.json';
import { DISTRIBUICAO } from './cenario';

export const PARAM_EFETIVO = cfg;
type Tipo = 'APP' | 'ACC';

/** NRef: aeronaves simultâneas que uma posição comporta (MCA 100-26, Anexo IV, 2.1 a e b). */
export function nref(T: number, CT: number): number {
  if (T <= 900) return T / CT;
  const fb = 900 / CT;
  if (fb >= cfg.nref_max) return fb;
  return Math.min(cfg.nref_max, fb + Math.log(T - 840) * (cfg.nref_max - fb) / Math.log(cfg.base_log));
}
/** Capacidade horária de uma posição (CHS = 3600 × NRef / T, Anexo IV, 2.1 e). */
export function capacidadeHoraria(tipo: Tipo): number {
  const p = cfg.tipos[tipo]; return 3600 * nref(p.T, p.CT) / p.T;
}

export interface Efetivo {
  orgao: string; movimentoMes: number; demandaHoraPico: number; ocupacao: number; nref: number; chs: number;
  setoresMax: number; controle: number; assistentes: number; coordenadores: number; supervisores: number; chefes: number;
  npo: number; total: number; saturado: boolean;
}

export function efetivoOrgao(orgao: string, setoresMax: number,
  movimentoMes = DISTRIBUICAO.pesos[orgao as keyof typeof DISTRIBUICAO.pesos] ?? 0): Efetivo {
  const tipo: Tipo = orgao.startsWith('APP') ? 'APP' : 'ACC', p = cfg.tipos[tipo], r = cfg.ica_63_33;
  const demandaHoraPico = (movimentoMes / cfg.dias_mes) * cfg.fator_hora_pico;
  const ocupacao = demandaHoraPico * p.setores_por_voo * p.T / 3600;   // aeronaves simultâneas somando os setores
  const nr = nref(p.T, p.CT), pedidas = Math.ceil(ocupacao / nr);
  const controle = setoresMax > 0 ? Math.min(setoresMax, Math.max(1, pedidas)) : 0;
  const assistentes = controle * cfg.assistente_por_posicao;
  const coordenadores = controle >= r.coordenador_min_posicoes_controle ? Math.ceil(controle / r.coordenador_por_posicoes_controle) : 0;
  const supervisores = controle >= r.supervisor_min_posicoes_controle ? 1 : 0;
  const npo = controle + assistentes + coordenadores;
  const chefes = npo + supervisores >= r.chefe_min_posicoes_operacionais ? 1 : 0;
  return { orgao, movimentoMes, demandaHoraPico, ocupacao, nref: nr, chs: capacidadeHoraria(tipo), setoresMax,
    controle, assistentes, coordenadores, supervisores, chefes, npo, total: npo + supervisores + chefes,
    saturado: pedidas > setoresMax };
}
