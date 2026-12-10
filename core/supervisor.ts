/**
 * Posição supervisor, fase F1 (docs/supervisor_f1.md): configuração de setores (abrir e agrupar), carga de cada
 * console com NRef e NPico, níveis de alerta, recomendação de abertura e LRO eletrônico só com códigos.
 * Núcleo sem desenho; a tela fica em ui/supervisor_ui.ts.
 *
 * Princípio do projeto: tudo aqui é EVIDÊNCIA para o supervisor decidir. Nenhuma ação é automática (a
 * recomendação não abre setor sozinha) e nada é critério de aprovação ou reprovação.
 *
 * Fontes (conferir edição vigente):
 *  - MCA 100-26 (2025): NRef = número ótimo de aeronaves em controle simultâneo sem sobrecarga (cap. 1, XXVIII);
 *    NPico por no máximo 19 min em 1 h a partir de quando o NRef é ultrapassado; NRef ultrapassado por mais de
 *    19 min ou NPico superado → medidas ATFM (XXIX); saturação (XXXV); agrupamento sem valor declarado adota o
 *    menor NRef e NPico dos setores dele (Anexo IV, NOTA ao 3.3.1); pares NRef/NPico pelo T (Anexo IV, Tab. 17–19).
 *  - ICA 100-22 (2023), 5.2.1.5 a 5.2.1.8: gestão dinâmica da capacidade pela configuração de setores
 *    (agrupar e desagrupar) antes de medida ATFM.
 *  - ICA 63-33 (2023), 1.3.43: LRO, livro dos órgãos ATC para todas as ocorrências do turno; ICA 81-4 (2026),
 *    cap. 1, XXVII: toda ocorrência de tráfego aéreo é registrada em LRO.
 */
import tabelas from '../data/capacidade_setor.json';
import { PARAM_EFETIVO } from './efetivo';

export type TipoSetor = 'ACC' | 'APP' | 'APP_FINAL';
export interface Capacidade { nref: number; npico: number }
type Linha = [number, number, number, number];
const TAB = tabelas as unknown as Record<TipoSetor, Linha[]> & { duracao_max_npico_min: number };

/**
 * Parâmetros da F1. Os de projeto são para validar com o supervisor (docs/supervisor_f1.md, seção 5).
 * - horizonteMin, margemAmarelo: projeto.
 * - duracaoNPicoMin: MCA 100-26 (19 min em 1 h).
 */
export const PARAM_SUPERVISOR = {
  /** Previsão de carga: próximos 20 min, de minuto em minuto. Projeto: tempo para preparar a abertura. */
  horizonteMin: 20,
  /** Amarelo também quando a carga está a 1 aeronave do NRef (no limite). Projeto. */
  margemAmarelo: 1,
  /** Tempo máximo acima do NRef (até o NPico) em 1 h. MCA 100-26. */
  duracaoNPicoMin: TAB.duracao_max_npico_min,
};

/** Par NRef/NPico pelo tempo médio de permanência T (min), na tabela do tipo de setor (MCA 100-26, Anexo IV). */
export function capacidadePorT(tipo: TipoSetor, tMin: number): Capacidade {
  const tab = TAB[tipo], t = Math.round(tMin);
  const l = tab.find(([de, ate]) => t >= de && t <= ate) ?? (t < tab[0][0] ? tab[0] : tab[tab.length - 1]);
  return { nref: l[2], npico: l[3] };
}
/** Tipo do setor pelo nome do órgão (ACC-… / APP-…). Setor final de APP: lista vazia na F1 (a informar pelo órgão). */
export const SETORES_FINAIS: string[] = [];
export function tipoSetor(setor: string): TipoSetor {
  if (SETORES_FINAIS.includes(setor)) return 'APP_FINAL';
  return setor.startsWith('ACC') ? 'ACC' : 'APP';
}
/**
 * Capacidade de um setor isolado. T = estimativa do projeto por tipo (data/efetivo_orgaos.json: APP 600 s, ACC
 * 1200 s) até o órgão informar o T de cada setor ou os valores declarados.
 */
export function capacidadeSetor(setor: string): Capacidade {
  const tipo = tipoSetor(setor), T = (PARAM_EFETIVO.tipos as Record<string, { T: number }>)[tipo === 'ACC' ? 'ACC' : 'APP'].T;
  return capacidadePorT(tipo, T / 60);
}
/** Agrupamento sem valor declarado: o menor NRef e o menor NPico dos setores dele (MCA 100-26, Anexo IV). */
export function capacidadeConsole(setores: string[]): Capacidade {
  const cs = setores.map(capacidadeSetor);
  return { nref: Math.min(...cs.map(c => c.nref)), npico: Math.min(...cs.map(c => c.npico)) };
}

export type Nivel = 'verde' | 'amarelo' | 'vermelho';
/**
 * Nível de alerta (definição do idealizador, 10/12/2026: vermelho acima do NRef):
 * - vermelho: agora acima do NRef;
 * - amarelo: agora até o NRef, mas a `margemAmarelo` dele, ou a previsão passa do NRef no horizonte;
 * - verde: o resto.
 */
export function nivelAlerta(nAgora: number, prevMax: number, nref: number, p = PARAM_SUPERVISOR): Nivel {
  if (nAgora > nref) return 'vermelho';
  if (nAgora >= nref - p.margemAmarelo || prevMax > nref) return 'amarelo';
  return 'verde';
}

// ---------------- configuração de setores ----------------
export const nomeConsole = (setores: string[]) => setores.join(' + ');
/** Rótulo curto para a tela: "APP-SP 01+02+03" até 3 setores do mesmo órgão; "APP-SP (13 setores)" acima disso. */
export function rotuloConsole(setores: string[]): string {
  if (setores.length === 1) return setores[0];
  const orgs = [...new Set(setores.map(s => s.split(' ')[0]))];
  if (orgs.length > 1) return setores.length <= 2 ? setores.join(' + ') : `${setores.length} setores (${orgs.join(', ')})`;
  return setores.length <= 3 ? `${orgs[0]} ${setores.map(s => s.split(' ').slice(1).join(' ')).join('+')}` : `${orgs[0]} (${setores.length} setores)`;
}
const orgaoDe = (s: string) => s.split(' ')[0];
export interface Resultado { ok: boolean; texto: string }

/**
 * Consoles abertos: cada setor da área em exatamente um console. Abrir = tirar o setor do console agrupado e pôr
 * num console só dele; agrupar = juntar dois consoles do mesmo órgão. Setores do console do aluno (`travados`)
 * não mudam pela F1 (a configuração do aluno é da tela do controlador).
 */
export class ConfiguracaoSetores {
  consoles: string[][];
  constructor(setores: string[], public travados: string[] = []) {
    // início: o console do aluno como está; os demais setores agrupados por órgão (um console por órgão)
    const livres = setores.filter(s => !travados.includes(s)), porOrgao = new Map<string, string[]>();
    for (const s of livres) porOrgao.set(orgaoDe(s), [...(porOrgao.get(orgaoDe(s)) ?? []), s]);
    this.consoles = [...(travados.length ? [setores.filter(s => travados.includes(s))] : []), ...porOrgao.values()];
  }
  consoleDe(setor: string) { return this.consoles.find(c => c.includes(setor)); }
  private travado(c: string[]) { return c.some(s => this.travados.includes(s)); }
  abrir(setor: string): Resultado {
    const c = this.consoleDe(setor);
    if (!c) return { ok: false, texto: `${setor}: setor fora da área` };
    if (this.travado(c)) return { ok: false, texto: `${setor} está no console do aluno: mude pela tela do controlador` };
    if (c.length === 1) return { ok: false, texto: `${setor} já está aberto (console só dele)` };
    c.splice(c.indexOf(setor), 1); this.consoles.push([setor]);
    return { ok: true, texto: `${setor} aberto; ${nomeConsole(c)} segue agrupado` };
  }
  agrupar(setor: string, com: string): Resultado {
    const a = this.consoleDe(setor), b = this.consoleDe(com);
    if (!a || !b) return { ok: false, texto: 'setor fora da área' };
    if (a === b) return { ok: false, texto: `${setor} e ${com} já estão no mesmo console` };
    if (orgaoDe(setor) !== orgaoDe(com)) return { ok: false, texto: 'só se agrupam setores do mesmo órgão' };
    if (this.travado(a) || this.travado(b)) return { ok: false, texto: 'console do aluno: mude pela tela do controlador' };
    b.push(...a); this.consoles.splice(this.consoles.indexOf(a), 1);
    return { ok: true, texto: `${nomeConsole(a)} agrupado com ${com}: ${nomeConsole(b)}` };
  }
}

// ---------------- carga, alerta e recomendação ----------------
export interface CargaSetor { setor: string; nAgora: number; prevMax: number }
export interface CargaConsole {
  setores: string[]; nome: string; travado: boolean;
  nAgora: number; prev: number[]; prevMax: number; minutosAteNRef: number | null;
  nref: number; npico: number; nivel: Nivel;
  /** Minutos acima do NRef na última hora de simulação (amostra de 1 min). */
  acimaNRefMin: number; acimaNPico: boolean; saturacao: boolean;
  recomendacao: string | null; abrir: string | null;
  porSetor: CargaSetor[];
}

/**
 * Monitor de carga: soma as contagens dos setores por console, aplica o nível e guarda, por console, os minutos
 * acima do NRef na última hora (regra dos 19 min). Mudou a composição do console, o histórico dele recomeça.
 */
export class MonitorCarga {
  private hist = new Map<string, { tS: number; acima: boolean }[]>();
  constructor(public p = PARAM_SUPERVISOR) {}

  /**
   * `agora`: aeronaves em controle por setor; `prev`: previsão por setor, uma contagem por minuto do horizonte.
   */
  avaliar(tS: number, cfg: ConfiguracaoSetores, agora: Map<string, number>, prev: Map<string, number[]>): CargaConsole[] {
    const H = this.p.horizonteMin;
    return cfg.consoles.map(setores => {
      const { nref, npico } = capacidadeConsole(setores), nome = nomeConsole(setores);
      const porSetor = setores.map(s => ({ setor: s, nAgora: agora.get(s) ?? 0, prevMax: Math.max(0, ...(prev.get(s) ?? [])) }));
      const nAgora = porSetor.reduce((t, s) => t + s.nAgora, 0);
      const pv = Array.from({ length: H }, (_, k) => setores.reduce((t, s) => t + (prev.get(s)?.[k] ?? 0), 0));
      const prevMax = Math.max(0, ...pv), k = pv.findIndex(v => v > nref);
      // histórico de 1 min: minutos acima do NRef na última hora
      const h = this.hist.get(nome) ?? [];
      if (!h.length || tS - h[h.length - 1].tS >= 60) h.push({ tS, acima: nAgora > nref });
      while (h.length && tS - h[0].tS >= 3600) h.shift();
      this.hist.set(nome, h);
      const acimaNRefMin = h.filter(x => x.acima).length, acimaNPico = nAgora > npico;
      // saturação é do momento: acima do NPico, ou acima do NRef depois de mais de 19 min acima dele na hora
      const saturacao = acimaNPico || (nAgora > nref && acimaNRefMin > this.p.duracaoNPicoMin);
      const nivel = nivelAlerta(nAgora, prevMax, nref, this.p), travado = setores.some(s => cfg.travados.includes(s));
      // recomendação: console agrupado em vermelho, ou que vai passar do NRef → abrir o setor de maior carga prevista
      let recomendacao: string | null = null, abrir: string | null = null;
      if (nivel !== 'verde' && (nAgora > nref || prevMax > nref)) {
        const rot = rotuloConsole(setores), dur = this.p.duracaoNPicoMin;
        const motivo = nAgora > nref ? `${nAgora} agora${prevMax > nAgora ? `, até ${prevMax} previstas` : ''}` : `${prevMax} previstas em ${k + 1} min`;
        if (setores.length > 1 && !travado) {
          abrir = [...porSetor].sort((a, b) => b.prevMax + b.nAgora - (a.prevMax + a.nAgora) || a.setor.localeCompare(b.setor))[0].setor;
          recomendacao = `Abrir ${abrir}: ${rot} com ${motivo} > NRef ${nref}`;
        } else if (setores.length > 1) recomendacao = `Console do aluno com ${motivo} > NRef ${nref}: avaliar abrir setor pela tela do controlador`;
        else if (saturacao) recomendacao = `${rot}: saturação (MCA 100-26) e o setor já está aberto sozinho — medidas ATFM com o CGNA/FMC`;
        else recomendacao = `${rot} aberto sozinho com ${motivo} > NRef ${nref}: até ${dur} min/h até o NPico ${npico}; depois, medidas ATFM`;
      }
      return { setores, nome, travado, nAgora, prev: pv, prevMax, minutosAteNRef: k < 0 ? null : k + 1, nref, npico, nivel,
        acimaNRefMin, acimaNPico, saturacao, recomendacao, abrir, porSetor };
    });
  }
}

// ---------------- LRO eletrônico só com códigos ----------------
/**
 * Códigos do LRO da F1 — LISTA DE PROJETO, a validar com o supervisor; o modelo de LRO do órgão prevalece.
 * Só códigos: sem texto livre e sem nome de pessoa (regra F4 do projeto). Pessoa = código da escala.
 */
export const CODIGOS_LRO: Record<string, string> = {
  ABS: 'Abertura de setor (desagrupamento)',
  AGS: 'Agrupamento de setores',
  VRM: 'Carga acima do NRef (vermelho)',
  SAT: 'Saturação: NRef por mais de 19 min na hora ou acima do NPico',
  NRM: 'Carga normalizada (até o NRef por 1 min)',
  ATF: 'Medida ATFM pedida ao CGNA/FMC',
  PSV: 'Passagem de serviço na posição',
  OCT: 'Ocorrência de tráfego aéreo',
  RAD: 'Radar: falha ou degradação',
  ADS: 'Estação ADS-B: falha ou degradação',
  VHF: 'Comunicação VHF: falha ou degradação',
  RED: 'Rede: falha ou degradação',
  CON: 'Console ou monitor: falha',
  FPL: 'Plano de voo (sistema): falha',
  MET: 'Meteorologia significativa',
  RTN: 'Retorno à normalidade (equipamento)',
};
/** Código de pessoa (escala): 2 a 6 letras e algarismos, com ao menos um algarismo (um nome não passa). */
export const OPERADOR_OK = /^(?=.*\d)[A-Z0-9]{2,6}$/;
export interface RegistroLRO { tS: number; orgao: string; codigo: string; local: string; operador: string; auto: boolean }
/** Órgão de um local: o 1º termo do nome ("APP-SP 05" → APP-SP; "APP-SP" → APP-SP); console com órgãos diferentes → "A/B". */
export function orgaoDoLocal(local: string): string {
  return [...new Set(local.split(' + ').map(x => x.split(' ')[0]))].join('/');
}

/**
 * LRO de cada órgão (ICA 63-33, 1.3.43: o livro é dos órgãos ATC): cada registro leva o órgão do local; a tela e o CSV
 * mostram só os órgãos da função (supervisor e chefe: o seu; instrutor: os 4).
 */
export class LRO {
  registros: RegistroLRO[] = [];
  /** `locais`: o órgão inteiro (ex.: "APP-SP") e os setores dele. */
  constructor(private locais: () => string[]) {}
  /** Registro manual: código da lista, local conhecido (órgão ou setor), operador por código. */
  registrar(tS: number, codigo: string, local: string, operador: string): Resultado {
    const op = operador.trim().toUpperCase();
    if (!CODIGOS_LRO[codigo]) return { ok: false, texto: `código ${codigo} fora da lista` };
    if (!OPERADOR_OK.test(op)) return { ok: false, texto: 'operador: só o código da escala (ex.: C07), nunca o nome' };
    if (!this.locais().includes(local)) return { ok: false, texto: `local ${local} desconhecido` };
    this.registros.push({ tS, orgao: orgaoDoLocal(local), codigo, local, operador: op, auto: false });
    return { ok: true, texto: `${codigo} registrado no LRO do ${orgaoDoLocal(local)}` };
  }
  /** Registro do sistema (alertas e ações do painel): mesmo formato, operador "AUTO" se não houver. */
  auto(tS: number, codigo: string, local: string, operador = 'AUTO') { this.registros.push({ tS, orgao: orgaoDoLocal(local), codigo, local, operador, auto: true }); }
  /** Registros dos órgãos pedidos (sem filtro: todos). */
  doOrgao(orgaos?: string[]): RegistroLRO[] { return orgaos ? this.registros.filter(r => r.orgao.split('/').some(o => orgaos.includes(o))) : this.registros; }
  /** CSV (separador ";", como o Excel em pt-BR): hora da simulação, órgão, código, descrição, local, operador, origem. */
  csv(orgaos?: string[]): string {
    const hh = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map(v => String(v).padStart(2, '0')).join(':');
    return ['T+;orgao;codigo;descricao;local;operador;origem', ...this.doOrgao(orgaos).map(r => [hh(r.tS), r.orgao, r.codigo, CODIGOS_LRO[r.codigo], r.local, r.operador, r.auto ? 'sistema' : 'supervisor'].join(';'))].join('\n');
  }
}

/**
 * Registro automático dos alertas no LRO, sem repetir:
 * - VRM ao entrar no vermelho (acima do NRef); SAT ao entrar em saturação;
 * - NRM quando sai do vermelho e fica até o NRef por `confirmaS` (oscilação em torno do NRef não gera linhas);
 * - abrir um setor não cria alerta novo no console que ficou: ele herda o estado do console de que tem mais da
 *   metade dos setores; o setor aberto começa do zero (se já entra acima do NRef, VRM próprio).
 * Devolve os registros novos.
 */
export class AlertasLRO {
  private est = new Map<string, { setores: string[]; alerta: boolean; sat: boolean; foraDesde: number | null }>();
  /** Confirmação do retorno ao NRef: 60 s. Projeto. */
  constructor(public confirmaS = 60) {}
  avaliar(tS: number, cargas: CargaConsole[], lro: LRO): RegistroLRO[] {
    const n0 = lro.registros.length, ant = [...this.est.values()], novo = new Map<string, typeof ant[number]>();
    for (const c of cargas) {
      let e = this.est.get(c.nome);
      if (!e) {
        const pais = ant.filter(a => c.setores.filter(x => a.setores.includes(x)).length * 2 > a.setores.length);
        e = { setores: c.setores, alerta: pais.some(a => a.alerta), sat: pais.some(a => a.sat), foraDesde: null };
      }
      if (c.nivel === 'vermelho') { e.foraDesde = null; if (!e.alerta) { lro.auto(tS, 'VRM', c.nome); e.alerta = true; } }
      if (c.saturacao && !e.sat) { lro.auto(tS, 'SAT', c.nome); e.sat = true; }
      if (c.nivel !== 'vermelho' && e.alerta) {
        e.foraDesde ??= tS;
        if (tS - e.foraDesde >= this.confirmaS) { lro.auto(tS, 'NRM', c.nome); e.alerta = e.sat = false; e.foraDesde = null; }
      }
      novo.set(c.nome, e);
    }
    this.est = novo;
    return lro.registros.slice(n0);
  }
}
