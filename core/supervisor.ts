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
  AGR: 'Regiões de coordenação agrupadas (MOP do APP-SP, 4.4.4)',
  DGR: 'Regiões de coordenação desagrupadas',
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

// ---------------- funções do órgão: coordenador e assistente (F1b) ----------------
/**
 * Posições de controle ativas por posição coordenador: de 3 a 5 (MOP do APP-SP, 4.4.3 — documento do órgão, fora do
 * repositório; conferir edição vigente). Com menos de 3 posições abertas o MOP não pede coordenador.
 */
export const POSICOES_POR_COORDENADOR = { min: 3, max: 5 };
export interface Regiao { nome: string; consoles: string[][] }
/** Coordenadores previstos para n posições de controle ativas: nenhum abaixo de 3; depois, 1 para cada até 5. */
export const coordenadoresPrevistos = (n: number) => n < POSICOES_POR_COORDENADOR.min ? 0 : Math.ceil(n / POSICOES_POR_COORDENADOR.max);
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
 * (ICA 100-22, 5.2.1.5 a 5.2.1.8). Avisos não vão ao LRO (não são ocorrência; a ocorrência — passar do NRef — já
 * entra como VRM); a decisão do supervisor entra (ABS). Decisão de projeto, a validar.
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
  /** Pendentes dos órgãos dados cujo console não existe mais (a configuração mudou): superados. Devolve quantos. */
  superar(tS: number, nomesAtuais: Set<string>, orgaos: string[]): number {
    let n = 0;
    for (const a of this.doOrgao(orgaos)) if (a.estado === 'pendente' && !nomesAtuais.has(a.console)) { a.estado = 'superado'; a.resposta = { tS, operador: 'AUTO' }; n++; }
    return n;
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

/**
 * Agrupamento e desagrupamento de regiões de coordenação no LRO: "sempre deverá constar em LRO" (MOP do APP-SP, 4.4.4;
 * documento do órgão). As regiões seguem as posições ativas (regioesCoordenacao); quando o número muda, registro
 * automático AGR (agrupadas) ou DGR (desagrupadas), local = o órgão. A primeira avaliação só guarda a contagem.
 */
export class RegioesLRO {
  private n = new Map<string, number>();
  reiniciar() { this.n.clear(); }
  avaliar(tS: number, porOrgao: Map<string, number>, lro: LRO) {
    for (const [o, k] of porOrgao) {
      const ant = this.n.get(o);
      if (ant !== undefined && k !== ant) lro.auto(tS, k < ant ? 'AGR' : 'DGR', o);
      this.n.set(o, k);
    }
  }
}
