/**
 * Cenários prontos (roteiros) dos exercícios FO-01 a FO-06 (training/exercicios_catalogo.json).
 *
 * Um roteiro troca a mistura aleatória por uma lista fixa de aeronaves, com hora de entrada e geometria
 * escolhidas para que a situação de treino aconteça (conflito, fila, excesso, coordenação). Quem termina
 * a rota sai do cenário (não reentra). Fase 1: geometria ILUSTRATIVA, indicativos e tráfego fictícios;
 * nada aqui é procedimento publicado. Os números de cada roteiro são escolhas de projeto para criar a
 * situação, não valores normativos. As métricas são evidência para o instrutor, nunca critério automático
 * de reprovação (módulo, seção 0).
 *
 * Tipos de item:
 *  - `reta`: voo reto que passa pelo ponto `por` (x,y em NM no plano do CRCEA-SE) com rumo magnético `rumoM`,
 *    `emS` segundos depois de entrar. A posição inicial é calculada para trás com a TAS programada do tipo
 *    (sem vento). Nível: `nivelFt` no início, `nivelEmPFt` no ponto (padrão = início) e `nivelFinalFt` no fim.
 *  - `chegada`: chegada ao aeródromo pelo portão `portao` (0–4 = −60°…+60°), rota de sempre (portão → IF → 8 NM).
 *  - `partida`: partida pela SID ilustrativa, portão de saída `saida` (0–4 = −90°…+90°).
 * `entraS` é a hora de entrada (s desde o início); `tipo` fixa o tipo da aeronave (ICAO).
 */
import type { Ponto } from './cenario';

export type ItemRoteiro =
  | { k: 'reta'; por: Ponto; rumoM: number; emS: number; nivelFt: number; nivelEmPFt?: number; nivelFinalFt?: number; depoisNm?: number; entraS?: number; tipo?: string }
  | { k: 'chegada'; aero: string; portao: number; entraS?: number; tipo?: string }
  | { k: 'partida'; aero: string; saida: number; entraS?: number; tipo?: string };

export interface Roteiro {
  id: string;
  /** Exercício do catálogo (training/exercicios_catalogo.json). */
  fo: string;
  nome: string;
  /** Passo da progressão do catálogo (1 = o mais simples). */
  passo: number;
  /** Console sugerido para o aluno; null = só observação (todos os setores automáticos). */
  console: string | null;
  objetivo: string;
  /** O que o instrutor observa (evidência; ver `assessment/metricas_roteiro.ts`). */
  observar: string[];
  /** Duração sugerida (s). */
  duracaoS: number;
  itens: ItemRoteiro[];
}

/** Pontos de cruzamento (NM no plano do CRCEA-SE). Ilustrativos: escolhidos dentro do setor indicado. */
const P_ACC_BS = { x: 0, y: 120 };      // ACC-BS, longe das TMA
const P_ACC_CW1 = { x: 0, y: -60 };     // ACC-CW, a leste da TMA-SP
const P_ACC_CW2 = { x: 40, y: -120 };   // ACC-CW, mais ao sul

export const ROTEIROS: Roteiro[] = [
  {
    id: 'FO-01-1', fo: 'FO-01', nome: 'Monitoramento: um conflito em rota', passo: 1, console: null,
    objetivo: 'Só monitorar (sem instruir). Anunciar o conflito com o comando CF antes do STCA.',
    observar: ['antecedência da marcação em relação ao primeiro alerta STCA', 'conflitos não marcados', 'marcações sem conflito'],
    duracaoS: 900,
    itens: [
      // o conflito: FL350 nos dois (rumos 090 e 000 magnéticos, ambos ímpares pela semicircular), cruzam em 6 min
      { k: 'reta', por: P_ACC_BS, rumoM: 90, emS: 360, nivelFt: 35000, tipo: 'A320' },
      { k: 'reta', por: P_ACC_BS, rumoM: 0, emS: 360, nivelFt: 35000, tipo: 'B738' },
      // tráfego já separado (distratores): mesmo ponto, 2.000 ft acima; paralelo a 20 NM; sentido oposto em nível par
      { k: 'reta', por: P_ACC_BS, rumoM: 45, emS: 360, nivelFt: 37000, tipo: 'E195' },
      { k: 'reta', por: { x: 0, y: 140 }, rumoM: 90, emS: 360, nivelFt: 35000, tipo: 'A321' },
      { k: 'reta', por: { x: 30, y: 100 }, rumoM: 270, emS: 300, nivelFt: 36000, tipo: 'B763' },
    ],
  },
  {
    id: 'FO-02-1', fo: 'FO-02', nome: 'Vetoração: chegadas convergentes ao IF', passo: 1, console: 'APP-SP',
    objetivo: 'Separar só com proas (sem nível nem velocidade): curva mínima suficiente e retorno à rota.',
    observar: ['menor separação', 'milhas extras voadas', 'instruções por aeronave', 'perdas STCA'],
    duracaoS: 1200,
    itens: [
      // portões simétricos (−60° e +60°): mesma distância ao IF, mesma hora → chegam juntos no mesmo nível
      { k: 'chegada', aero: 'SBSP', portao: 0, entraS: 0, tipo: 'A320' },
      { k: 'chegada', aero: 'SBSP', portao: 4, entraS: 0, tipo: 'B738' },
      { k: 'chegada', aero: 'SBSP', portao: 1, entraS: 150, tipo: 'E195' },
      { k: 'chegada', aero: 'SBSP', portao: 3, entraS: 150, tipo: 'A321' },
    ],
  },
  {
    id: 'FO-03-1', fo: 'FO-03', nome: 'Separação vertical: subida e descida cruzando nível', passo: 1, console: 'ACC-CW',
    objetivo: 'Autorizar subida e descida pelos níveis ocupados (níveis intermediários, razão necessária).',
    observar: ['perdas de separação vertical', 'níveis intermediários usados', 'atraso na subida/descida', 'níveis fora da semicircular'],
    duracaoS: 1200,
    itens: [
      // par 1: nivelado FL330 (rumo 090) × subida FL290→FL370 cruzando o FL330 no ponto (rumo 000)
      { k: 'reta', por: P_ACC_CW1, rumoM: 90, emS: 300, nivelFt: 33000, tipo: 'A320' },
      { k: 'reta', por: P_ACC_CW1, rumoM: 0, emS: 300, nivelFt: 29000, nivelEmPFt: 33000, nivelFinalFt: 37000, tipo: 'B738' },
      // par 2: nivelado FL340 (rumo 270) × descida FL380→FL300 cruzando o FL340 no ponto (rumo 200)
      { k: 'reta', por: P_ACC_CW2, rumoM: 270, emS: 420, nivelFt: 34000, tipo: 'A332' },
      { k: 'reta', por: P_ACC_CW2, rumoM: 200, emS: 420, nivelFt: 38000, nivelEmPFt: 34000, nivelFinalFt: 30000, tipo: 'E195' },
    ],
  },
  {
    id: 'FO-04-1', fo: 'FO-04', nome: 'Sequenciamento: 6 chegadas com esteira mista', passo: 1, console: 'APP-SP',
    objetivo: 'Montar a sequência para a final com espaçamento de esteira, usando velocidade e vetoração.',
    observar: ['espaçamento na cabeceira (real × exigido)', 'milhas extras voadas', 'atraso', 'alertas de esteira'],
    duracaoS: 1800,
    itens: [
      { k: 'chegada', aero: 'SBSP', portao: 2, entraS: 0, tipo: 'B763' },
      { k: 'chegada', aero: 'SBSP', portao: 0, entraS: 20, tipo: 'A320' },
      { k: 'chegada', aero: 'SBSP', portao: 4, entraS: 40, tipo: 'B738' },
      { k: 'chegada', aero: 'SBSP', portao: 1, entraS: 90, tipo: 'B77W' },
      { k: 'chegada', aero: 'SBSP', portao: 3, entraS: 110, tipo: 'E195' },
      { k: 'chegada', aero: 'SBSP', portao: 2, entraS: 150, tipo: 'AT76' },
    ],
  },
  {
    id: 'FO-05-1', fo: 'FO-05', nome: 'Espera: excesso de chegadas', passo: 1, console: 'APP-SP',
    objetivo: 'Mandar para a espera, escalonar os níveis na pilha e liberar na ordem certa.',
    observar: ['tempo total em espera', 'ordem de saída da espera', 'perdas de separação'],
    duracaoS: 2400,
    // 10 chegadas em 3 min (3,3/min) para uma pista: bem acima do que a final absorve (≈ 1 a cada 2 min a 5 NM)
    itens: [0, 1, 2, 3, 4, 0, 1, 2, 3, 4].map((portao, k) => ({ k: 'chegada' as const, aero: 'SBSP', portao, entraS: k * 20, tipo: k % 4 === 3 ? 'B763' : 'A320' })),
  },
  {
    id: 'FO-06-1', fo: 'FO-06', nome: 'Coordenação: fluxo APP-SP ↔ ACC-CW e ACC-BS', passo: 1, console: 'ACC-CW',
    objetivo: 'Aceitar o que entra, oferecer o que sai antes do limite e transferir a comunicação.',
    observar: ['ofertas antes do limite', 'limite cruzado sem handoff', 'antecedência das ofertas', 'transferências de comunicação'],
    duracaoS: 1500,
    itens: [
      // entram no ACC-CW vindos da TMA-SP (o APP oferece; o aluno aceita)
      // (portões de saída SSP4 e SSP5, a oeste: saem da TMA-SP direto no ACC-CW, sem passar pelo corredor)
      { k: 'partida', aero: 'SBSP', saida: 3, entraS: 0, tipo: 'A320' },
      { k: 'partida', aero: 'SBSP', saida: 4, entraS: 120, tipo: 'B738' },
      // chegadas que começam no ACC-CW (portões GSP1 e GSP2) e entram na TMA-SP (o aluno oferece ao APP)
      { k: 'chegada', aero: 'SBSP', portao: 1, entraS: 0, tipo: 'E195' },
      { k: 'chegada', aero: 'SBSP', portao: 0, entraS: 180, tipo: 'A321' },
      // sobrevoo do ACC-CW para o ACC-BS (oferecer) e do ACC-BS para o ACC-CW (aceitar)
      { k: 'reta', por: { x: 20, y: 38 }, rumoM: 20, emS: 400, nivelFt: 35000, tipo: 'B77W' },
      { k: 'reta', por: { x: -20, y: 38 }, rumoM: 200, emS: 500, nivelFt: 36000, tipo: 'A332' },
    ],
  },
];

export const roteiro = (id: string) => ROTEIROS.find(r => r.id === id) ?? null;
