/** Linha do tempo de eventos (transferências, alertas, instruções, decisões), sempre com horário. */
export type TipoEvento = 'transferencia' | 'handoff' | 'coordenacao' | 'stca' | 'esteira' | 'instrucao' | 'sistema' | 'ocorrencia';
export interface Evento { tSimS: number; horaReal: string; tipo: TipoEvento; texto: string; dados?: Record<string, unknown> }

export class LogEventos {
  private itens: Evento[] = [];
  /** Evita repetir o mesmo alerta a cada varredura: só registra quando a chave aparece (borda de subida). */
  private ativos = new Set<string>();
  add(tSimS: number, tipo: TipoEvento, texto: string, dados?: Record<string, unknown>): Evento {
    const e = { tSimS, horaReal: new Date().toISOString(), tipo, texto, dados };
    this.itens.push(e);
    return e;
  }
  /** Registra só alertas novos; chaves que sumiram são liberadas para registrar de novo. */
  alertas(tSimS: number, tipo: TipoEvento, chaves: Map<string, string>): void {
    for (const [k, texto] of chaves) if (!this.ativos.has(k)) this.add(tSimS, tipo, texto, { chave: k });
    for (const k of [...this.ativos]) if (k.startsWith(tipo + ':') && !chaves.has(k)) this.ativos.delete(k);
    for (const k of chaves.keys()) this.ativos.add(k);
  }
  lista(filtro?: TipoEvento): readonly Evento[] { return filtro ? this.itens.filter(e => e.tipo === filtro) : this.itens; }
}
