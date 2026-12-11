/**
 * ACAS (TCAS II) simplificado, registro de ocorrências e pacote de revisualização radar.
 *
 * O TCAS é equipamento DE BORDO: o controlador não vê o TA/RA na tela, sabe dele pelo piloto (MCA 100-16/2025,
 * art. 69: "TCAS RA"; art. 72: "livre de conflito, reassumido FL…"). No simulador o motor calcula o TA/RA de cada
 * aeronave equipada, registra a ocorrência e guarda os plotes para a revisualização (como a gravação radar que o
 * órgão preserva para a apuração).
 *
 * Limiares do TCAS II versão 7.1 por nível de sensibilidade (SL): FAA, "Introduction to TCAS II Version 7.1"
 * (2011), tabela 3; ICAO Anexo 10 Vol IV cap. 4 — conferir edição vigente. Simplificações (escolhas de projeto):
 * altura sobre o aeródromo mais próximo em vez do radioaltímetro; tau de distância modificado e tau vertical
 * sem a lógica de "horizontal miss distance filter"; RA só de sentido (subir/descer), sem reversão nem
 * coordenação; equipados: tipos de esteira M, H e J (ACAS II obrigatório na aviação comercial — ICAO Anexo 6
 * Parte I, 6.18; RBAC 121 — conferir).
 *
 * Classificação PRELIMINAR (evidência, nunca veredito; a classificação oficial é da apuração — ICA 81-1 e RICEA):
 * ICA 81-4/2026, art. 4º:
 *  - X, risco crítico: distâncias horizontal e vertical iguais ou inferiores a 0,5 NM e 500 ft (no mesmo instante);
 *  - XI, risco potencial: separação menor que o mínimo (horizontal radar E vertical) sem atingir o crítico;
 *  - sem perda de separação: TA/RA com o mínimo mantido — fica registrada como ocorrência a apurar.
 */
import type { Aeronave } from './sim';
import { distancia, rad } from './geo';

export interface NivelSensibilidade { sl: number; tauTA: number; tauRA: number | null; dmodTA: number; dmodRA: number | null; zthrTA: number; zthrRA: number | null }
/** Tabela 3 do TCAS II v7.1 (FAA, 2011). Altura em ft sobre o solo (aqui: sobre o aeródromo mais próximo). */
export function nivelSensibilidade(alturaFt: number, altFt: number): NivelSensibilidade {
  if (alturaFt < 1000) return { sl: 2, tauTA: 20, tauRA: null, dmodTA: 0.30, dmodRA: null, zthrTA: 850, zthrRA: null };
  if (alturaFt < 2350) return { sl: 3, tauTA: 25, tauRA: 15, dmodTA: 0.33, dmodRA: 0.20, zthrTA: 850, zthrRA: 600 };
  if (altFt < 5000) return { sl: 4, tauTA: 30, tauRA: 20, dmodTA: 0.48, dmodRA: 0.35, zthrTA: 850, zthrRA: 600 };
  if (altFt < 10000) return { sl: 5, tauTA: 40, tauRA: 25, dmodTA: 0.75, dmodRA: 0.55, zthrTA: 850, zthrRA: 600 };
  if (altFt < 20000) return { sl: 6, tauTA: 45, tauRA: 30, dmodTA: 1.00, dmodRA: 0.80, zthrTA: 850, zthrRA: 600 };
  if (altFt < 42000) return { sl: 7, tauTA: 48, tauRA: 35, dmodTA: 1.30, dmodRA: 1.10, zthrTA: 850, zthrRA: 700 };
  return { sl: 7, tauTA: 48, tauRA: 35, dmodTA: 1.30, dmodRA: 1.10, zthrTA: 1200, zthrRA: 800 };
}

const vel = (a: Aeronave) => ({ vx: a.gsKt * Math.sin(rad(a.proa)) / 3600, vy: a.gsKt * Math.cos(rad(a.proa)) / 3600 });   // NM/s
export const razaoVertical = (a: Aeronave) => (a.altAlvoFt === a.altFt ? 0 : Math.sign(a.altAlvoFt - a.altFt) * a.razaoVerticalFpm / 60);   // ft/s

export type Aviso = 'TA' | 'RA';
export interface AvisoAcas { proprio: string; intruso: string; aviso: Aviso; sentido?: 'SUBIR' | 'DESCER'; sl: number; rNm: number; dhFt: number }

/** Aviso da aeronave `p` (equipada) em relação a `q`. `alturaP` = altura de `p` sobre o solo (ft). */
export function avisoPar(p: Aeronave, q: Aeronave, alturaP: number, raAtivo = false): AvisoAcas | null {
  const s = nivelSensibilidade(alturaP, p.altFt);
  const dx = q.x - p.x, dy = q.y - p.y, r = Math.hypot(dx, dy);
  const vp = vel(p), vq = vel(q), dvx = vq.vx - vp.vx, dvy = vq.vy - vp.vy;
  const rr = r > 1e-6 ? (dx * dvx + dy * dvy) / r : 0;   // NM/s (negativo = aproximando)
  const dh = q.altFt - p.altFt, hdot = razaoVertical(q) - razaoVertical(p), adh = Math.abs(dh);
  const fechandoV = dh * hdot < 0;
  const teste = (tau: number, dmod: number, zthr: number) => {
    // tau modificado (distância): (r² − DMOD²)/(r·|ṙ|), com DMOD como raio de proteção a baixa aproximação
    const horiz = r <= dmod || (rr < 0 && (r * r - dmod * dmod) / (r * -rr) <= tau);
    const vert = adh <= zthr || (fechandoV && adh / Math.abs(hdot) <= tau);
    return horiz && vert;
  };
  // RA já em curso: continua até a distância horizontal parar de diminuir ("clear of conflict" depois do ponto de
  // maior aproximação) — sem isto, a própria manobra desfaria o RA no teste vertical e ele piscaria
  const mantem = raAtivo && s.tauRA !== null && (rr < 0 || r <= s.dmodRA!);
  // filtro de distância de passagem (HMD, simplificado): sem RA novo se a passagem prevista no ponto de maior
  // aproximação fica além do DMOD do RA (limiar = DMOD: escolha de projeto; o TCAS II usa valor próprio por SL)
  const v2 = dvx * dvx + dvy * dvy, tcpa = v2 > 1e-9 ? Math.max(0, -(dx * dvx + dy * dvy) / v2) : 0;
  const hmd = Math.hypot(dx + dvx * tcpa, dy + dvy * tcpa);
  if (s.tauRA !== null && (mantem || (hmd <= s.dmodRA! && teste(s.tauRA, s.dmodRA!, s.zthrRA!)))) {
    // sentido: afastar do intruso (acima → descer; abaixo/igual → pela razão relativa)
    const sentido: 'SUBIR' | 'DESCER' = dh > 100 ? 'DESCER' : dh < -100 ? 'SUBIR' : (hdot > 0 ? 'DESCER' : 'SUBIR');
    return { proprio: p.id, intruso: q.id, aviso: 'RA', sentido, sl: s.sl, rNm: r, dhFt: dh };
  }
  if (teste(s.tauTA, s.dmodTA, s.zthrTA)) return { proprio: p.id, intruso: q.id, aviso: 'TA', sl: s.sl, rNm: r, dhFt: dh };
  return null;
}

export const equipado = (a: Aeronave) => a.esteira !== 'L';

/**
 * Resposta do piloto ao RA (roteiros com `respostaRa`). Fontes — conferir edição vigente:
 *  - reação: 5 s e cerca de 0,25 g no primeiro RA (OACI, carta AN 11/19-02/82, 2002, Anexo B; Doc 9863); 2,5 s e
 *    0,35 g só em RA de aumento de razão ou reversão (não modelados);
 *  - razão: 1.500 ft/min do RA de subida/descida (FAA, Introduction to TCAS II v7.1) — o motor muda a razão de uma
 *    vez, sem a aceleração de 0,25 g;
 *  - relato e papel do controle: Doc 4444 (16.ª ed., Emenda 14) 15.7.3.2 (não modificar a trajetória até "Clear of
 *    Conflict"), 15.7.3.3 (deixa de responder pela separação das afetadas até acusar o retorno ou dar nova
 *    autorização acusada), 12.3.1.2 r)–y) (TCAS RA / ROGER / CLEAR OF CONFLICT… / UNABLE, TCAS RA); a nota do 15.7.3.3
 *    remete o relato do piloto ao Doc 8168, Vol. I, Parte III, Seção 3, Cap. 3, 3.2 c) 4); MCA 100-16 (art. 69: "TCAS RA"; art. 71: "impossibilitado, aviso
 *    de resolução"; art. 72: "livre de conflito, (retornando / reassumido) FL…");
 *  - `relatoS` (12 s depois do RA): escolha de projeto ("tão logo possível", com a tripulação ocupada na manobra);
 *  - `retornoMaxS`: se o nível autorizado não é retomado em 180 s depois do fim do RA, o registro do RA é encerrado
 *    sem o relato "reassumido" (escolha de projeto).
 * Não modelado: RA de ajuste de razão ("adjust vertical speed"), reversão, inibição de "descer" perto do solo.
 */
export const PARAM_RA = { reacaoS: 5, razaoFpm: 1500, relatoS: 12, retornoMaxS: 180 };

/**
 * Avisos de todas as aeronaves equipadas. Pré-filtro: 15 NM e 5.000 ft — acima do alcance do TA no SL7 (τ 48 s com
 * ~1.000 kt de aproximação = 13,3 NM + DMOD 1,3 NM; 5.000 ft ≈ 48 s a 6.000 ft/min de aproximação vertical).
 */
export function avisosAcas(lista: Aeronave[], altura: (a: Aeronave) => number, raAtivo?: (proprio: string, intruso: string) => boolean): AvisoAcas[] {
  const out: AvisoAcas[] = [];
  for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
    const p = lista[i], q = lista[j];
    if (Math.abs(p.altFt - q.altFt) > 5000 || distancia(p.x, p.y, q.x, q.y) > 15) continue;
    for (const [a, b] of [[p, q], [q, p]] as const) {
      if (!equipado(a)) continue;
      const v = avisoPar(a, b, altura(a), raAtivo?.(a.id, b.id)); if (v) out.push(v);
    }
    // coordenação (modo S): os dois RAs do par no mesmo sentido → o de maior indicativo (no lugar do endereço
    // modo S, que o simulador não tem) inverte, como o TCAS II faz pelo enlace de coordenação
    const n = out.length;
    if (n >= 2 && out[n - 1].aviso === 'RA' && out[n - 2].aviso === 'RA' && out[n - 1].sentido === out[n - 2].sentido &&
        out[n - 1].intruso === out[n - 2].proprio && out[n - 2].intruso === out[n - 1].proprio) {
      const k = out[n - 1].proprio > out[n - 2].proprio ? n - 1 : n - 2;
      out[k] = { ...out[k], sentido: out[k].sentido === 'SUBIR' ? 'DESCER' : 'SUBIR' };
    }
  }
  return out;
}

// ---------------- ocorrências e revisualização ----------------
export type Classificacao = 'risco crítico' | 'risco potencial' | 'sem perda de separação';
/**
 * Correspondência com as categorias de AIRPROX da OACI (PANS-ATM, Doc 4444, 16.ª ed. com a Emenda 14, 16.3.2 e definições do cap. 1 — conferir edição vigente): A "risk of
 * collision", B "safety not assured", C "no risk of collision", D "risk not determined". A OACI NÃO fixa distâncias:
 * classifica pelo risco REAL (residual, depois da ação evasiva) na apuração. Os números 0,5 NM / 500 ft são do DECEA
 * (ICA 81-4/2026). Pela ICA, o indeterminado vira risco potencial; aqui o simulador sempre tem os dados, então D
 * não ocorre. Correspondência aproximada (escolha de projeto), só como referência para a apuração.
 */
export const CATEGORIA_ICAO: Record<Classificacao, string> = {
  'risco crítico': 'A — risk of collision',
  'risco potencial': 'B — safety not assured',
  'sem perda de separação': 'C — no risk of collision',
};
/**
 * Uma varredura gravada: [id, x, y, alt ft, gs kt, proa, órgão dono, sensor]. Sensor: 'R' = radar secundário
 * (SSR, modo C/S) — o único modelado hoje; 'A' = ADS-B fica reservado para a fase F4 (docs/gerencia_supervisor.md).
 */
export type PloteGravado = [string, number, number, number, number, number, string, 'R' | 'A'];
/** Sensor de vigilância do simulador (descrição que vai no pacote). */
export const SENSOR_VIGILANCIA = {
  tipo: 'Radar secundário de vigilância (SSR modo C/S), simulado',
  codigo: 'R',
  periodoVarreduraS: 4.5,
  adsb: 'ADS-B não modelado (previsto na fase F4); quando entrar, cada plote dirá a fonte (R ou A)',
} as const;
/**
 * Transcrição das comunicações (fonia) na janela da ocorrência. No simulador a fonia é a instrução digitada pelo
 * controlador e a fala do pseudopiloto (texto do log); não há áudio gravado nem enlace de dados (DCL/CPDLC).
 */
export interface Comunicacao { tS: number; tipo: string; texto: string; envolve: boolean; canal: 'fonia' }
export interface Quadro { tS: number; p: PloteGravado[] }

export interface Ocorrencia {
  id: string; par: [string, string];
  inicioS: number; fimS: number | null;
  /** Maior aviso no par: RA > TA > nenhum (ocorrência aberta só pela perda de separação). */
  aviso: Aviso | null; raSentidos: Record<string, string>;
  /** Menor distância horizontal (e a vertical no mesmo instante) e menor vertical com horizontal < mínimo. */
  menor: { tS: number; hNm: number; vFt: number };
  minimoNm: number; minimoFt: number;
  perdaS: number;   // segundos com perda de separação (horizontal E vertical abaixo do mínimo)
  orgaos: string[]; console: string | null;
  classificacao: Classificacao;
  /** Janela recortada para a revisualização (preenchida no fechamento). */
  quadros?: Quadro[];
  /** Transcrição da fonia na mesma janela (preenchida no fechamento). */
  comunicacoes?: Comunicacao[];
  sensor?: typeof SENSOR_VIGILANCIA;
}

export const PARAM_OCORRENCIA = {
  /** Fecha a ocorrência depois de tanto tempo sem aviso e sem perda (s); a revisualização vai até o fechamento. Projeto. */
  fechaAposS: 60,
  /** Revisualização: quanto antes do início (s). Projeto; ajustável para a apuração. */
  antesS: 120,
  /** Buffer de gravação radar (s). */
  bufferS: 900,
  /** Critério de risco crítico — ICA 81-4/2026 art. 4º, X (conferir). */
  criticoNm: 0.5, criticoFt: 500,
} as const;

export class RegistroOcorrencias {
  readonly lista: Ocorrencia[] = [];
  private abertas = new Map<string, Ocorrencia & { ultimoS: number }>();
  private quadros: Quadro[] = [];
  private seq = 1;
  /** Chamado no fechamento (o motor anexa a transcrição da fonia). */
  aoFechar?: (o: Ocorrencia) => void;

  /** Grava uma varredura (chamar a cada varredura radar). */
  gravar(tS: number, p: PloteGravado[]) {
    this.quadros.push({ tS, p });
    const lim = tS - PARAM_OCORRENCIA.bufferS;
    while (this.quadros.length && this.quadros[0].tS < lim) this.quadros.shift();
  }

  /**
   * Passo de 1 s. `pares`: pares com aviso ACAS ou perda de separação, com o mínimo aplicável.
   * Devolve as ocorrências abertas e fechadas neste passo (para o log).
   */
  passo(tS: number, avisos: AvisoAcas[], perdas: { a: string; b: string; hNm: number; vFt: number; minNm: number }[],
    dist: (a: string, b: string) => { hNm: number; vFt: number; minNm?: number } | null, donos: (id: string) => string, console: string | null) {
    const abertas: Ocorrencia[] = [], fechadas: Ocorrencia[] = [];
    const chave = (a: string, b: string) => [a, b].sort().join('×');
    const ativos = new Map<string, { aviso: Aviso | null; perda: boolean; minNm: number }>();
    for (const v of avisos) {
      const k = chave(v.proprio, v.intruso), x = ativos.get(k) ?? { aviso: null, perda: false, minNm: 3 };
      if (v.aviso === 'RA' || !x.aviso) x.aviso = v.aviso; ativos.set(k, x);
    }
    for (const p of perdas) { const k = chave(p.a, p.b), x = ativos.get(k) ?? { aviso: null, perda: false, minNm: p.minNm }; x.perda = true; x.minNm = p.minNm; ativos.set(k, x); }
    for (const [k, x] of ativos) {
      let o = this.abertas.get(k);
      if (!o) {
        const par = k.split('×') as [string, string];
        o = { id: `OC-${String(this.seq++).padStart(3, '0')}`, par, inicioS: tS, fimS: null, aviso: null, raSentidos: {}, menor: { tS, hNm: Infinity, vFt: Infinity },
          minimoNm: x.minNm, minimoFt: 1000, perdaS: 0, orgaos: [], console, classificacao: 'sem perda de separação', ultimoS: tS };
        this.abertas.set(k, o); abertas.push(o);
      }
      o.ultimoS = tS;
      if (x.aviso === 'RA' || (x.aviso && !o.aviso)) o.aviso = x.aviso;
      for (const v of avisos) if (v.aviso === 'RA' && chave(v.proprio, v.intruso) === k) o.raSentidos[v.proprio] = v.sentido!;
      if (x.perda) o.perdaS++;
      if (x.perda) o.minimoNm = Math.min(o.minimoNm, x.minNm);
    }
    // distância e órgãos de todas as abertas, a cada segundo
    for (const [k, o] of this.abertas) {
      const d = dist(o.par[0], o.par[1]);
      if (d) {
        // mínimo do par no instante (TMA 3 NM / rota 5 NM): sem ele, vale o da abertura
        if (d.minNm !== undefined) o.minimoNm = o.perdaS ? Math.min(o.minimoNm, d.minNm) : d.minNm;
        if (d.hNm < o.menor.hNm) o.menor = { tS, hNm: d.hNm, vFt: d.vFt };
        if (d.hNm <= PARAM_OCORRENCIA.criticoNm && d.vFt <= PARAM_OCORRENCIA.criticoFt) o.classificacao = 'risco crítico';
        else if (o.classificacao !== 'risco crítico' && d.hNm < o.minimoNm && d.vFt < o.minimoFt) o.classificacao = 'risco potencial';
        for (const id of o.par) { const g = donos(id); if (g && !o.orgaos.includes(g)) o.orgaos.push(g); }
      }
      if (!d || tS - o.ultimoS >= PARAM_OCORRENCIA.fechaAposS) {
        o.fimS = tS; this.abertas.delete(k);
        o.quadros = this.recortar(o.inicioS - PARAM_OCORRENCIA.antesS, tS); o.sensor = SENSOR_VIGILANCIA;
        const { ultimoS: _u, ...fixa } = o; void _u;
        this.aoFechar?.(fixa); this.lista.push(fixa); fechadas.push(fixa);
      }
    }
    return { abertas, fechadas };
  }

  /** Ocorrências ainda abertas (para o painel). */
  get emAndamento(): Ocorrencia[] { return [...this.abertas.values()]; }

  /** Fecha tudo (fim do exercício) e recorta com os quadros disponíveis. */
  encerrar(tS: number) {
    for (const [k, o] of this.abertas) {
      o.fimS = tS; o.quadros = this.recortar(o.inicioS - PARAM_OCORRENCIA.antesS, tS); o.sensor = SENSOR_VIGILANCIA;
      const { ultimoS: _u, ...fixa } = o; void _u; this.aoFechar?.(fixa); this.lista.push(fixa); this.abertas.delete(k);
    }
  }

  recortar(de: number, ate: number): Quadro[] { return this.quadros.filter(q => q.tS >= de && q.tS <= ate).map(q => ({ tS: q.tS, p: q.p.slice() })); }
}
