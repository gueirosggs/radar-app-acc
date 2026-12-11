/**
 * Alarme sonoro dos alertas de conflito (pedido do idealizador, 11/12/2026): o alerta visual vem com som em dois
 * níveis, na lógica de cor do cockpit e do TCAS/ACAS II:
 * - AMARELO (cautela, brando): conflito PREVISTO (STCA 'previsto') ou esteira — um aviso curto quando o alerta
 *   aparece (como o TA do TCAS, que soa uma vez: "Traffic, traffic").
 * - VERMELHO (ação imediata): PERDA de separação (STCA 'perda') — repete a cada `REPETE_S` enquanto durar e não
 *   for reconhecido (como o RA, que insiste até o fim do conflito).
 * Fontes da convenção de cores (conferir edição vigente): 14 CFR 25.1322 e FAA AC 25.1322-1 (vermelho = warning,
 * ação imediata; âmbar = caution, ação subsequente; alerta de warning com som); ICAO Anexo 10 Vol IV, cap. 4
 * (ACAS II: TA = aviso de tráfego; RA = aviso de resolução). Ressalva: o TCAS é de bordo; no órgão ATC o alerta
 * equivalente é o STCA (EUROCONTROL STCA Specification), cuja forma sonora é escolha local. Aqui: escolha de projeto.
 * Só decide QUANDO tocar; o som em si é da interface (ui/som.ts). Sem efeito na avaliação (só evidência).
 */
export type NivelSom = 'amarelo' | 'vermelho';
export const REPETE_S = 3;   // repetição do vermelho (s de simulação)

export interface ParAlerta { chave: string; nivel: 'perda' | 'previsto' | 'esteira' }

export class AlarmeSonoro {
  private ativos = new Map<string, ParAlerta['nivel']>();
  private ultimoVermelho = -Infinity;
  private reconhecidos = new Set<string>();

  /** Recebe os alertas do passo (já filtrados para o console) e devolve o som a tocar agora, ou null. */
  avaliar(alertas: ParAlerta[], tS: number): NivelSom | null {
    const agora = new Map(alertas.map(a => [a.chave, a.nivel]));
    let novoAmarelo = false, novoVermelho = false;
    for (const [k, n] of agora) {
      const antes = this.ativos.get(k);
      if (n === 'perda' && antes !== 'perda') { novoVermelho = true; this.reconhecidos.delete(k); }
      else if (n !== 'perda' && antes === undefined) novoAmarelo = true;
    }
    for (const k of this.reconhecidos) if (agora.get(k) !== 'perda') this.reconhecidos.delete(k);
    this.ativos = agora;
    const vermelhos = [...agora].filter(([k, n]) => n === 'perda' && !this.reconhecidos.has(k));
    if (vermelhos.length && (novoVermelho || tS - this.ultimoVermelho >= REPETE_S)) { this.ultimoVermelho = tS; return 'vermelho'; }
    return novoAmarelo ? 'amarelo' : null;
  }

  /** Reconhecer: silencia os vermelhos ativos até saírem e voltarem (o visual continua). */
  reconhecer() { for (const [k, n] of this.ativos) if (n === 'perda') this.reconhecidos.add(k); }

  get vermelhosAtivos() { return [...this.ativos].filter(([k, n]) => n === 'perda' && !this.reconhecidos.has(k)).length; }
}
