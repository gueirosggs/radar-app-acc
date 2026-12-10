/**
 * Treino de contingências e situações especiais: catálogo, registro das ações e métricas de evidência.
 *
 * Princípios (módulo de avaliação, seção 0): o sistema produz EVIDÊNCIA, nunca reprovação automática; a ficha
 * guarda só códigos (aluno pseudônimo, instrutor por código), nunca dados pessoais (F4).
 *
 * O catálogo público traz só ações GENÉRICAS, tiradas de normas públicas (Doc 4444 PANS-ATM cap. 8 e 15;
 * ICA 100-37) — conferir edição vigente. Os procedimentos do órgão (MOP: telefones, ramais, responsáveis,
 * autonomias de equipamento, fases de transição) NÃO entram no repositório público: vêm de um arquivo privado
 * (`privado/contingencias.json`, fora do Git e do artefato) que o servidor do órgão entrega depois do login.
 * Esse arquivo só acrescenta ações e troca textos; as métricas são as mesmas.
 */

export type Papel = 'ATCO' | 'ASS' | 'COORD' | 'SUP' | 'CHEFE';
export type Categoria = 'emergencia_voo' | 'degradacao_tecnica' | 'seguranca';
/** Como o simulador provoca a situação. */
export type Gatilho =
  | { k: 'ssr'; codigo: '7500' | '7600' | '7700' }
  | { k: 'descida_emergencia' } | { k: 'combustivel'; nivel: 'minimo' | 'emergencia' } | { k: 'medica' }
  | { k: 'radar'; perda: 'parcial' | 'total' } | { k: 'frequencia'; perda: 'parcial' | 'total' }
  | { k: 'energia' } | { k: 'gnss' } | { k: 'acas' };

export interface Acao {
  id: string; papel: Papel; texto: string;
  /** Prazo de referência para a evidência (s desde o gatilho). Escolha de projeto, não valor normativo. */
  prazoS?: number;
  /** Ações que devem vir antes (ordem esperada). */
  depoisDe?: string[];
  fonte: string;
}
export interface Contingencia {
  id: string; nome: string; categoria: Categoria; gatilho: Gatilho; acoes: Acao[];
  /** Exercícios do catálogo que usam esta situação. */
  exercicios: string[]; fonte: string;
}

const D4444 = 'Doc 4444 PANS-ATM, cap. 15 — conferir edição vigente';
const D4444_8 = 'Doc 4444 PANS-ATM, 8.8.3 (falha de equipamento) — conferir edição vigente';
const ICA = 'ICA 100-37 — conferir edição vigente';
const MOP = 'MOP do órgão (arquivo privado)';

/** Catálogo genérico. Os prazos são referências de projeto para medir, nunca limites de aprovação. */
export const CONTINGENCIAS: Contingencia[] = [
  { id: 'CT-EMG', nome: 'Emergência declarada (7700 / MAYDAY / PAN PAN)', categoria: 'emergencia_voo', gatilho: { k: 'ssr', codigo: '7700' },
    exercicios: ['RC-01'], fonte: D4444, acoes: [
      { id: 'reconhecer', papel: 'ATCO', texto: 'Reconhecer a emergência e confirmar intenções do piloto', prazoS: 30, fonte: D4444 },
      { id: 'prioridade', papel: 'ATCO', texto: 'Dar prioridade e separar o restante do tráfego', depoisDe: ['reconhecer'], prazoS: 120, fonte: D4444 },
      { id: 'informar_sup', papel: 'ATCO', texto: 'Informar coordenador/supervisor', prazoS: 60, fonte: ICA },
      { id: 'coordenar', papel: 'COORD', texto: 'Coordenar com órgãos adjacentes e aeródromo de destino', depoisDe: ['informar_sup'], prazoS: 180, fonte: D4444 },
      { id: 'alerta', papel: 'SUP', texto: 'Acionar o serviço de alerta conforme a fase', depoisDe: ['informar_sup'], fonte: ICA },
      { id: 'registro', papel: 'SUP', texto: 'Registrar no LRO', depoisDe: ['alerta'], fonte: ICA } ] },
  { id: 'CT-COM', nome: 'Falha de comunicações da aeronave (7600)', categoria: 'emergencia_voo', gatilho: { k: 'ssr', codigo: '7600' },
    exercicios: ['RC-09'], fonte: D4444, acoes: [
      { id: 'detectar', papel: 'ATCO', texto: 'Detectar a falha e tentar outros meios (outra frequência, IDENT, 121,5)', prazoS: 60, fonte: D4444 },
      { id: 'prever', papel: 'ATCO', texto: 'Prever a trajetória pela regra de falha de comunicações e separar', depoisDe: ['detectar'], prazoS: 120, fonte: D4444 },
      { id: 'informar_sup', papel: 'ATCO', texto: 'Informar coordenador/supervisor', prazoS: 60, fonte: ICA },
      { id: 'coordenar', papel: 'COORD', texto: 'Avisar órgãos na rota prevista e no destino', depoisDe: ['informar_sup'], prazoS: 180, fonte: D4444 } ] },
  { id: 'CT-ILI', nome: 'Interferência ilícita (7500)', categoria: 'seguranca', gatilho: { k: 'ssr', codigo: '7500' },
    exercicios: ['RC-01'], fonte: D4444, acoes: [
      { id: 'confirmar', papel: 'ATCO', texto: 'Confirmar o código sem expor a aeronave (fraseologia prevista)', prazoS: 30, fonte: D4444 },
      { id: 'atender', papel: 'ATCO', texto: 'Atender aos pedidos e separar o restante do tráfego', depoisDe: ['confirmar'], fonte: D4444 },
      { id: 'informar_sup', papel: 'ATCO', texto: 'Informar supervisor', prazoS: 60, fonte: ICA },
      { id: 'acionar', papel: 'SUP', texto: 'Acionar a cadeia prevista no MOP', depoisDe: ['informar_sup'], fonte: MOP } ] },
  { id: 'CT-DES', nome: 'Descida de emergência', categoria: 'emergencia_voo', gatilho: { k: 'descida_emergencia' },
    exercicios: ['RC-10'], fonte: D4444, acoes: [
      { id: 'reconhecer', papel: 'ATCO', texto: 'Reconhecer a descida e informar o tráfego afetado', prazoS: 30, fonte: D4444 },
      { id: 'separar', papel: 'ATCO', texto: 'Separar o tráfego abaixo (proas e níveis)', depoisDe: ['reconhecer'], prazoS: 90, fonte: D4444 },
      { id: 'coordenar', papel: 'COORD', texto: 'Coordenar com o setor/órgão abaixo', prazoS: 120, fonte: D4444 } ] },
  { id: 'CT-CMB', nome: 'Combustível mínimo / emergência de combustível', categoria: 'emergencia_voo', gatilho: { k: 'combustivel', nivel: 'minimo' },
    exercicios: ['RC-01'], fonte: D4444, acoes: [
      { id: 'reconhecer', papel: 'ATCO', texto: 'Reconhecer e informar atraso previsto', prazoS: 30, fonte: D4444 },
      { id: 'informar_sup', papel: 'ATCO', texto: 'Informar coordenador/supervisor', prazoS: 60, fonte: ICA } ] },
  { id: 'CT-RDP', nome: 'Degradação parcial da vigilância', categoria: 'degradacao_tecnica', gatilho: { k: 'radar', perda: 'parcial' },
    exercicios: ['RC-02'], fonte: D4444_8, acoes: [
      { id: 'detectar', papel: 'ATCO', texto: 'Detectar a degradação e informar o supervisor', prazoS: 30, fonte: D4444_8 },
      { id: 'tecnico', papel: 'SUP', texto: 'Acionar a manutenção', depoisDe: ['detectar'], prazoS: 120, fonte: MOP },
      { id: 'separacao', papel: 'COORD', texto: 'Aumentar separações / restringir fluxo na área afetada', depoisDe: ['detectar'], prazoS: 180, fonte: D4444_8 },
      { id: 'fluxo', papel: 'SUP', texto: 'Informar gerenciamento de fluxo e órgãos adjacentes', depoisDe: ['tecnico'], fonte: MOP },
      { id: 'registro', papel: 'SUP', texto: 'Registrar no LRO', fonte: ICA } ] },
  { id: 'CT-RDT', nome: 'Perda total da visualização (transição para convencional)', categoria: 'degradacao_tecnica', gatilho: { k: 'radar', perda: 'total' },
    exercicios: ['RC-02'], fonte: D4444_8, acoes: [
      { id: 'detectar', papel: 'ATCO', texto: 'Detectar a perda e informar o supervisor', prazoS: 15, fonte: D4444_8 },
      { id: 'fichas', papel: 'ATCO', texto: 'Passar às fichas de progressão / posições reportadas', depoisDe: ['detectar'], prazoS: 120, fonte: D4444_8 },
      { id: 'separacao', papel: 'ATCO', texto: 'Estabelecer separação não radar (vertical primeiro)', depoisDe: ['detectar'], prazoS: 180, fonte: D4444_8 },
      { id: 'restringir', papel: 'COORD', texto: 'Restringir entradas e coordenar com adjacentes', depoisDe: ['detectar'], prazoS: 180, fonte: D4444_8 },
      { id: 'tecnico', papel: 'SUP', texto: 'Acionar manutenção, gerenciamento de fluxo e chefe de equipe', depoisDe: ['detectar'], prazoS: 120, fonte: MOP },
      { id: 'registro', papel: 'SUP', texto: 'Registrar no LRO', fonte: ICA } ] },
  { id: 'CT-FRQ', nome: 'Falha de frequência do setor', categoria: 'degradacao_tecnica', gatilho: { k: 'frequencia', perda: 'parcial' },
    exercicios: ['RC-09'], fonte: D4444, acoes: [
      { id: 'detectar', papel: 'ATCO', texto: 'Detectar e passar à frequência secundária', prazoS: 30, fonte: MOP },
      { id: 'autorizar', papel: 'COORD', texto: 'Autorizar a mudança de frequência primária', depoisDe: ['detectar'], prazoS: 120, fonte: MOP },
      { id: 'tecnico', papel: 'SUP', texto: 'Acionar a manutenção', depoisDe: ['detectar'], prazoS: 120, fonte: MOP },
      { id: 'adjacentes', papel: 'COORD', texto: 'Avisar adjacentes da frequência em uso', depoisDe: ['autorizar'], fonte: MOP } ] },
  { id: 'CT-ENE', nome: 'Falha de energia', categoria: 'degradacao_tecnica', gatilho: { k: 'energia' },
    exercicios: ['RC-02'], fonte: MOP, acoes: [
      { id: 'detectar', papel: 'ATCO', texto: 'Detectar e informar o supervisor', prazoS: 30, fonte: MOP },
      { id: 'tecnico', papel: 'SUP', texto: 'Acionar manutenção e chefe de equipe', depoisDe: ['detectar'], prazoS: 120, fonte: MOP },
      { id: 'fluxo', papel: 'SUP', texto: 'Informar gerenciamento de fluxo e adjacentes', depoisDe: ['tecnico'], fonte: MOP },
      { id: 'registro', papel: 'SUP', texto: 'Registrar no LRO', fonte: ICA } ] },
  { id: 'CT-GNS', nome: 'Perda de GNSS', categoria: 'degradacao_tecnica', gatilho: { k: 'gnss' },
    exercicios: ['RC-08'], fonte: MOP, acoes: [
      { id: 'reconhecer', papel: 'ATCO', texto: 'Reconhecer o reporte e passar a vetoração / navegação convencional', prazoS: 60, fonte: MOP },
      { id: 'informar_sup', papel: 'ATCO', texto: 'Informar supervisor', prazoS: 120, fonte: MOP },
      { id: 'registro', papel: 'SUP', texto: 'Registrar no LRO (matrícula, pontos de perda e de retorno do sinal)', fonte: MOP } ] },
];

/** Acrescenta ações e textos do arquivo privado do órgão (MOP). Nunca remove ações genéricas. */
export function mesclarPrivado(base: Contingencia[], privado: { id: string; acoes?: Acao[]; nome?: string }[]): Contingencia[] {
  return base.map(c => {
    const p = privado.find(x => x.id === c.id); if (!p) return c;
    const extras = (p.acoes ?? []).filter(a => !c.acoes.some(b => b.id === a.id));
    const trocadas = c.acoes.map(a => ({ ...a, ...(p.acoes ?? []).find(b => b.id === a.id) }));
    return { ...c, nome: p.nome ?? c.nome, acoes: [...trocadas, ...extras] };
  });
}

export interface Marca { acao: string; papel: Papel; tS: number }
export interface ResultadoAcao { id: string; papel: Papel; feita: boolean; tS: number | null; prazoS: number | null; noPrazo: boolean | null; foraDeOrdem: boolean }
export interface Evidencia {
  contingencia: string; exercicio: string; orgao: string; aluno: string; instrutor: string; inicio: string;
  gatilhoS: number; fimS: number; primeiraRespostaS: number | null; acoes: ResultadoAcao[];
  feitas: number; esperadas: number; noPrazo: number; foraDeOrdem: number;
  perdasSeparacao: number; menorSeparacaoNm: number | null; observacoes: string[];
  versaoApp: string; normas: string[]; aviso: string;
}

/** Registro de uma contingência num exercício. O instrutor (ou o simulador) marca cada ação quando ela acontece. */
export class RegistroContingencia {
  private marcas: Marca[] = []; private obs: string[] = [];
  perdasSeparacao = 0; menorSeparacaoNm: number | null = null;
  constructor(readonly c: Contingencia, readonly gatilhoS: number,
    readonly meta: { exercicio: string; orgao: string; aluno: string; instrutor: string; inicio: string; versaoApp: string }) {
    // F4: só códigos — recusa algo que pareça nome próprio com espaço
    for (const k of ['aluno', 'instrutor'] as const) if (/\s/.test(meta[k])) throw new Error(`${k}: use código, não nome`);
  }
  marcar(acao: string, papel: Papel, tS: number) {
    if (!this.c.acoes.some(a => a.id === acao)) throw new Error(`ação desconhecida: ${acao}`);
    if (!this.marcas.some(m => m.acao === acao)) this.marcas.push({ acao, papel, tS });
  }
  separacao(nm: number, minimoNm: number) {
    if (this.menorSeparacaoNm === null || nm < this.menorSeparacaoNm) this.menorSeparacaoNm = nm;
    if (nm < minimoNm) this.perdasSeparacao++;
  }
  observar(texto: string) { this.obs.push(texto); }
  fechar(fimS: number): Evidencia {
    const feitas = new Map(this.marcas.map(m => [m.acao, m]));
    const acoes: ResultadoAcao[] = this.c.acoes.map(a => {
      const m = feitas.get(a.id), dt = m ? m.tS - this.gatilhoS : null;
      const foraDeOrdem = !!m && (a.depoisDe ?? []).some(d => { const x = feitas.get(d); return !x || x.tS > m.tS; });
      return { id: a.id, papel: a.papel, feita: !!m, tS: dt, prazoS: a.prazoS ?? null,
        noPrazo: dt === null || a.prazoS === undefined ? null : dt <= a.prazoS, foraDeOrdem };
    });
    const tempos = acoes.filter(a => a.tS !== null).map(a => a.tS as number);
    return {
      contingencia: this.c.id, ...this.meta, gatilhoS: this.gatilhoS, fimS,
      primeiraRespostaS: tempos.length ? Math.min(...tempos) : null, acoes,
      feitas: acoes.filter(a => a.feita).length, esperadas: acoes.length,
      noPrazo: acoes.filter(a => a.noPrazo).length, foraDeOrdem: acoes.filter(a => a.foraDeOrdem).length,
      perdasSeparacao: this.perdasSeparacao, menorSeparacaoNm: this.menorSeparacaoNm, observacoes: this.obs,
      normas: [...new Set(this.c.acoes.map(a => a.fonte))],
      aviso: 'Evidência para o instrutor e a chefia; não é critério automático de reprovação (ICA 100-18; módulo, seção 0).',
    };
  }
}

/** Linha CSV para o histórico (uma por contingência treinada). */
export function evidenciaCsv(e: Evidencia): string {
  const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [e.inicio, e.orgao, e.exercicio, e.contingencia, e.aluno, e.instrutor, e.primeiraRespostaS, e.feitas, e.esperadas,
    e.noPrazo, e.foraDeOrdem, e.perdasSeparacao, e.menorSeparacaoNm, e.versaoApp].map(q).join(';');
}
export const CSV_CABECALHO = 'inicio;orgao;exercicio;contingencia;aluno;instrutor;primeira_resposta_s;feitas;esperadas;no_prazo;fora_de_ordem;perdas_separacao;menor_separacao_nm;versao_app';

/** SHA-256 do registro (integridade da evidência na inspeção): qualquer alteração muda o resumo. */
export async function resumoIntegridade(e: Evidencia): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(e));
  const h = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
