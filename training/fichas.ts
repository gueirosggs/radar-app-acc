/**
 * Fichas eletrônicas de acompanhamento e avaliação (uso em tablet durante a instrução).
 * Núcleo sem DOM: modelos, pontuação e registro. Tela em `ui/ficha_app.ts`; documento em
 * `docs/fichas_eletronicas.md`.
 *
 * Regras do módulo (docs/modulo_avaliacao_atco.md):
 * - a ficha registra EVIDÊNCIA; nota e conceito aqui são indicativos — quem decide é o instrutor, pela
 *   sistemática do curso e pela ICA 100-18 (conferir edição vigente);
 * - F4: dados pessoais ficam em serviço separado. A ficha guarda só CÓDIGOS (aluno, instrutor), nunca nome,
 *   CPF, SARAM, e-mail ou telefone (`codigoValido`).
 * - Indicador principal do estágio (seção 5): intervenções do instrutor por hora, por tipo e por competência.
 */
import { COMPETENCIAS, type Competencia } from './catalogo';
import { resumoMetricas, type MetricasRoteiro } from '../assessment/metricas_roteiro';


export const NOMES_COMPETENCIA: Record<Competencia, string> = {
  consciencia_situacional: 'Consciência situacional',
  gestao_trafego_capacidade: 'Gestão de tráfego e capacidade',
  separacao_conflitos: 'Separação e solução de conflitos',
  comunicacao: 'Comunicação',
  coordenacao: 'Coordenação',
  situacoes_fora_rotina: 'Situações fora da rotina',
  solucao_problemas_decisao: 'Solução de problemas e decisão',
  autogestao: 'Autogestão e desenvolvimento',
  gestao_carga_trabalho: 'Gestão da carga de trabalho',
  trabalho_equipe: 'Trabalho em equipe',
};

// ---------- escalas ----------
export interface Nivel { id: string; rotulo: string; valor: number | null; dica?: string }
export interface Escala { id: string; nome: string; niveis: Nivel[]; maximo: number | null; fonte: string }

/** N1/N2/N3 do ATM002 (atingido / parcial / não atingido) + não observado. Sem valor numérico: formativa. */
export const ESCALA_N: Escala = {
  id: 'N', nome: 'ATM002 N1–N3', maximo: null,
  fonte: 'ICEA, Manual do Instrutor ATM002 (2015) e do Aluno (2021) — conferir edição vigente',
  niveis: [
    { id: 'N1', rotulo: 'N1', valor: null, dica: 'atingido' },
    { id: 'N2', rotulo: 'N2', valor: null, dica: 'parcial' },
    { id: 'N3', rotulo: 'N3', valor: null, dica: 'não atingido (penalização)' },
    { id: 'NO', rotulo: 'NO', valor: null, dica: 'não observado' },
  ],
};
/** A–E da ficha da prática integrada ATM015: A = 7, B = 6, C = 5, D = 1, E = 0. */
export const ESCALA_AE: Escala = {
  id: 'AE', nome: 'ICEA A–E', maximo: 7,
  fonte: 'ICEA, ficha da prática integrada ATM015 (Sistemática de Avaliação, 26/08/2022) — conferir edição vigente',
  niveis: [
    { id: 'A', rotulo: 'A', valor: 7 }, { id: 'B', rotulo: 'B', valor: 6 }, { id: 'C', rotulo: 'C', valor: 5 },
    { id: 'D', rotulo: 'D', valor: 1 }, { id: 'E', rotulo: 'E', valor: 0 }, { id: 'NO', rotulo: 'NO', valor: null, dica: 'não observado' },
  ],
};
/**
 * Conceitos da Ficha de Avaliação Prática de ATCO (PAELS): O ótimo, B bom, R regular, NS não satisfatório,
 * NA não avaliado. `valor` = peso na fórmula do rendimento (O 4, B 2, R 1, NS 0); sem percentual.
 * Dicas: resumo do padrão das "Instruções de Preenchimento" do anexo (o texto por área está na norma).
 */
export const ESCALA_OBR: Escala = {
  id: 'OBR', nome: 'CIRCEA 100-51 O/B/R/NS', maximo: null,
  fonte: 'CIRCEA 100-51/2019, Anexo C (Ficha de Avaliação Prática de ATCO) — conferir edição vigente',
  niveis: [
    { id: 'O', rotulo: 'O', valor: 4, dica: 'ótimo: executa com eficiência, sem intervenção' },
    { id: 'B', rotulo: 'B', valor: 2, dica: 'bom: poucos erros, corrigidos após orientação; segurança e fluidez não comprometidas' },
    { id: 'R', rotulo: 'R', valor: 1, dica: 'regular: precisa de orientação frequente; segurança não comprometida' },
    { id: 'NS', rotulo: 'NS', valor: 0, dica: 'não satisfatório: compromete a segurança ou a fluidez, mesmo com orientação' },
    { id: 'NA', rotulo: 'NA', valor: null, dica: 'não avaliado (fora da conta do rendimento)' },
  ],
};
export const ESCALAS: Record<string, Escala> = { N: ESCALA_N, AE: ESCALA_AE, OBR: ESCALA_OBR };

// ---------- modelos ----------
export interface ItemFicha { id: string; texto: string; competencia: Competencia; peso: number; criterio?: string; /** Área da ficha (ex.: 'H — Controle do tráfego'). */ area?: string }
export interface ModeloFicha {
  id: string; nome: string; uso: 'formativa' | 'somativa'; escala: string; itens: ItemFicha[];
  fonte: string; aviso: string;
}

/**
 * Áreas e itens do Anexo C da CIRCEA 100-51/2019 (ficha usada pelo PAELS, ICA 100-42, nos relatórios de APP).
 * `competencia`: aproximação do projeto para o Doc 9868 (só para cruzar com as intervenções; a validar com a DO-ATM).
 */
const AREAS_ANEXO_C: [string, Competencia, [string, string, Competencia?][]][] = [
  ['A — Legislação de tráfego aéreo', 'solucao_problemas_decisao', [['A1', 'Normas de tráfego aéreo (conhecimento e aplicação)'], ['A2', 'Procedimentos de navegação aérea (conhecimento e aplicação)'], ['A3', 'Manual, modelo e acordos operacionais (conhecimento e aplicação)']]],
  ['B — Domínio espacial e uso dos meios', 'consciencia_situacional', [['B1', 'Conhecimento da área de atuação'], ['B2', 'Conhecimento do console'], ['B3', 'Conhecimento e uso do VHF/HF'], ['B4', 'Conhecimento e uso dos telefones']]],
  ['C — Organização', 'gestao_carga_trabalho', [['C1', 'Organização das strips'], ['C2', 'Preenchimento das strips'], ['C3', 'Organização e limpeza do console'], ['C4', 'Término de plano de voo']]],
  ['D — Coordenação', 'coordenacao', [['D1', 'Coordenação de tráfego'], ['D2', 'Interação controlador/assistente/coordenador/supervisor', 'trabalho_equipe'], ['D3', 'Transferência de controle'], ['D4', 'Transferência de comunicação']]],
  ['E — Comunicação oral', 'comunicacao', [['E1', 'Califasia e entonação'], ['E2', 'Disciplina ao telefone'], ['E3', 'Fluência verbal'], ['E4', 'Fraseologia em português'], ['E5', 'Fraseologia em inglês']]],
  ['F — Informações ATS', 'comunicacao', [['F1', 'Informação de voo'], ['F2', 'Informação de tráfego'], ['F3', 'Informação meteorológica'], ['F4', 'Informação de tráfego essencial', 'separacao_conflitos']]],
  ['G — Planejamento', 'gestao_trafego_capacidade', [['G1', 'Recebimento do serviço', 'consciencia_situacional'], ['G2', 'Autorização de FPL'], ['G3', 'Aplicação de prioridade'], ['G4', 'Controle de fluxo'], ['G5', 'Reautorizações'], ['G6', 'Sequenciamento do tráfego'], ['G7', 'Passagem do serviço', 'consciencia_situacional']]],
  ['H — Controle do tráfego', 'separacao_conflitos', [['H1', 'Aplicação de separações'], ['H2', 'Detecção de conflitos'], ['H3', 'Solução de conflitos'], ['H4', 'Manutenção do controle do tráfego', 'gestao_trafego_capacidade']]],
  ['I — Emergência e degradação', 'situacoes_fora_rotina', [['I1', 'Emergência, interferência ilícita e falha de comunicações'], ['I2', 'Fases de emergência (incerteza, alerta, perigo)'], ['I3', 'Plano de degradação e contingência'], ['I4', 'Aeronave interceptada']]],
  ['J — Vigilância ATS', 'consciencia_situacional', [['J1', 'Identificação'], ['J2', 'Monitoração'], ['J3', 'Vetoração', 'separacao_conflitos'], ['J4', 'Encerramento do serviço']]],
  ['K — Avaliação comportamental', 'autogestao', [['K1', 'Interesse'], ['K2', 'Atenção (difusa e aos detalhes)', 'consciencia_situacional'], ['K3', 'Raciocínio (discriminar, prever, intervir)', 'solucao_problemas_decisao'], ['K4', 'Controle emocional'], ['K5', 'Trabalho em equipe', 'trabalho_equipe']]],
];
export const ITENS_ANEXO_C: ItemFicha[] = AREAS_ANEXO_C.flatMap(([area, comp, itens]) =>
  itens.map(([id, texto, c]) => ({ id, texto, competencia: c ?? comp, peso: 1, area })));

/**
 * Rendimento da ficha do Anexo C: R = (4·No + 2·Nb + Nr) ÷ N + 6, N = itens avaliados (total − NA).
 * Tudo O → 10; tudo B → 8; tudo R → 7; tudo NS → 6. N = 0 → null.
 * Fonte: CIRCEA 100-51/2019, Anexo C (fórmula conferida na página do PDF) — conferir edição vigente.
 */
export function rendimentoAnexoC(no: number, nb: number, nr: number, n: number): number | null {
  return n > 0 ? Math.round(100 * ((4 * no + 2 * nb + nr) / n + 6)) / 100 : null;
}

const itensCbta = (peso = 1): ItemFicha[] => COMPETENCIAS.map(c => ({ id: c, texto: NOMES_COMPETENCIA[c], competencia: c, peso }));

export const MODELOS: ModeloFicha[] = [
  {
    id: 'paels-anexo-c', nome: 'Avaliação prática de ATCO (PAELS — CIRCEA 100-51 Anexo C)', uso: 'somativa', escala: 'OBR',
    itens: ITENS_ANEXO_C,
    fonte: 'CIRCEA 100-51/2019, Anexo C "Ficha de Avaliação Prática de ATCO" (usada nas avaliações do PAELS, ICA 100-42) — conferir edição vigente',
    aviso: 'Rendimento = (4·O + 2·B + R) ÷ itens avaliados + 6, calculado dos conceitos que o avaliador marcou. Em estágio, qualquer NS: rendimento "NC – Não Calculado" (item 3.3.5). Evidência para o avaliador; não decide sozinho.',
  },
  {
    id: 'acompanhamento', nome: 'Acompanhamento por competência (CBTA)', uso: 'formativa', escala: 'N',
    itens: itensCbta(),
    fonte: 'ICAO Doc 9868 PANS-TRG, 3ª ed. (2020), ATCO Competency Framework; escala do ATM002',
    aviso: 'Formativa: não gera nota. Registra o que foi observado em cada unidade de competência.',
  },
  {
    id: 'atm002-vetoracao', nome: 'ATM002 — valores estimados e vetoração', uso: 'formativa', escala: 'N',
    itens: [
      { id: 'proa', texto: 'Proa estimada', competencia: 'consciencia_situacional', peso: 1, criterio: 'N1 < 5° · N2 5–10° · N3 ≥ 10°' },
      { id: 'dist15', texto: 'Distância até 15 NM', competencia: 'consciencia_situacional', peso: 1, criterio: 'N1 < 2 · N2 2–4 · N3 ≥ 4 NM' },
      { id: 'dist15m', texto: 'Distância acima de 15 NM', competencia: 'consciencia_situacional', peso: 1, criterio: 'N1 < 3 · N2 3–6 · N3 ≥ 6 NM' },
      { id: 'vel', texto: 'Velocidade estimada', competencia: 'consciencia_situacional', peso: 1, criterio: 'N1 ≤ 10% · N2 10–20% · N3 > 20%' },
      { id: 'eto', texto: 'ETO', competencia: 'consciencia_situacional', peso: 1, criterio: 'N1 < 1 min · N2 1–2 min · N3 ≥ 3 min (2–3 min sem faixa no manual)' },
      { id: 'seplat', texto: 'Separação lateral', competencia: 'separacao_conflitos', peso: 1, criterio: 'N1 5–7 · N2 3–5 ou 7–8 · N3 < 3 ou ≥ 8 NM' },
      { id: 'seplon', texto: 'Separação longitudinal no gate', competencia: 'separacao_conflitos', peso: 1, criterio: 'N1 5–8 · N2 3–5 · N3 < 3 ou > 8 NM' },
      { id: 'curva', texto: 'Ângulo de curva', competencia: 'separacao_conflitos', peso: 1, criterio: 'N1 < 30° · N2 30–45° · N3 > 45°' },
      { id: 'fraseo', texto: 'Fraseologia', competencia: 'comunicacao', peso: 1, criterio: 'MCA 100-16 vigente (v1.3) — conferir' },
    ],
    fonte: 'Limiares derivados do ICEA ATM002 (Manual do Instrutor 2015; Manual do Aluno 2021). Ver docs/atm002_atm015.md §3.1',
    aviso: '4 ou mais N3 no exercício = objetivo não atingido nos exercícios 0044/0045 (indicativo; decide o instrutor).',
  },
  {
    id: 'pratica-integrada', nome: 'Prática ACC/APP — escala A–E', uso: 'somativa', escala: 'AE',
    itens: itensCbta(),
    fonte: 'Escala A–E da ficha da prática integrada ATM015; itens pelas 10 unidades do Doc 9868',
    aviso: 'Os itens e pesos oficiais (anexos A–AA da Sistemática) não foram lidos: pesos editáveis, padrão 1. Nota e conceito são indicativos.',
  },
];

// ---------- registro ----------
export type TipoIntervencao = 'correcao' | 'sugestao' | 'assumiu' | 'boa_pratica';
export const TIPOS_INTERVENCAO: Record<TipoIntervencao, string> = {
  correcao: 'Correção', sugestao: 'Sugestão', assumiu: 'Assumiu a posição', boa_pratica: 'Boa prática',
};
export interface Intervencao { tS: number; hora: string; tipo: TipoIntervencao; competencia: Competencia | null; nota: string }
export interface Resposta { nivel: string | null; obs: string; peso: number }
export interface Evidencias { fonte: string; contagem: Record<string, number>; duracaoS: number; /** Cenário pronto: linhas (rótulo, valor) das métricas. */ resumo?: [string, string][] }

export interface RegistroFicha {
  id: string; versao: 1; modelo: string;
  exercicio: string; console: string; codigoAluno: string; codigoInstrutor: string;
  criadoEm: string; inicioMs: number | null; acumuladoS: number; encerradoEm: string | null;
  respostas: Record<string, Resposta>;
  intervencoes: Intervencao[];
  evidencias: Evidencias | null;
  parecer: string; cienciaAluno: boolean;
  /** Cabeçalho e rodapé do Anexo C (opcionais; fichas antigas não têm). Sem nomes: só códigos e texto operacional. */
  finalidade?: string; local?: string; tempoControleMin?: number | null; tempoAssistenteMin?: number | null;
}

/**
 * Código de aluno/instrutor: 2–16 caracteres, letras maiúsculas, dígitos e hífen (ex.: AL-023, INS07).
 * Rejeita o que parece dado pessoal: espaço (nome), só dígitos com 11 (CPF) ou 7 (SARAM), "@" (e-mail).
 */
export function codigoValido(c: string): boolean {
  const v = c.trim();
  if (!/^[A-Z0-9-]{2,16}$/.test(v)) return false;
  const dig = v.replace(/\D/g, '');
  if (/^\d+$/.test(v.replace(/-/g, '')) && (dig.length === 11 || dig.length === 7)) return false;
  return true;
}

export function novoRegistro(modelo: ModeloFicha, base: Partial<RegistroFicha> = {}, agora = new Date()): RegistroFicha {
  const respostas: Record<string, Resposta> = {};
  for (const it of modelo.itens) respostas[it.id] = { nivel: null, obs: '', peso: it.peso };
  return {
    id: `F${agora.getTime().toString(36).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0')}`,
    versao: 1, modelo: modelo.id, exercicio: '', console: '', codigoAluno: '', codigoInstrutor: '',
    criadoEm: agora.toISOString(), inicioMs: null, acumuladoS: 0, encerradoEm: null,
    respostas, intervencoes: [], evidencias: null, parecer: '', cienciaAluno: false,
    finalidade: '', local: '', tempoControleMin: null, tempoAssistenteMin: null, ...base,
  };
}

/** Tempo decorrido do exercício (s): acumulado + trecho em curso. */
export const decorridoS = (r: RegistroFicha, agoraMs = Date.now()) =>
  r.acumuladoS + (r.inicioMs !== null ? (agoraMs - r.inicioMs) / 1000 : 0);

export function registrarIntervencao(r: RegistroFicha, tipo: TipoIntervencao, competencia: Competencia | null, nota = '', agora = new Date()): Intervencao {
  const i = { tS: Math.round(decorridoS(r, agora.getTime())), hora: agora.toISOString(), tipo, competencia, nota };
  r.intervencoes.push(i); return i;
}

/** Conceitos da Sistemática ATM015 2022 (recomendação de docs/atm002_atm015.md §3.2). Indicativo. */
export function conceito(pct: number): string {
  return pct >= 90 ? 'Ótimo' : pct >= 80 ? 'Bom' : pct >= 70 ? 'Regular' : 'Insuficiente';
}

export interface Resultado {
  preenchidos: number; total: number; naoObservados: number;
  /** Escala numérica: Σ(valor × peso) ÷ Σ(máximo × peso) dos itens observados, em %. */
  percentual: number | null; conceito: string | null;
  /** Escala N: número de N3 (penalizações) e a regra dos 4 N3. */
  n3: number; objetivoNaoAtingido: boolean;
  intervencoesPorHora: number | null;
  /** Escala O/B/R/NS (Anexo C): contagem por conceito, itens avaliados (sem NA), rendimento e o caso NC. */
  obr: { O: number; B: number; R: number; NS: number; NA: number; avaliados: number; rendimento: number | null; nc: boolean } | null;
  porCompetencia: Record<string, { intervencoes: number; nivel: string | null }>;
}

export function avaliar(modelo: ModeloFicha, r: RegistroFicha, agoraMs = Date.now()): Resultado {
  const esc = ESCALAS[modelo.escala];
  let soma = 0, max = 0, pre = 0, no = 0, n3 = 0;
  const cont: Record<string, number> = { O: 0, B: 0, R: 0, NS: 0, NA: 0 };
  const porCompetencia: Resultado['porCompetencia'] = {};
  for (const c of COMPETENCIAS) porCompetencia[c] = { intervencoes: 0, nivel: null };
  for (const it of modelo.itens) {
    const resp = r.respostas[it.id]; if (!resp?.nivel) continue;
    pre++;
    if (resp.nivel in cont) cont[resp.nivel]++;
    if (resp.nivel === 'NO' || resp.nivel === 'NA') { no++; continue; }
    if (resp.nivel === 'N3') n3++;
    const nv = esc.niveis.find(n => n.id === resp.nivel);
    if (esc.maximo !== null && nv?.valor !== null && nv?.valor !== undefined) { soma += nv.valor * resp.peso; max += esc.maximo * resp.peso; }
    if (it.id === it.competencia) porCompetencia[it.competencia].nivel = resp.nivel;
  }
  for (const i of r.intervencoes) if (i.competencia) porCompetencia[i.competencia].intervencoes++;
  const pct = max > 0 ? Math.round((1000 * soma) / max) / 10 : null;
  const h = decorridoS(r, agoraMs) / 3600;
  return {
    preenchidos: pre, total: modelo.itens.length, naoObservados: no,
    percentual: pct, conceito: pct === null ? null : conceito(pct),
    n3, objetivoNaoAtingido: modelo.escala === 'N' && n3 >= 4,
    obr: modelo.escala !== 'OBR' ? null : (() => {
      const avaliados = cont.O + cont.B + cont.R + cont.NS;
      return { O: cont.O, B: cont.B, R: cont.R, NS: cont.NS, NA: cont.NA, avaliados, rendimento: rendimentoAnexoC(cont.O, cont.B, cont.R, avaliados), nc: cont.NS > 0 };
    })(),
    intervencoesPorHora: h >= 1 / 60 ? Math.round((10 * r.intervencoes.length) / h) / 10 : null,
    porCompetencia,
  };
}

/** Evidências exportadas pelo simulador (botão do painel): contagem de eventos por tipo e duração. */
export function lerEvidencias(json: string): Evidencias {
  const d = JSON.parse(json) as Partial<Evidencias> & { tipo?: string; roteiro?: MetricasRoteiro | null };
  if (d.tipo !== 'evidencias-radar-app-acc' || typeof d.contagem !== 'object' || typeof d.duracaoS !== 'number')
    throw new Error('Arquivo não é um export de evidências do simulador.');
  const ev: Evidencias = { fonte: String(d.fonte ?? ''), contagem: d.contagem as Record<string, number>, duracaoS: d.duracaoS };
  if (d.roteiro && typeof d.roteiro === 'object' && Array.isArray(d.roteiro.conflitos)) ev.resumo = resumoMetricas(d.roteiro);
  // bloco básico ATM002 (basico.html): linhas de resumo prontas
  else if (Array.isArray(d.resumo)) ev.resumo = d.resumo.filter(l => Array.isArray(l) && l.length === 2).map(([k, v]) => [String(k), String(v)] as [string, string]);
  return ev;
}

/** Linhas CSV (uma por item e uma por intervenção) para planilha. Só códigos, sem dado pessoal. */
export function paraCsv(modelo: ModeloFicha, r: RegistroFicha): string {
  const q = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const cab = ['ficha', 'modelo', 'exercicio', 'console', 'aluno', 'instrutor', 'registro', 'item', 'competencia', 'nivel_ou_tipo', 'peso', 't_s', 'obs'];
  const base = [r.id, modelo.id, r.exercicio, r.console, r.codigoAluno, r.codigoInstrutor];
  const l = [cab.join(';')];
  for (const it of modelo.itens) { const x = r.respostas[it.id]; l.push([...base, 'item', it.id, it.competencia, x?.nivel ?? '', x?.peso ?? it.peso, '', x?.obs ?? ''].map(q).join(';')); }
  for (const i of r.intervencoes) l.push([...base, 'intervencao', '', i.competencia ?? '', i.tipo, '', i.tS, i.nota].map(q).join(';'));
  return l.join('\r\n') + '\r\n';
}
