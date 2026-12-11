/**
 * Função escolhida no painel (Função: ATCO, Assistente, Coordenador, Supervisor, Chefe de Equipe, Instrutor).
 * Não dão instrução a aeronave:
 *  - assistente e coordenador: coordenam, observam o NR e informam o supervisor (MOP do APP-RJ 2026/01, atribuições);
 *  - Chefe de Equipe: função administrativa, sem a linha de comando (decisão do idealizador: "o chefe de equipe
 *    geralmente não é" instrutor). O supervisor segue com ela, porque pode ser o instrutor da turma.
 * Linha de comando, painel da aeronave e menu de alterações consultam semInstrucao() antes de instruir.
 */
export const FUNCOES_SEM_INSTRUCAO = ['ASSIST', 'COORD', 'CHEFE'];
const MSG: Record<string, string> = {
  ASSIST: 'Assistente e coordenador não dão instrução a aeronave: coordenam e informam o supervisor',
  COORD: 'Assistente e coordenador não dão instrução a aeronave: coordenam e informam o supervisor',
  CHEFE: 'Chefe de Equipe não dá instrução a aeronave: a função é administrativa (quem instrui como instrutor é o supervisor)',
};
export const funcaoAtual = () => document.querySelector<HTMLSelectElement>('#cenario')?.value ?? '';
export const semInstrucao = () => FUNCOES_SEM_INSTRUCAO.includes(funcaoAtual());
/** Mensagem da recusa, conforme a função escolhida. */
export const msgSemInstrucao = () => MSG[funcaoAtual()] ?? MSG.ASSIST;
