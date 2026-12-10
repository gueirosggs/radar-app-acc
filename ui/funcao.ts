/**
 * Função escolhida no painel (Função: ATCO, Assistente, Coordenador, Supervisor, Chefe de Equipe, Instrutor).
 * Assistente e coordenador não dão instrução a aeronave: coordenam, observam o NR e informam o supervisor
 * (MOP do APP-RJ, atribuições; documento do órgão). Linha de comando, painel da aeronave e menu de alterações
 * consultam semInstrucao() antes de instruir.
 */
export const FUNCOES_SEM_INSTRUCAO = ['ASSIST', 'COORD'];
export const MSG_SEM_INSTRUCAO = 'Assistente e coordenador não dão instrução a aeronave: coordenam e informam o supervisor';
export const funcaoAtual = () => document.querySelector<HTMLSelectElement>('#cenario')?.value ?? '';
export const semInstrucao = () => FUNCOES_SEM_INSTRUCAO.includes(funcaoAtual());
