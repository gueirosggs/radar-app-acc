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
    return { ok: true, texto: `${setor} aberto; ${rotuloConsole(c)} segue agrupado` };
  }
  agrupar(setor: string, com: string): Resultado {
    const a = this.consoleDe(setor), b = this.consoleDe(com);
    if (!a || !b) return { ok: false, texto: 'setor fora da área' };
    if (a === b) return { ok: false, texto: `${setor} e ${com} já estão no mesmo console` };
    if (orgaoDe(setor) !== orgaoDe(com)) return { ok: false, texto: 'só se agrupam setores do mesmo órgão' };
    if (this.travado(a) || this.travado(b)) return { ok: false, texto: 'console do aluno: mude pela tela do controlador' };
    b.push(...a); this.consoles.splice(this.consoles.indexOf(a), 1);
    return { ok: true, texto: `${rotuloConsole(a)} agrupado com ${com}: ${rotuloConsole(b)}` };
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
  AGR: 'Posições de coordenador agrupadas (regiões de coordenação; MOP do órgão)',
  DGR: 'Posições de coordenador desagrupadas (regiões de coordenação; MOP do órgão)',
  AVN: 'Aviso de NRef ao supervisor (assistente ou coordenador)',
  PAB: 'Proposta de abrir setor ao supervisor (assistente ou coordenador)',
  CIE: 'Supervisor ciente do aviso',
  PRC: 'Proposta recusada pelo supervisor',
  SPR: 'Aviso ou proposta superado: a configuração mudou antes da resposta',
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
  CNF: 'LRO conferido pelo Chefe de Equipe até este registro',
};
/**
 * Códigos que só nascem de uma ação do painel (coordenação, avisos, respostas, conferência): ficam fora da lista do
 * registro manual, para o LRO não dizer o que a configuração não fez.
 */
export const CODIGOS_DE_ACAO = ['AGR', 'DGR', 'AVN', 'PAB', 'CIE', 'PRC', 'SPR', 'CNF'];
/** Quem registrou: o sistema ou a função (coluna "origem" do CSV). Chefe de Equipe registra em campo próprio (MOP do APP-SP, 4.1). */
export type Origem = 'sistema' | 'supervisor' | 'chefe de equipe' | 'instrutor' | 'coordenador' | 'assistente';
/** Código de pessoa (escala): 2 a 6 letras e algarismos, com ao menos um algarismo (um nome não passa). */
export const OPERADOR_OK = /^(?=.*\d)[A-Z0-9]{2,6}$/;
export interface RegistroLRO { tS: number; orgao: string; codigo: string; local: string; operador: string; auto: boolean; origem: Origem }
/** Órgão de um local: o 1º termo do nome ("APP-SP 05" → APP-SP; "APP-SP" → APP-SP); console com órgãos diferentes → "A/B". */
export function orgaoDoLocal(local: string): string {
  return [...new Set(local.split(' + ').map(x => x.split(' ')[0]))].join('/');
}

/**
 * LRO de cada órgão (ICA 63-33, 1.3.43: o livro é dos órgãos ATC): cada registro leva o órgão do local e a origem (quem
 * registrou). A tela e o CSV mostram só os órgãos da função (supervisor e chefe: o seu; instrutor: os 4).
 */
export class LRO {
  registros: RegistroLRO[] = [];
  /** `locais`: o órgão inteiro (ex.: "APP-SP") e os setores dele. */
  constructor(private locais: () => string[]) {}
  /** Registro manual ou de ação do painel: código da lista, local conhecido (órgão, setor ou console "A + B"), operador por código. */
  registrar(tS: number, codigo: string, local: string, operador: string, origem: Origem = 'supervisor'): Resultado {
    const op = operador.trim().toUpperCase(), ls = this.locais();
    if (!CODIGOS_LRO[codigo]) return { ok: false, texto: `código ${codigo} fora da lista` };
    if (!OPERADOR_OK.test(op)) return { ok: false, texto: 'operador: só o código da escala (ex.: C07), nunca o nome' };
    if (!local.split(' + ').every(x => ls.includes(x))) return { ok: false, texto: `local ${local} desconhecido` };
    this.registros.push({ tS, orgao: orgaoDoLocal(local), codigo, local, operador: op, auto: false, origem });
    return { ok: true, texto: `${codigo} registrado no LRO do ${orgaoDoLocal(local)}` };
  }
  /**
   * Agrupamento (AGR) ou desagrupamento (DGR) de posições de coordenador, com a opção adotada no local: "APP-SP Leste/Sul"
   * (regiões que ficaram com um coordenador só) ou "APP-SP Norte" (região que ganhou coordenador). MOP do APP-RJ 2026/01,
   * 6.4.6 NOTA 1: registrar as decisões e as opções adotadas, com início e término (o par AGR → DGR dá os dois).
   */
  registrarCoordenacao(tS: number, codigo: 'AGR' | 'DGR', orgao: string, regioes: string[], operador: string, origem: Origem): Resultado {
    const op = operador.trim().toUpperCase();
    if (!OPERADOR_OK.test(op)) return { ok: false, texto: 'operador: só o código da escala (ex.: C07), nunca o nome' };
    if (!this.locais().includes(orgao) || !regioes.length) return { ok: false, texto: `órgão ${orgao} desconhecido` };
    this.registros.push({ tS, orgao, codigo, local: `${orgao} ${regioes.join('/')}`, operador: op, auto: false, origem });
    return { ok: true, texto: `${codigo} registrado no LRO do ${orgao}` };
  }
  /** Registro do sistema (alertas, avisos superados): mesmo formato, operador "AUTO" se não houver. */
  auto(tS: number, codigo: string, local: string, operador = 'AUTO') { this.registros.push({ tS, orgao: orgaoDoLocal(local), codigo, local, operador, auto: true, origem: 'sistema' }); }
  /**
   * Conferência do Chefe de Equipe (MOP do APP-SP 2026/01, 4.1: conferir e aprovar o que o supervisor inseriu no LRO;
   * havendo discrepância, inserir em campo próprio — aqui, registro com origem "chefe de equipe"). Grava CNF no órgão,
   * que cobre os registros anteriores do órgão. Recusa se não houver nada novo desde a última conferência.
   */
  conferir(tS: number, orgao: string, operador: string): Resultado {
    const op = operador.trim().toUpperCase();
    if (!OPERADOR_OK.test(op)) return { ok: false, texto: 'operador: só o código da escala (ex.: CH1), nunca o nome' };
    if (!this.locais().includes(orgao)) return { ok: false, texto: `órgão ${orgao} desconhecido` };
    const ini = this.ultimaConferencia(orgao) + 1, n = this.registros.slice(ini).filter(r => r.orgao.split('/').includes(orgao)).length;
    if (!n) return { ok: false, texto: `nada novo no LRO do ${orgao} desde a última conferência` };
    this.registros.push({ tS, orgao, codigo: 'CNF', local: orgao, operador: op, auto: false, origem: 'chefe de equipe' });
    return { ok: true, texto: `LRO do ${orgao} conferido: ${n} registro(s)` };
  }
  /** Posição (em `registros`) do último CNF do órgão; -1 sem conferência. */
  ultimaConferencia(orgao: string): number {
    for (let i = this.registros.length - 1; i >= 0; i--) if (this.registros[i].codigo === 'CNF' && this.registros[i].orgao === orgao) return i;
    return -1;
  }
  /** Registros dos órgãos pedidos (sem filtro: todos). */
  doOrgao(orgaos?: string[]): RegistroLRO[] { return orgaos ? this.registros.filter(r => r.orgao.split('/').some(o => orgaos.includes(o))) : this.registros; }
  /** CSV (separador ";", como o Excel em pt-BR): hora da simulação, órgão, código, descrição, local, operador, origem. */
  csv(orgaos?: string[]): string {
    const hh = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map(v => String(v).padStart(2, '0')).join(':');
    return ['T+;orgao;codigo;descricao;local;operador;origem', ...this.doOrgao(orgaos).map(r => [hh(r.tS), r.orgao, r.codigo, CODIGOS_LRO[r.codigo], r.local, r.operador, r.origem].join(';'))].join('\n');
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

// ---------------- funções do órgão: coordenador e assistente (F1b) ----------------
/**
 * Posições de controle ativas por posição coordenador: de 3 a 5 (MOP do APP-SP, 4.4.3 — documento do órgão, fora do
 * repositório; conferir edição vigente). Com menos de 3 posições abertas o MOP não pede coordenador.
 */
export const POSICOES_POR_COORDENADOR = { min: 3, max: 5 };
export interface Regiao { nome: string; consoles: string[][] }
const RUMOS = ['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'];
type Ponto = { x: number; y: number };
/** Centroide dos anéis de um setor (média dos centroides de cada anel, pesada pela área); null sem anéis. */
export function centroide(aneis: Ponto[][]): Ponto | null {
  let a = 0, x = 0, y = 0, n = 0, mx = 0, my = 0;
  for (const r of aneis) {
    let ar = 0, cx = 0, cy = 0;
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length], k = p.x * q.y - q.x * p.y;
      ar += k; cx += (p.x + q.x) * k; cy += (p.y + q.y) * k; mx += p.x; my += p.y; n++;
    }
    if (Math.abs(ar) > 1e-9) { a += Math.abs(ar) / 2; x += cx / (3 * ar) * Math.abs(ar) / 2; y += cy / (3 * ar) * Math.abs(ar) / 2; }
  }
  return a > 0 ? { x: x / a, y: y / a } : n ? { x: mx / n, y: my / n } : null;
}

/**
 * Regiões de coordenação do órgão na configuração atual. Quantas: uma por 3 a 5 posições de controle ativas (MOP).
 * Quais consoles em cada uma (critério de PROJETO, enquanto o órgão não informa as suas): consoles em ordem de
 * azimute do centro deles a partir do centro do órgão, cortados em fatias contíguas de tamanho equilibrado, começando
 * depois do maior vazio angular; nome pela direção média da fatia. `centro`: centro de um setor (x leste, y norte).
 */
export function regioesCoordenacao(consoles: string[][], centro: (setor: string) => Ponto | null): Regiao[] {
  if (!consoles.length) return [];
  const n = consoles.length, k = n <= POSICOES_POR_COORDENADOR.max ? 1 : Math.ceil(n / POSICOES_POR_COORDENADOR.max);
  if (k === 1) return [{ nome: 'Órgão inteiro', consoles: [...consoles] }];
  const media = (ps: Ponto[]) => ps.length ? { x: ps.reduce((t, p) => t + p.x, 0) / ps.length, y: ps.reduce((t, p) => t + p.y, 0) / ps.length } : { x: 0, y: 0 };
  const cOrgao = media(consoles.flat().map(centro).filter((p): p is Ponto => !!p));
  const az = consoles.map(c => { const p = media(c.map(centro).filter((q): q is Ponto => !!q)); return (Math.atan2(p.x - cOrgao.x, p.y - cOrgao.y) * 180 / Math.PI + 360) % 360; });
  const ordem = consoles.map((_, i) => i).sort((a, b) => az[a] - az[b] || a - b);
  let ini = 0, maior = -1;
  for (let i = 0; i < n; i++) {
    const vao = (az[ordem[(i + 1) % n]] - az[ordem[i]] + 360) % 360 || (n === 1 ? 360 : 0);
    if (vao > maior) { maior = vao; ini = (i + 1) % n; }
  }
  const seq = [...ordem.slice(ini), ...ordem.slice(0, ini)], base = Math.floor(n / k), extra = n % k;
  const regs: Regiao[] = []; let i = 0;
  for (let r = 0; r < k; r++) {
    const idx = seq.slice(i, i += base + (r < extra ? 1 : 0));
    const vx = idx.reduce((t, j) => t + Math.sin(az[j] * Math.PI / 180), 0), vy = idx.reduce((t, j) => t + Math.cos(az[j] * Math.PI / 180), 0);
    regs.push({ nome: RUMOS[Math.round(((Math.atan2(vx, vy) * 180 / Math.PI + 360) % 360) / 45) % 8], consoles: idx.map(j => consoles[j]) });
  }
  // direções repetidas: numera ("Sul 1", "Sul 2")
  for (const r of regs) { const mesmos = regs.filter(x => x.nome === r.nome); if (mesmos.length > 1) mesmos.forEach((x, q) => { x.nome = `${x.nome.replace(/ \d+$/, '')} ${q + 1}`; }); }
  return regs;
}

export type FuncaoAviso = 'ASSIST' | 'COORD';
export const NOME_FUNCAO: Record<FuncaoAviso, string> = { ASSIST: 'assistente', COORD: 'coordenador' };
export type EstadoAviso = 'pendente' | 'ciente' | 'aprovada' | 'recusada' | 'superado';
/** Aviso de NR (assistente ou coordenador → supervisor) ou proposta de abrir setor (`abrir`). */
export interface Aviso {
  id: number; tS: number; funcao: FuncaoAviso; operador: string; orgao: string; console: string;
  nAgora: number; prevMax: number; nref: number; minutosAteNRef: number | null; abrir: string | null;
  estado: EstadoAviso; resposta?: { tS: number; operador: string };
}

/**
 * Avisos e propostas para o supervisor. MOP do APP-RJ (documento do órgão): o assistente observa o NR do seu setor e
 * informa o coordenador ou o supervisor quando ele pode ser excedido, ou providencia o desagrupamento; o coordenador
 * observa o NR, informa o supervisor e participa do agrupamento e desagrupamento. Quem decide é o supervisor
 * (ICA 100-22, 5.2.1.5 a 5.2.1.8). Avisos, propostas e respostas entram no LRO (decisão do idealizador; MOP do
 * APP-SP 2026/01, 4.1: o Chefe de Equipe assegura o registro no LRO das ações com impacto operacional): o painel grava
 * AVN/PAB ao enviar e CIE/ABS/PRC/SPR na resposta. Esta classe só guarda a fila.
 */
export class CaixaAvisos {
  itens: Aviso[] = [];
  private seq = 0;
  enviar(tS: number, funcao: FuncaoAviso, operador: string, c: CargaConsole, abrir: string | null = null): Resultado {
    const op = operador.trim().toUpperCase(), rot = rotuloConsole(c.setores);
    if (!OPERADOR_OK.test(op)) return { ok: false, texto: 'operador: só o código da escala (ex.: A12), nunca o nome' };
    if (abrir && c.setores.length < 2) return { ok: false, texto: `${rot} tem um setor só: não há o que desagrupar` };
    if (abrir && !c.setores.includes(abrir)) return { ok: false, texto: `${abrir} não está em ${rot}` };
    if (this.itens.some(a => a.estado === 'pendente' && a.console === c.nome && !!a.abrir === !!abrir))
      return { ok: false, texto: `já há ${abrir ? 'proposta' : 'aviso'} pendente para ${rot}: aguarde o supervisor` };
    this.itens.push({ id: ++this.seq, tS, funcao, operador: op, orgao: orgaoDoLocal(c.nome), console: c.nome, nAgora: c.nAgora,
      prevMax: c.prevMax, nref: c.nref, minutosAteNRef: c.minutosAteNRef, abrir, estado: 'pendente' });
    return { ok: true, texto: abrir ? `proposta de abrir ${abrir} enviada ao supervisor` : `aviso de NR enviado: ${rot} com ${c.nAgora} agora, NR ${c.nref}` };
  }
  /** Resposta do supervisor: aviso → "ciente"; proposta → "aprovada" ou "recusada". */
  responder(id: number, tS: number, operador: string, decisao: 'ciente' | 'aprovada' | 'recusada'): Resultado {
    const a = this.itens.find(x => x.id === id), op = operador.trim().toUpperCase();
    if (!a) return { ok: false, texto: 'aviso não encontrado' };
    if (!OPERADOR_OK.test(op)) return { ok: false, texto: 'operador: só o código da escala (ex.: SUP1), nunca o nome' };
    if (a.estado !== 'pendente') return { ok: false, texto: `já respondido (${a.estado})` };
    if ((a.abrir === null) !== (decisao === 'ciente')) return { ok: false, texto: a.abrir ? 'proposta: aprovar ou recusar' : 'aviso: só dar ciência' };
    a.estado = decisao; a.resposta = { tS, operador: op };
    return { ok: true, texto: `${a.abrir ? 'proposta' : 'aviso'} do ${NOME_FUNCAO[a.funcao]} ${a.operador}: ${decisao}` };
  }
  /** Pendentes dos órgãos dados cujo console não existe mais (a configuração mudou): superados. Devolve os superados. */
  superar(tS: number, nomesAtuais: Set<string>, orgaos: string[]): Aviso[] {
    const out: Aviso[] = [];
    for (const a of this.doOrgao(orgaos)) if (a.estado === 'pendente' && !nomesAtuais.has(a.console)) { a.estado = 'superado'; a.resposta = { tS, operador: 'AUTO' }; out.push(a); }
    return out;
  }
  doOrgao(orgaos: string[]): Aviso[] { return this.itens.filter(a => a.orgao.split('/').some(o => orgaos.includes(o))); }
}

export interface Transicao { id: string; min: number; de: string | null; para: string | null; entrada: boolean }
/**
 * Tráfego relacionado do console (coordenação do assistente): a primeira troca dentro ↔ fora do console de cada
 * aeronave no horizonte. `agora`: quem controla cada aeronave agora (handoff); `donos`: Simulacao.previsaoDonos.
 */
export function transicoesConsole(setores: string[], agora: Map<string, string>, donos: Map<string, (string | null)[]>): Transicao[] {
  const no = new Set(setores), dentro = (o: string | null) => o !== null && no.has(o), out: Transicao[] = [];
  for (const [id, seq] of donos) {
    let ant: string | null = agora.get(id) ?? null;
    for (let k = 0; k < seq.length; k++) {
      if (dentro(seq[k]) !== dentro(ant)) { out.push({ id, min: k + 1, de: ant, para: seq[k], entrada: dentro(seq[k]) }); break; }
      ant = seq[k];
    }
  }
  return out.sort((a, b) => a.min - b.min || a.id.localeCompare(b.id));
}

// ---------------- coordenação por órgão: regiões fixas e posições de coordenador (F1c) ----------------
/** Quantos coordenadores: proporção (1 para cada `min` a `max` posições de controle ativas) ou limiar (1; 2 acima de `acimaDe`). */
export type RegraCoord = { tipo: 'proporcao'; min: number; max: number } | { tipo: 'limiar'; acimaDe: number };
/** Região de coordenação: fixa, definida sobre setores (a coordenação agrupa e desagrupa regiões, não setores). */
export interface RegiaoFixa { nome: string; setores: string[] }
/** Coordenação de um órgão: regiões, regra e fontes. `funcional`: regiões por fluxo (todas com todos os setores). */
export interface DefCoordenacao {
  orgao: string; regra: RegraCoord; regioes: RegiaoFixa[]; funcional: boolean;
  fonteRegra: string; fonteRegioes: string; privado: boolean; avisoPrivado: string | null;
}
/**
 * Regra de cada órgão tirada do seu MOP (documento do órgão, fora do repositório; número derivado, com fonte; conferir
 * edição vigente):
 *  - APP-SP: uma posição coordenador para cada conjunto de 3 a 5 posições de controle ativas (MOP do APP-SP 2026/01, 4.4.3);
 *  - APP-RJ: um coordenador; com mais de 6 posições de controle ativas o supervisor desagrupa em Coordenador Chegada e
 *    Coordenador Saída (divisão funcional, não geográfica); com menos de 6, as duas podem ser agrupadas (MOP do APP-RJ
 *    2026/01, 6.4.7, checklists da Posição Coordenador). O desdobramento previsto para uma posição do MOP que não
 *    existe no simulador não se aplica.
 * Órgão fora da tabela (sem MOP no sistema): REGRA_GENERICA.
 */
export const REGRA_COORD_MOP: Record<string, { regra: RegraCoord; fonte: string; funcional?: string[] }> = {
  'APP-SP': { regra: { tipo: 'proporcao', ...POSICOES_POR_COORDENADOR }, fonte: 'MOP do APP-SP 2026/01, 4.4.3' },
  'APP-RJ': { regra: { tipo: 'limiar', acimaDe: 6 }, fonte: 'MOP do APP-RJ 2026/01, 6.4.7', funcional: ['Chegada', 'Saída'] },
};
/** Órgão sem MOP no sistema (ACC-BS, ACC-CW e outros): a proporção do APP-SP como referência, a validar no órgão. */
export const REGRA_GENERICA = { regra: { tipo: 'proporcao', ...POSICOES_POR_COORDENADOR } as RegraCoord, fonte: 'genérica: proporção do MOP do APP-SP (4.4.3) como referência, a validar' };

/**
 * Faixa de posições de coordenador aceita para n posições de controle ativas, limitada ao número de regiões. Proporção
 * min–max: de ceil(n/max) a floor(n/min) (cada coordenador com min a max posições); abaixo de `min` posições o MOP não
 * prevê coordenador e a coordenação fica numa posição só. Limiar: 2 acima, 1 abaixo, 1 ou 2 no limiar.
 */
export function faixaCoordenadores(regra: RegraCoord, n: number, nRegioes: number): { min: number; max: number } {
  const lim = (k: number) => Math.max(1, Math.min(nRegioes, k));
  if (regra.tipo === 'limiar') return n > regra.acimaDe ? { min: lim(2), max: lim(2) } : n < regra.acimaDe ? { min: 1, max: 1 } : { min: 1, max: lim(2) };
  if (n < regra.min) return { min: 1, max: 1 };
  return { min: lim(Math.ceil(n / regra.max)), max: lim(Math.floor(n / regra.min)) };
}

/**
 * Regiões genéricas (órgão sem as regiões do MOP no sistema): fatias geométricas de TODOS os setores do órgão
 * (regioesCoordenacao, uma para cada até 5 setores). Fixas: não mudam quando a configuração de setores muda.
 */
export function regioesGenericas(setores: string[], centro: (setor: string) => Ponto | null): RegiaoFixa[] {
  return regioesCoordenacao(setores.map(x => [x]), centro).map(r => ({ nome: r.nome, setores: r.consoles.flat() }));
}

/** Entrada do arquivo privado do órgão (privado/coordenacao.json): regiões do MOP e, se quiser, a regra. */
export interface EntradaPrivada { orgao: string; fonte: string; regioes: RegiaoFixa[]; funcional: boolean; regra: RegraCoord | null }
const NOME_OK = /^[\p{L}\p{N}][\p{L}\p{N} ().\/-]{0,29}$/u, ORGAO_OK = /^[A-Z]{2,4}-[A-Z]{2,3}$/;
/** Limites do arquivo privado (projeto): órgãos, regiões por órgão e setores por região. */
export const LIMITES_PRIVADO = { orgaos: 20, regioes: 12, setores: 60, bytes: 200_000 };
/**
 * Lê o arquivo privado de coordenação. Formato (exemplo sem conteúdo real):
 *   { "orgaos": [ { "orgao": "APP-XX", "fonte": "MOP do APP-XX 20AA/NN, item", "regioes": [
 *       { "nome": "Norte", "setores": ["APP-XX 01", "APP-XX 02"] }, { "nome": "Sul", "setores": ["APP-XX 03"] } ] } ] }
 * Opcionais por órgão: "funcional": true (regiões por fluxo, que podem repetir setores) e "regra"
 * ({ "tipo": "proporcao", "min": 3, "max": 5 } ou { "tipo": "limiar", "acimaDe": 6 }). Confere só a forma; se os setores
 * batem com o espaço aéreo ativo é coordenacaoDoOrgao que confere, na hora de usar.
 */
export function lerArquivoCoordenacao(texto: string): { entradas: EntradaPrivada[]; erros: string[] } {
  const erros: string[] = [], entradas: EntradaPrivada[] = [];
  if (texto.length > LIMITES_PRIVADO.bytes) return { entradas, erros: [`arquivo maior que ${LIMITES_PRIVADO.bytes / 1000} kB`] };
  let j: unknown;
  try { j = JSON.parse(texto); } catch { return { entradas, erros: ['não é JSON'] }; }
  const orgaos = (j as { orgaos?: unknown })?.orgaos;
  if (!Array.isArray(orgaos) || !orgaos.length) return { entradas, erros: ['falta a lista "orgaos"'] };
  for (const o of orgaos.slice(0, LIMITES_PRIVADO.orgaos) as Record<string, unknown>[]) {
    const org = typeof o?.orgao === 'string' ? o.orgao : '', ruim = (m: string) => { erros.push(`${org || 'órgão sem nome'}: ${m}`); };
    if (!ORGAO_OK.test(org)) { ruim('nome do órgão inválido (ex.: APP-SP)'); continue; }
    if (entradas.some(e => e.orgao === org)) { ruim('órgão repetido'); continue; }
    const regs = o.regioes;
    if (!Array.isArray(regs) || !regs.length || regs.length > LIMITES_PRIVADO.regioes) { ruim(`"regioes" deve ter de 1 a ${LIMITES_PRIVADO.regioes} regiões`); continue; }
    const regioes: RegiaoFixa[] = [];
    for (const r of regs as Record<string, unknown>[]) {
      const nome = typeof r?.nome === 'string' ? r.nome.trim() : '', set = r?.setores;
      if (!NOME_OK.test(nome)) { ruim(`nome de região inválido: ${JSON.stringify(nome).slice(0, 40)}`); break; }
      if (regioes.some(x => x.nome === nome)) { ruim(`região ${nome} repetida`); break; }
      if (!Array.isArray(set) || !set.length || set.length > LIMITES_PRIVADO.setores || !set.every(x => typeof x === 'string' && x.startsWith(org + ' '))) { ruim(`região ${nome}: "setores" com 1 a ${LIMITES_PRIVADO.setores} setores do ${org}`); break; }
      regioes.push({ nome, setores: [...new Set(set as string[])] });
    }
    if (regioes.length !== regs.length) continue;
    let regra: RegraCoord | null = null;
    const rg = o.regra as Record<string, unknown> | undefined, inteiro = (v: unknown, a: number, b: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= b;
    if (rg !== undefined) {
      if (rg?.tipo === 'proporcao' && inteiro(rg.min, 1, 20) && inteiro(rg.max, rg.min as number, 30)) regra = { tipo: 'proporcao', min: rg.min as number, max: rg.max as number };
      else if (rg?.tipo === 'limiar' && inteiro(rg.acimaDe, 1, 60)) regra = { tipo: 'limiar', acimaDe: rg.acimaDe as number };
      else { ruim('"regra" inválida'); continue; }
    }
    const fonte = typeof o.fonte === 'string' && o.fonte.trim() ? o.fonte.trim().slice(0, 120) : 'arquivo privado do órgão';
    entradas.push({ orgao: org, fonte, regioes, funcional: o.funcional === true, regra });
  }
  if (orgaos.length > LIMITES_PRIVADO.orgaos) erros.push(`mais de ${LIMITES_PRIVADO.orgaos} órgãos: o resto foi ignorado`);
  return { entradas, erros };
}

/** Por que a entrada privada não serve ao espaço aéreo ativo (null: serve). Regiões geográficas não repetem setor. */
export function conferePrivado(e: EntradaPrivada, setores: string[]): string | null {
  const nos = new Set(setores), usados = e.regioes.flatMap(r => r.setores);
  const fora = usados.filter(x => !nos.has(x)), faltam = setores.filter(x => !usados.includes(x));
  if (fora.length) return `${fora.length} setor(es) que não existem neste espaço aéreo (ex.: ${fora[0]})`;
  if (faltam.length) return `${faltam.length} setor(es) do órgão fora de qualquer região (ex.: ${faltam[0]})`;
  if (!e.funcional && new Set(usados).size !== usados.length) return 'setor em mais de uma região';
  return null;
}

/**
 * Coordenação do órgão no espaço aéreo ativo: as regiões do arquivo privado (MOP), se conferem com os setores; senão
 * as do MOP que podem ser públicas (APP-RJ: Chegada e Saída, funcionais) ou as genéricas. A regra: a do arquivo
 * privado, senão a do MOP do órgão (REGRA_COORD_MOP), senão a genérica.
 */
export function coordenacaoDoOrgao(orgao: string, setores: string[], centro: (setor: string) => Ponto | null, privados: EntradaPrivada[] = []): DefCoordenacao {
  const mop = REGRA_COORD_MOP[orgao], base = mop ?? REGRA_GENERICA, p = privados.find(x => x.orgao === orgao);
  const motivo = p ? conferePrivado(p, setores) : null;
  if (p && !motivo) return { orgao, regra: p.regra ?? base.regra, regioes: p.regioes, funcional: p.funcional, fonteRegra: p.regra ? p.fonte : base.fonte, fonteRegioes: `${p.fonte} (arquivo privado)`, privado: true, avisoPrivado: null };
  const avisoPrivado = p ? `arquivo privado não serve a este espaço aéreo: ${motivo}` : null;
  if (mop?.funcional) return { orgao, regra: mop.regra, regioes: mop.funcional.map(nome => ({ nome, setores: [...setores] })), funcional: true, fonteRegra: mop.fonte, fonteRegioes: `${mop.fonte}: divisão funcional (chegadas e saídas), não geográfica`, privado: false, avisoPrivado };
  return { orgao, regra: base.regra, regioes: regioesGenericas(setores, centro), funcional: false, fonteRegra: base.fonte, fonteRegioes: 'geométricas de projeto, a validar (as do MOP vão no arquivo privado do órgão)', privado: false, avisoPrivado };
}

/** Avaliação da coordenação de um órgão (evidência para o supervisor; nada muda sozinho). */
export interface AvaliacaoCoord { orgao: string; nPos: number; faixa: { min: number; max: number }; atual: number; acao: 'agrupar' | 'desagrupar' | null; recomendacao: string | null }
/** Faixa de coordenadores em texto: "3" ou "2 a 3". */
export const txtFaixa = (f: { min: number; max: number }) => f.min === f.max ? String(f.min) : `${f.min} a ${f.max}`;

/**
 * Posições de coordenador de cada órgão: cada uma reúne uma ou mais regiões. Quem agrupa e desagrupa é o supervisor
 * (MOP do APP-SP 2026/01, 4.4.4: o coordenador da posição ativa designado pelo supervisor responde pela agrupada, e
 * "o agrupamento de regiões de coordenação sempre deverá constar em LRO"; MOP do APP-RJ 2026/01, 6.4.7) — o painel
 * grava AGR/DGR com o código de quem decidiu. O sistema só recomenda (faixaCoordenadores).
 * Início: o mínimo da faixa para a configuração de partida, juntando as posições com menos posições de controle ativas.
 */
export class ConfigCoordenacao {
  private g = new Map<string, string[][]>();
  constructor(public defs: DefCoordenacao[], consoles: (orgao: string) => string[][]) {
    for (const d of defs) {
      const cs = consoles(d.orgao), k = faixaCoordenadores(d.regra, cs.length, d.regioes.length).min;
      let gs = d.regioes.map(r => [r.nome]);
      while (gs.length > k) {
        const ord = gs.map((x, i) => ({ i, n: this.posicoes(d, x, cs) })).sort((a, b) => a.n - b.n || a.i - b.i);
        const [a, b] = [ord[0].i, ord[1].i].sort((x, y) => x - y);
        gs = [...gs.slice(0, a), [...gs[a], ...gs[b]], ...gs.slice(a + 1, b), ...gs.slice(b + 1)];
      }
      this.g.set(d.orgao, this.ordenar(d, gs));
    }
  }
  def(orgao: string) { return this.defs.find(d => d.orgao === orgao); }
  /** Posições de coordenador do órgão: cada uma, as regiões que reúne (na ordem da definição). */
  grupos(orgao: string): string[][] { return this.g.get(orgao) ?? []; }
  /** Setores de uma posição de coordenador. */
  setoresDe(orgao: string, grupo: string[]): string[] {
    const d = this.def(orgao); return d ? [...new Set(d.regioes.filter(r => grupo.includes(r.nome)).flatMap(r => r.setores))] : [];
  }
  /** Posições de controle ativas de uma posição de coordenador: consoles com algum setor dela. */
  posicoes(d: DefCoordenacao, grupo: string[], consoles: string[][]): number {
    const set = new Set(d.regioes.filter(r => grupo.includes(r.nome)).flatMap(r => r.setores));
    return consoles.filter(c => c.some(x => set.has(x))).length;
  }
  private ordenar(d: DefCoordenacao, gs: string[][]) {
    const ix = (n: string) => d.regioes.findIndex(r => r.nome === n);
    return gs.map(x => [...x].sort((a, b) => ix(a) - ix(b))).sort((a, b) => ix(a[0]) - ix(b[0]));
  }
  /** Junta a posição de coordenador da região `regiao` à da região `com`. */
  agrupar(orgao: string, regiao: string, com: string): Resultado & { grupo?: string[] } {
    const d = this.def(orgao), gs = this.grupos(orgao), a = gs.find(x => x.includes(regiao)), b = gs.find(x => x.includes(com));
    if (!d || !a || !b) return { ok: false, texto: `região desconhecida no ${orgao}` };
    if (a === b) return { ok: false, texto: `${regiao} e ${com} já têm o mesmo coordenador` };
    const grupo = [...a, ...b], novo = this.ordenar(d, [...gs.filter(x => x !== a && x !== b), grupo]);
    this.g.set(orgao, novo);
    return { ok: true, texto: `coordenação ${a.join(' + ')} agrupada com ${b.join(' + ')}: ${novo.length} posição(ões) de coordenador no ${orgao}`, grupo: novo.find(x => x.includes(regiao)) };
  }
  /** Tira a região da posição de coordenador em que está: ela passa a ter coordenador próprio. */
  desagrupar(orgao: string, regiao: string): Resultado {
    const d = this.def(orgao), gs = this.grupos(orgao), a = gs.find(x => x.includes(regiao));
    if (!d || !a) return { ok: false, texto: `região desconhecida no ${orgao}` };
    if (a.length < 2) return { ok: false, texto: `${regiao} já tem coordenador próprio` };
    const novo = this.ordenar(d, [...gs.filter(x => x !== a), a.filter(x => x !== regiao), [regiao]]);
    this.g.set(orgao, novo);
    return { ok: true, texto: `coordenação ${regiao} desagrupada de ${a.filter(x => x !== regiao).join(' + ')}: ${novo.length} posições de coordenador no ${orgao}` };
  }
  /** Faixa da regra para as posições de controle ativas do órgão × posições de coordenador agora. */
  avaliar(orgao: string, consoles: string[][]): AvaliacaoCoord {
    const d = this.def(orgao), atual = this.grupos(orgao).length, nPos = consoles.length;
    if (!d) return { orgao, nPos, faixa: { min: 1, max: 1 }, atual, acao: null, recomendacao: null };
    const faixa = faixaCoordenadores(d.regra, nPos, d.regioes.length), r = d.regra;
    let acao: AvaliacaoCoord['acao'] = null, recomendacao: string | null = null;
    if (atual < faixa.min) {
      acao = 'desagrupar';
      recomendacao = r.tipo === 'limiar'
        ? `Desagrupar a coordenação do ${orgao}: mais de ${r.acimaDe} posições de controle ativas (${nPos}) — ${d.regioes.map(x => 'Coordenador ' + x.nome).join(' e ')} (${d.fonteRegra})`
        : `Desagrupar a coordenação do ${orgao}: ${nPos} posições de controle ativas pedem ${txtFaixa(faixa)} coordenador(es), 1 para cada ${r.min} a ${r.max} (${d.fonteRegra}); há ${atual}`;
    } else if (atual > faixa.max) {
      acao = 'agrupar';
      recomendacao = r.tipo === 'limiar'
        ? `Pode agrupar a coordenação do ${orgao}: menos de ${r.acimaDe} posições de controle ativas (${nPos}) (${d.fonteRegra})`
        : nPos < r.min
          ? `Agrupar a coordenação do ${orgao}: com menos de ${r.min} posições de controle ativas (${nPos}) o MOP não prevê coordenador (${d.fonteRegra}); há ${atual}`
          : `Agrupar a coordenação do ${orgao}: ${nPos} posições de controle ativas pedem ${txtFaixa(faixa)} coordenador(es), 1 para cada ${r.min} a ${r.max} (${d.fonteRegra}); há ${atual}`;
    }
    return { orgao, nPos, faixa, atual, acao, recomendacao };
  }
}
