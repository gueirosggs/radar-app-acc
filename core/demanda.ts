/**
 * Perfil de demanda a partir dos dados públicos da ANAC (VRA — voos realizados; SIROS/HOTRAN — voos
 * registrados). Decisão do idealizador (08/12/2026, docs/trafego_real_exercicios_pseudopiloto.md §1.4):
 * o arquivo entra só como DENSIDADE e MISTURA. Nenhum indicativo, empresa ou número de voo sai daqui.
 *
 * Layout: os nomes exatos das colunas NÃO foram conferidos nesta sessão (portal da ANAC com desafio
 * anti-robô; SIROS fora da rede do ambiente). Por isso as colunas são achadas por apelidos (sem acento,
 * sem caixa). Conferir no dicionário de dados do VRA e no Manual do SIROS — conferir edição vigente.
 *
 * Fuso: o fuso dos horários do arquivo é parâmetro (`fusoH`). A janela de pico é em UTC (decisão: segunda,
 * 10–12 UTC). Conferir no dicionário de dados em que fuso o VRA publica os horários.
 */
import type { CategoriaEsteira } from './sim';

// ---------- CSV ----------
/** Lê CSV com `;` ou `,` (o que aparecer mais na 1ª linha), aspas duplas e BOM. */
export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^﻿/, '');
  const l1 = t.slice(0, t.indexOf('\n') < 0 ? t.length : t.indexOf('\n'));
  const sep = (l1.split(';').length >= l1.split(',').length) ? ';' : ',';
  const linhas: string[][] = []; let campo = '', linha: string[] = [], aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      linha.push(campo); campo = '';
      if (linha.some(x => x.trim() !== '')) linhas.push(linha);
      linha = [];
    } else campo += c;
  }
  linha.push(campo); if (linha.some(x => x.trim() !== '')) linhas.push(linha);
  return linhas;
}

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Apelidos das colunas (normalizados). A ordem decide: o primeiro que casar vence. */
const APELIDOS = {
  origem: ['sigla icao aeroporto origem', 'icao aerodromo origem', 'aeroporto origem', 'origem'],
  destino: ['sigla icao aeroporto destino', 'icao aerodromo destino', 'aeroporto destino', 'destino'],
  partidaPrev: ['partida prevista', 'horario partida', 'hora partida', 'partida'],
  partidaReal: ['partida real'],
  chegadaPrev: ['chegada prevista', 'horario chegada', 'hora chegada', 'chegada'],
  chegadaReal: ['chegada real'],
  equipamento: ['modelo equipamento', 'equipamento', 'tipo aeronave', 'aeronave'],
  situacao: ['situacao voo', 'situacao'],
} as const;
export type Coluna = keyof typeof APELIDOS;

export function mapearColunas(cab: string[]): Partial<Record<Coluna, number>> {
  const n = cab.map(normal), m: Partial<Record<Coluna, number>> = {}, usadas = new Set<number>();
  // colunas descritivas (nome do aeroporto, da empresa) nunca servem de código
  const descritiva = (c: string) => /descricao|nome|cidade|uf|pais/.test(c);
  for (const k of Object.keys(APELIDOS) as Coluna[]) {
    for (const a of APELIDOS[k]) {
      let i = n.findIndex((c, j) => c === a && !usadas.has(j));
      // contém o apelido: só para apelidos de 2+ palavras, ou se a coluna não for "real"/"prevista" de outro campo
      if (i < 0) i = n.findIndex((c, j) => !usadas.has(j) && !descritiva(c) && c.includes(a)
        && (a.includes(' ') || !/real|prevista/.test(c)));
      if (i >= 0) { m[k] = i; usadas.add(i); break; }
    }
  }
  return m;
}

// ---------- datas ----------
/** Aceita `dd/mm/aaaa hh:mm[:ss]` e `aaaa-mm-dd[ T]hh:mm[:ss]`. Devolve ms UTC já corrigidos pelo fuso. */
export function lerDataHora(s: string, fusoH: number): number | null {
  const v = s.trim(); let m;
  let a: number, mo: number, d: number, h: number, mi: number;
  if ((m = /^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{1,2}):(\d{2})/.exec(v))) [d, mo, a, h, mi] = [+m[1], +m[2], +m[3], +m[4], +m[5]];
  else if ((m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/.exec(v))) [a, mo, d, h, mi] = [+m[1], +m[2], +m[3], +m[4], +m[5]];
  else return null;
  return Date.UTC(a, mo - 1, d, h, mi) - fusoH * 3600_000;
}

// ---------- tipos ----------
/**
 * Equipamento → designador ICAO (Doc 8643) e categoria de esteira ICAO (L/M/H; J só A388).
 * Fonte: ICAO Doc 8643 (Aircraft Type Designators) — conferir edição vigente. Inclui os códigos IATA de
 * 3 caracteres mais comuns, para o caso de o arquivo trazer IATA em vez de ICAO.
 */
export const TIPOS_CONHECIDOS: Record<string, { icao: string; est: CategoriaEsteira }> = {
  A319: { icao: 'A319', est: 'M' }, A320: { icao: 'A320', est: 'M' }, A20N: { icao: 'A20N', est: 'M' },
  A321: { icao: 'A321', est: 'M' }, A21N: { icao: 'A21N', est: 'M' }, B737: { icao: 'B737', est: 'M' },
  B738: { icao: 'B738', est: 'M' }, B38M: { icao: 'B38M', est: 'M' }, E190: { icao: 'E190', est: 'M' },
  E195: { icao: 'E195', est: 'M' }, E295: { icao: 'E295', est: 'M' }, AT72: { icao: 'AT72', est: 'M' },
  AT76: { icao: 'AT76', est: 'M' }, C208: { icao: 'C208', est: 'L' }, A332: { icao: 'A332', est: 'H' },
  A339: { icao: 'A339', est: 'H' }, A359: { icao: 'A359', est: 'H' }, B763: { icao: 'B763', est: 'H' },
  B772: { icao: 'B772', est: 'H' }, B77W: { icao: 'B77W', est: 'H' }, B788: { icao: 'B788', est: 'H' },
  B789: { icao: 'B789', est: 'H' }, A388: { icao: 'A388', est: 'J' },
  // IATA → ICAO
  '319': { icao: 'A319', est: 'M' }, '320': { icao: 'A320', est: 'M' }, '32N': { icao: 'A20N', est: 'M' },
  '321': { icao: 'A321', est: 'M' }, '738': { icao: 'B738', est: 'M' }, '7M8': { icao: 'B38M', est: 'M' },
  E90: { icao: 'E190', est: 'M' }, E95: { icao: 'E195', est: 'M' }, '295': { icao: 'E295', est: 'M' },
  AT7: { icao: 'AT76', est: 'M' }, '332': { icao: 'A332', est: 'H' }, '763': { icao: 'B763', est: 'H' },
  '77W': { icao: 'B77W', est: 'H' }, '788': { icao: 'B788', est: 'H' }, '789': { icao: 'B789', est: 'H' },
};

// ---------- perfil ----------
export interface OpcoesDemanda {
  /** Aeródromos com chegada modelada no simulador (ex.: chaves de PISTAS_EM_USO). */
  aerodromos: string[];
  /** Par da ponte aérea (os dois sentidos viram fluxo "ponte"). */
  ponte: [string, string];
  /** Dia da semana em UTC (0 = domingo … 1 = segunda). null = todos. */
  diaSemana: number | null;
  /** Janela em horas UTC [início, fim). */
  horaIni: number; horaFim: number;
  /** Fuso dos horários do arquivo, em horas (UTC = 0; Brasília = −3). */
  fusoH: number;
  /** Rótulo da origem do arquivo (nome e data), para o relatório. */
  fonte: string;
}
export const OPCOES_DEMANDA_PADRAO: OpcoesDemanda = {
  aerodromos: ['SBSP', 'SBGR', 'SBKP', 'SBRJ', 'SBGL'], ponte: ['SBSP', 'SBRJ'],
  diaSemana: 1, horaIni: 10, horaFim: 12, fusoH: 0, fonte: '',
};

export interface PerfilDemanda {
  versao: 1;
  fonte: string;
  janela: { diaSemana: number | null; horaIni: number; horaFim: number; fusoArquivoH: number };
  /** Dias distintos dentro do filtro: as taxas são médias por dia. */
  dias: number;
  /** Chegadas por hora (média) em cada aeródromo da lista, fora a ponte. */
  chegadasH: Record<string, number>;
  /** Partidas por hora (média). Ainda não geradas no simulador (faltam as SID). */
  partidasH: Record<string, number>;
  /** Ponte aérea por hora (média), por sentido "ORIG-DEST". */
  ponteH: Record<string, number>;
  /** Mistura de tipos (%, soma 100) dos voos aproveitados. */
  tipos: { tipo: string; est: CategoriaEsteira; p: number }[];
  contagem: { linhas: number; naJanela: number; aproveitados: number; cancelados: number; semHora: number; tipoDesconhecido: number };
  avisos: string[];
}

const situacaoCancelada = (s: string) => /cancel|nao realizad/.test(normal(s));

/**
 * Monta o perfil. Uma linha conta como **chegada** se o destino está na lista (horário de chegada na
 * janela) e como **partida** se a origem está (horário de partida na janela). Ponte = os dois extremos
 * no par. Usa o horário real quando existe; senão, o previsto. Linhas canceladas não contam.
 */
export function perfilDemanda(texto: string, op: Partial<OpcoesDemanda> = {}): PerfilDemanda {
  const o = { ...OPCOES_DEMANDA_PADRAO, ...op };
  const linhas = lerCsv(texto); if (!linhas.length) throw new Error('Arquivo vazio.');
  const col = mapearColunas(linhas[0]);
  const faltam = (['origem', 'destino'] as Coluna[]).filter(k => col[k] === undefined);
  if (faltam.length) throw new Error(`Colunas não encontradas: ${faltam.join(', ')}. Cabeçalho lido: ${linhas[0].join(' | ')}`);
  if (col.partidaPrev === undefined && col.partidaReal === undefined && col.chegadaPrev === undefined && col.chegadaReal === undefined)
    throw new Error('Nenhuma coluna de horário (partida/chegada) encontrada.');
  const avisos: string[] = [];
  if (col.equipamento === undefined) avisos.push('Sem coluna de equipamento: a mistura de tipos do simulador fica a padrão.');
  if (col.situacao === undefined) avisos.push('Sem coluna de situação: cancelados não puderam ser excluídos (arquivo de horário registrado, não de voo realizado).');
  if (o.fusoH !== 0) avisos.push(`Horários do arquivo tratados como UTC${o.fusoH > 0 ? '+' : ''}${o.fusoH}.`);

  const naLista = new Set(o.aerodromos), [pA, pB] = o.ponte;
  const dias = new Set<string>();
  const ch: Record<string, number> = {}, pt: Record<string, number> = {}, po: Record<string, number> = {}, tp = new Map<string, { est: CategoriaEsteira; n: number }>();
  const cont = { linhas: linhas.length - 1, naJanela: 0, aproveitados: 0, cancelados: 0, semHora: 0, tipoDesconhecido: 0 };
  const cel = (l: string[], k: Coluna) => (col[k] === undefined ? '' : (l[col[k]!] ?? '').trim());
  const hora = (l: string[], real: Coluna, prev: Coluna) => lerDataHora(cel(l, real), o.fusoH) ?? lerDataHora(cel(l, prev), o.fusoH);
  const naJanela = (ms: number | null) => {
    if (ms === null) return false;
    const d = new Date(ms), h = d.getUTCHours();
    return (o.diaSemana === null || d.getUTCDay() === o.diaSemana) && h >= o.horaIni && h < o.horaFim;
  };
  const dia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const desconhecidos = new Set<string>();

  for (const l of linhas.slice(1)) {
    const or = cel(l, 'origem').toUpperCase(), de = cel(l, 'destino').toUpperCase();
    if (!naLista.has(or) && !naLista.has(de)) continue;
    if (situacaoCancelada(cel(l, 'situacao'))) { cont.cancelados++; continue; }
    const tP = hora(l, 'partidaReal', 'partidaPrev'), tC = hora(l, 'chegadaReal', 'chegadaPrev');
    if (tP === null && tC === null) { cont.semHora++; continue; }
    const ponte = (or === pA && de === pB) || (or === pB && de === pA);
    let usou = false;
    if (ponte) {
      // ponte: conta pela partida (o voo inteiro fica na área)
      const t = tP ?? tC; if (naJanela(t)) { po[`${or}-${de}`] = (po[`${or}-${de}`] ?? 0) + 1; dias.add(dia(t!)); usou = true; }
    } else {
      if (naLista.has(de) && naJanela(tC)) { ch[de] = (ch[de] ?? 0) + 1; dias.add(dia(tC!)); usou = true; }
      if (naLista.has(or) && naJanela(tP)) { pt[or] = (pt[or] ?? 0) + 1; dias.add(dia(tP!)); usou = true; }
    }
    if (!usou) continue;
    cont.naJanela++; cont.aproveitados++;
    const eq = cel(l, 'equipamento').toUpperCase().replace(/\s+/g, '');
    if (eq) {
      const k = TIPOS_CONHECIDOS[eq];
      if (k) { const v = tp.get(k.icao) ?? { est: k.est, n: 0 }; v.n++; tp.set(k.icao, v); }
      else { cont.tipoDesconhecido++; desconhecidos.add(eq); }
    }
  }
  const nDias = Math.max(1, dias.size), horas = Math.max(1, o.horaFim - o.horaIni);
  const taxa = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).sort().map(([k, v]) => [k, +(v / nDias / horas).toFixed(2)]));
  const totTipos = [...tp.values()].reduce((s, v) => s + v.n, 0);
  const tipos = [...tp.entries()].sort((a, b) => b[1].n - a[1].n).map(([tipo, v]) => ({ tipo, est: v.est, p: +(100 * v.n / totTipos).toFixed(1) }));
  if (desconhecidos.size) avisos.push(`Equipamentos sem correspondência ICAO (fora da mistura): ${[...desconhecidos].slice(0, 12).join(', ')}${desconhecidos.size > 12 ? '…' : ''}.`);
  if (!cont.aproveitados) avisos.push('Nenhum voo na janela: confira o dia da semana, a faixa horária e o fuso do arquivo.');
  if (Object.keys(pt).length) avisos.push('Partidas contadas, mas ainda não geradas no simulador (faltam as SID ilustrativas).');
  return {
    versao: 1, fonte: o.fonte, janela: { diaSemana: o.diaSemana, horaIni: o.horaIni, horaFim: o.horaFim, fusoArquivoH: o.fusoH },
    dias: dias.size, chegadasH: taxa(ch), partidasH: taxa(pt), ponteH: taxa(po), tipos, contagem: cont, avisos,
  };
}

/**
 * Aeronaves simultâneas de um fluxo pela Lei de Little: L = λ·W (λ = chegadas por hora, W = tempo médio
 * no sistema, em horas). Fonte: Little, J. D. C. (1961), "A Proof for the Queuing Formula L = λW",
 * Operations Research 9(3):383–387. Arredonda para o inteiro mais próximo, mínimo 1 se λ > 0.
 */
export function simultaneas(porHora: number, duracaoS: number): number {
  if (porHora <= 0) return 0;
  return Math.max(1, Math.round(porHora * duracaoS / 3600));
}
