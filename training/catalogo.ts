/**
 * Catálogo de tipos de exercício ATCO por finalidade: FORMAR, PERFIL (testar aptidão) e RECICLAR.
 * Dados em training/exercicios_catalogo.json; fontes em data/normas.json e na lista `fontes` do catálogo.
 * Princípio (módulo, seção 0): todo resultado é evidência; nenhum é critério automático de reprovação.
 */
export type Finalidade = 'formar' | 'perfil' | 'reciclar';
export type Orgao = 'TODOS' | 'TWR' | 'APP' | 'ACC';
export type Competencia =
  | 'consciencia_situacional' | 'gestao_trafego_capacidade' | 'separacao_conflitos' | 'comunicacao'
  | 'coordenacao' | 'situacoes_fora_rotina' | 'solucao_problemas_decisao' | 'autogestao'
  | 'gestao_carga_trabalho' | 'trabalho_equipe';

export interface Fonte { id: string; titulo: string; url: string; tipo: 'primaria' | 'secundaria'; lida: boolean; nota?: string }

export interface TipoExercicio {
  id: string;
  nome: string;
  finalidades: Finalidade[];
  orgao: Orgao;
  bloco_modulo: string | null;      // código já previsto no módulo (A1…D), quando houver
  descricao: string;
  metricas: string[];
  competencias: Competencia[];
  progressao: string;               // como a dificuldade cresce
  fontes: string[];                 // ids em `fontes`
  justificativa: string;            // por que existe, em uma frase, ligada à fonte
  estado: 'implementado' | 'planejado' | 'externo'; // externo = roda em outro simulador (ex.: torre); aqui só o resultado
}

export interface Catalogo { versao: string; aviso: string; fontes: Fonte[]; exercicios: TipoExercicio[] }

export const COMPETENCIAS: Competencia[] = [
  'consciencia_situacional', 'gestao_trafego_capacidade', 'separacao_conflitos', 'comunicacao', 'coordenacao',
  'situacoes_fora_rotina', 'solucao_problemas_decisao', 'autogestao', 'gestao_carga_trabalho', 'trabalho_equipe',
];

export const porFinalidade = (c: Catalogo, f: Finalidade): TipoExercicio[] =>
  c.exercicios.filter(e => e.finalidades.includes(f));

/** Lista de problemas de integridade (vazia = catálogo válido). */
export function validarCatalogo(c: Catalogo): string[] {
  const erros: string[] = [];
  const idsFonte = new Set(c.fontes.map(f => f.id));
  const ids = new Set<string>();
  for (const e of c.exercicios) {
    if (ids.has(e.id)) erros.push(`id duplicado: ${e.id}`);
    ids.add(e.id);
    if (!e.fontes.length) erros.push(`${e.id}: sem fonte`);
    for (const f of e.fontes) if (!idsFonte.has(f)) erros.push(`${e.id}: fonte inexistente ${f}`);
    if (!e.finalidades.length) erros.push(`${e.id}: sem finalidade`);
    if (!e.metricas.length) erros.push(`${e.id}: sem métrica`);
    for (const k of e.competencias) if (!COMPETENCIAS.includes(k)) erros.push(`${e.id}: competência inválida ${k}`);
  }
  for (const f of ['formar', 'perfil', 'reciclar'] as Finalidade[])
    if (!porFinalidade(c, f).length) erros.push(`finalidade sem exercício: ${f}`);
  return erros;
}
