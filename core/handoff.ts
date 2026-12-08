/**
 * Máquina de estados de handoff (transferência de controle) e de transferência de comunicações (TOC).
 * Passo 3 do docs/estudo_ihm_desempenho_pseudopiloto.md, seção 2.
 *
 * Conceitos (conferir edição vigente):
 *  - Transferência de controle e transferência de comunicações são eventos distintos: o receptor aceita
 *    o controle; depois o transferidor manda a aeronave chamar a nova frequência (EUROCONTROL OLDI,
 *    estado "Transferred" após aceitação; ICAO MID AIDC/OLDI Seminar, 2014) — [O1][O2] do estudo.
 *  - Condições de transferência (ponto, nível, hora) vêm da carta de acordo operacional entre órgãos;
 *    na F1 o limite é o contorno ILUSTRATIVO do volume, e os tempos são valores de projeto (a validar).
 *
 * Este módulo é puro (sem geometria): guarda quem tem o controle e a comunicação de cada aeronave e
 * valida as ações. Quem decide QUANDO agir é o operador (no seu console) ou a automação dos setores
 * vizinhos (core/cenario.ts).
 */

/** Órgão fora da área simulada (FIR adjacente, fora dos volumes): sempre automático. */
export const EXTERNO = 'EXT';

export type AcaoHandoff = 'oferecer' | 'aceitar' | 'recusar' | 'retomar' | 'transferirCom';

export interface RegistroHandoff {
  controle: string;                                       // órgão com o controle da aeronave
  comunicacao: string;                                    // órgão em cuja frequência a aeronave está
  oferta?: { de: string; para: string; tS: number };      // handoff oferecido, ainda não aceito
  aceito?: { de: string; para: string; tS: number };      // controle transferido, comunicação ainda no "de"
  liberado?: string;                                      // último órgão que transferiu a comunicação
}

/** Estado da aeronave vista por um setor (seção 2.2 do estudo; "coordenado" entra com o XFL, passo 4). */
export type EstadoSetor = 'naoConcernido' | 'notificado' | 'pendenteEntrada' | 'assumido' | 'pendenteSaida' | 'transferido' | 'comTransferida';

export const novoRegistro = (orgao: string): RegistroHandoff => ({ controle: orgao, comunicacao: orgao });

/**
 * Estado para o setor `s`. `proximo` = órgão previsto para a aeronave a seguir (notificação).
 * Ordem: as pendências valem sobre o controle (pendente de saída ainda é do setor, mas o que importa
 * para o operador é a oferta em aberto).
 */
export function estadoPara(r: RegistroHandoff, s: string, proximo?: string | null): EstadoSetor {
  if (r.oferta?.para === s) return 'pendenteEntrada';
  if (r.oferta?.de === s) return 'pendenteSaida';
  if (r.aceito?.de === s) return 'transferido';
  if (r.controle === s) return 'assumido';
  if (r.liberado === s) return 'comTransferida';
  if (proximo === s) return 'notificado';
  return 'naoConcernido';
}

export interface ResultadoAcao { ok: boolean; texto: string }

/**
 * Aplica a ação do órgão `por`. Não altera nada se a ação não couber no estado (ok = false, com o motivo),
 * para a interface mostrar a recusa e a linha do tempo registrar a tentativa.
 */
export function aplicar(r: RegistroHandoff, acao: AcaoHandoff, por: string, tS: number, para?: string): ResultadoAcao {
  const nao = (m: string) => ({ ok: false, texto: m });
  switch (acao) {
    case 'oferecer':
      if (r.controle !== por) return nao(`${por} não tem o controle (está com ${r.controle})`);
      if (r.oferta) return nao(`já há oferta em aberto para ${r.oferta.para}`);
      if (r.aceito) return nao(`aguardando transferência de comunicação para ${r.aceito.para}`);
      if (!para || para === por) return nao('órgão de destino inválido');
      r.oferta = { de: por, para, tS };
      return { ok: true, texto: `handoff oferecido ${por} → ${para}` };
    case 'aceitar': {
      if (r.oferta?.para !== por) return nao(`não há oferta para ${por}`);
      const { de } = r.oferta;
      r.controle = por; r.aceito = { de, para: por, tS }; r.oferta = undefined;
      return { ok: true, texto: `handoff aceito por ${por} (de ${de}); comunicação ainda com ${de}` };
    }
    case 'recusar': {
      if (r.oferta?.para !== por) return nao(`não há oferta para ${por}`);
      const { de } = r.oferta; r.oferta = undefined;
      return { ok: true, texto: `handoff recusado por ${por}; controle segue com ${de}` };
    }
    case 'retomar': {
      if (r.oferta?.de !== por) return nao(`${por} não tem oferta em aberto`);
      const { para: p } = r.oferta; r.oferta = undefined;
      return { ok: true, texto: `oferta a ${p} retomada por ${por}` };
    }
    case 'transferirCom': {
      if (r.aceito?.de !== por) return nao(`${por} não tem aeronave aceita por outro órgão para transferir`);
      const { para: p } = r.aceito;
      r.comunicacao = p; r.liberado = por; r.aceito = undefined;
      return { ok: true, texto: `comunicação transferida ${por} → ${p}` };
    }
  }
}
