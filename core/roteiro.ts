/**
 * Cenários prontos (roteiros) dos exercícios FO-01 a FO-06 e FO-17 (training/exercicios_catalogo.json).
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
 * `pedido`: o piloto faz um pedido `aposS` segundos depois de entrar (FO-06 passos 3 e 4); a estação do
 *   pseudopiloto o fala. `tipo`: 'nivel' (padrão; `nivelFt`), 'desvio' (`lado` D/E e `graus`, desvio por tempo),
 *   'direto' (`fixo`; sem ele, o fixo nomeado depois do próximo na rota) ou 'descida' (descida antecipada).
 *
 * Abaixo do FL140, dentro da TMA, os itens `reta` não seguem a regra semicircular: é tráfego vetorado com
 * altitude atribuída pelo controle (decisão de projeto para criar cruzamentos e frontais no mesmo nível).
 */
type Pedido = { pedido?: { aposS: number; motivo: string } & (
  | { tipo?: 'nivel'; nivelFt: number }
  | { tipo: 'desvio'; lado: 'D' | 'E'; graus: number }
  | { tipo: 'direto'; fixo?: string }
  | { tipo: 'descida' }) };
import type { Ponto } from './cenario';

/** `ind`: indicativo fixo (grade SIROS, `core/grade.ts`); sem ele, o motor sorteia um fictício. */
/**
 * `desvioNivel`: aos `aposS` s depois de entrar, a aeronave sai do nível autorizado para `nivelFt` SEM autorização
 * (desvio de nível / "level bust"), sem fala na frequência — o controlador só percebe pelo modo C (FO-17).
 */
export type ItemRoteiro = Pedido & { ind?: string; desvioNivel?: { aposS: number; nivelFt: number } } & (
  | { k: 'reta'; por: Ponto; rumoM: number; emS: number; nivelFt: number; nivelEmPFt?: number; nivelFinalFt?: number; depoisNm?: number; entraS?: number; tipo?: string }
  | { k: 'chegada'; aero: string; portao: number; entraS?: number; tipo?: string }
  | { k: 'partida'; aero: string; saida: number; entraS?: number; tipo?: string }
  | { k: 'ponte'; deSP: boolean; entraS?: number; tipo?: string });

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
  /**
   * Pares de itens (índices em `itens`) que o roteiro faz entrar em conflito. Usado nos testes (o conflito
   * acontece sem ação do aluno) e como gabarito do instrutor no FO-01.
   */
  conflitos?: [number, number][];
  itens: ItemRoteiro[];
  /**
   * Pilotos cumprem o RA do TCAS (manobra vertical, relato na fonia, retorno ao nível) — `core/acas.ts`, PARAM_RA.
   * Fora dos roteiros que ligam isto, o RA é só registrado (sem manobra), para não mudar os exercícios antigos.
   */
  respostaRa?: boolean;
  /** Grade de voos (`core/grade.ts`): hora UTC (min desde 00:00) que corresponde a T+0 — relógio do exercício. */
  inicioUtcMin?: number;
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
    duracaoS: 900, conflitos: [[0, 1]],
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
    duracaoS: 1200, conflitos: [[0, 1]],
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
    duracaoS: 1200, conflitos: [[0, 1], [2, 3]],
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

// ---------- passos 2 e 3 da progressão ----------
/** Par em cruzamento: dois itens `reta` pelo mesmo ponto, na mesma hora. */
const par = (por: Ponto, rumos: [number, number], emS: number, n: [number, number] | number, tipos: [string, string], extra: { nivelEmPFt?: number; nivelFinalFt?: number } = {}): ItemRoteiro[] => {
  const [n1, n2] = typeof n === 'number' ? [n, n] : n;
  return [
    { k: 'reta', por, rumoM: rumos[0], emS, nivelFt: n1, tipo: tipos[0] },
    { k: 'reta', por, rumoM: rumos[1], emS, nivelFt: n2, tipo: tipos[1], ...extra },
  ];
};
const P_BS2 = { x: -100, y: 170 }, P_BS3 = { x: 110, y: 90 };
const P_CW3 = { x: -40, y: -150 }, P_CW4 = { x: 100, y: -160 };
const P_TSP1 = { x: -80, y: -50 }, P_TSP2 = { x: -115, y: -5 }, P_TSP3 = { x: -100, y: -40 };   // dentro da TMA-SP
/** Chegadas SBSP: portões em rodízio, uma a cada `cada` s, com a lista de tipos dada. */
const fila = (aero: string, portoes: number[], cada: number, tipos: string[], ini = 0): ItemRoteiro[] =>
  tipos.map((tipo, k) => ({ k: 'chegada', aero, portao: portoes[k % portoes.length], entraS: ini + k * cada, tipo }));

ROTEIROS.push(
  {
    id: 'FO-01-2', fo: 'FO-01', nome: 'Monitoramento: dois conflitos em sequência', passo: 2, console: null,
    objetivo: 'Só monitorar. Anunciar cada conflito com CF antes do STCA; ignorar o tráfego já separado.',
    observar: ['antecedência da marcação em relação ao primeiro alerta STCA', 'conflitos não marcados', 'marcações sem conflito'],
    duracaoS: 1000, conflitos: [[0, 1], [2, 3]],
    itens: [
      ...par(P_ACC_BS, [90, 0], 360, 35000, ['A320', 'B738']),
      ...par(P_BS2, [270, 200], 480, 36000, ['E195', 'A321']),          // rumos ≥ 180°: nível par
      { k: 'reta', por: P_ACC_BS, rumoM: 45, emS: 360, nivelFt: 37000, tipo: 'B763' },
      { k: 'reta', por: P_BS2, rumoM: 300, emS: 480, nivelFt: 38000, tipo: 'A332' },
      { k: 'reta', por: { x: 0, y: 140 }, rumoM: 90, emS: 360, nivelFt: 35000, tipo: 'A320' },
      { k: 'reta', por: { x: 60, y: 150 }, rumoM: 135, emS: 300, nivelFt: 33000, tipo: 'B738' },
    ],
  },
  {
    id: 'FO-01-3', fo: 'FO-01', nome: 'Monitoramento: três conflitos quase simultâneos', passo: 3, console: null,
    objetivo: 'Só monitorar. Três conflitos em 1 min, entre 12 aeronaves: anunciar todos, na ordem de urgência.',
    observar: ['antecedência da marcação em relação ao primeiro alerta STCA', 'conflitos não marcados', 'ordem das marcações', 'marcações sem conflito'],
    duracaoS: 1000, conflitos: [[0, 1], [2, 3], [4, 5]],
    itens: [
      ...par(P_ACC_BS, [90, 0], 360, 35000, ['A320', 'B738']),
      ...par(P_BS2, [270, 200], 390, 36000, ['E195', 'A321']),
      ...par(P_BS3, [45, 135], 420, 37000, ['B763', 'A320']),
      { k: 'reta', por: P_ACC_BS, rumoM: 45, emS: 360, nivelFt: 37000, tipo: 'B77W' },
      { k: 'reta', por: P_BS2, rumoM: 300, emS: 390, nivelFt: 38000, tipo: 'A332' },
      { k: 'reta', por: { x: 0, y: 140 }, rumoM: 90, emS: 360, nivelFt: 35000, tipo: 'A320' },
      { k: 'reta', por: { x: 60, y: 150 }, rumoM: 135, emS: 300, nivelFt: 33000, tipo: 'B738' },
      { k: 'reta', por: { x: 150, y: 60 }, rumoM: 270, emS: 420, nivelFt: 34000, tipo: 'E195' },
      { k: 'reta', por: { x: -50, y: 220 }, rumoM: 160, emS: 300, nivelFt: 39000, tipo: 'A321' },
    ],
  },
  {
    id: 'FO-02-2', fo: 'FO-02', nome: 'Vetoração: cruzamentos a 90° na TMA', passo: 2, console: 'APP-SP',
    objetivo: 'Separar só com proas dois cruzamentos a 90° no mesmo nível, sem atrapalhar as chegadas.',
    observar: ['menor separação', 'milhas extras voadas', 'instruções por aeronave', 'perdas STCA'],
    duracaoS: 1200, conflitos: [[0, 1], [2, 3]],
    itens: [
      ...par(P_TSP1, [90, 0], 240, 9000, ['A320', 'E195']),
      ...par(P_TSP2, [180, 270], 360, 8000, ['B738', 'AT76']),
      ...fila('SBSP', [2], 200, ['A321', 'A320']),
    ],
  },
  {
    id: 'FO-02-3', fo: 'FO-02', nome: 'Vetoração: frontais e convergentes', passo: 3, console: 'APP-SP',
    objetivo: 'Separar só com proas dois frontais, um convergente a 45° e as chegadas que convergem ao IF.',
    observar: ['menor separação', 'milhas extras voadas', 'instruções por aeronave', 'perdas STCA'],
    duracaoS: 1500, conflitos: [[0, 1], [2, 3], [4, 5], [6, 7]],
    itens: [
      ...par(P_TSP1, [60, 240], 240, 9000, ['A320', 'B738']),          // frontal
      ...par(P_TSP2, [135, 315], 330, 10000, ['E195', 'A321']),        // frontal
      ...par(P_TSP3, [0, 45], 420, 7000, ['AT76', 'A320']),            // convergente a 45°
      { k: 'chegada', aero: 'SBSP', portao: 0, entraS: 300, tipo: 'B738' },
      { k: 'chegada', aero: 'SBSP', portao: 4, entraS: 300, tipo: 'A320' },
    ],
  },
  {
    id: 'FO-03-2', fo: 'FO-03', nome: 'Separação vertical: três cruzamentos em sequência', passo: 2, console: 'ACC-CW',
    objetivo: 'Três subidas/descidas cruzando níveis ocupados, a cada 2 min: níveis intermediários e razão.',
    observar: ['perdas de separação vertical', 'níveis intermediários usados', 'atraso na subida/descida', 'níveis fora da semicircular'],
    duracaoS: 1300, conflitos: [[0, 1], [2, 3], [4, 5]],
    itens: [
      ...par(P_ACC_CW1, [90, 0], 240, [33000, 29000], ['A320', 'B738'], { nivelEmPFt: 33000, nivelFinalFt: 37000 }),
      ...par(P_ACC_CW2, [270, 200], 360, [34000, 38000], ['A332', 'E195'], { nivelEmPFt: 34000, nivelFinalFt: 30000 }),
      ...par(P_CW3, [45, 120], 480, [35000, 31000], ['A321', 'B763'], { nivelEmPFt: 35000, nivelFinalFt: 39000 }),
      { k: 'reta', por: { x: 80, y: -60 }, rumoM: 0, emS: 300, nivelFt: 31000, tipo: 'E195' },
    ],
  },
  {
    id: 'FO-03-3', fo: 'FO-03', nome: 'Separação vertical: quatro cruzamentos e pilha', passo: 3, console: 'ACC-CW',
    objetivo: 'Quatro cruzamentos verticais em 3 min, um deles sob uma pilha de níveis ocupados.',
    observar: ['perdas de separação vertical', 'níveis intermediários usados', 'atraso na subida/descida', 'níveis fora da semicircular'],
    duracaoS: 1300, conflitos: [[0, 1], [2, 3], [4, 5], [6, 7]],
    itens: [
      ...par(P_ACC_CW1, [90, 0], 240, [33000, 29000], ['A320', 'B738'], { nivelEmPFt: 33000, nivelFinalFt: 37000 }),
      ...par(P_ACC_CW2, [270, 200], 300, [34000, 38000], ['A332', 'E195'], { nivelEmPFt: 34000, nivelFinalFt: 30000 }),
      ...par(P_CW3, [45, 120], 360, [35000, 31000], ['A321', 'B763'], { nivelEmPFt: 35000, nivelFinalFt: 39000 }),
      ...par(P_CW4, [300, 250], 420, [36000, 40000], ['B77W', 'A320'], { nivelEmPFt: 36000, nivelFinalFt: 32000 }),
      // pilha sobre o cruzamento 1: 2.000 ft acima do nível cruzado
      { k: 'reta', por: P_ACC_CW1, rumoM: 90, emS: 240, nivelFt: 35000, tipo: 'E195' },
    ],
  },
  {
    id: 'FO-04-2', fo: 'FO-04', nome: 'Sequenciamento: 9 chegadas, esteira H/M/L', passo: 2, console: 'APP-SP',
    objetivo: 'Sequência de 9 chegadas com leve (C208) e pesados na mistura: espaçamento de esteira.',
    observar: ['espaçamento na cabeceira (real × exigido)', 'milhas extras voadas', 'atraso', 'alertas de esteira'],
    duracaoS: 2100,
    itens: fila('SBSP', [2, 0, 4, 1, 3], 25, ['B763', 'A320', 'C208', 'B738', 'B77W', 'AT76', 'E195', 'A332', 'A320']),
  },
  {
    id: 'FO-04-3', fo: 'FO-04', nome: 'Sequenciamento: 12 chegadas, esteira H/M/L', passo: 3, console: 'APP-SP',
    objetivo: 'Sequência de 12 chegadas em pouco mais de 4 min, com 3 pesados e 2 leves.',
    observar: ['espaçamento na cabeceira (real × exigido)', 'milhas extras voadas', 'atraso', 'alertas de esteira'],
    duracaoS: 2700,
    itens: fila('SBSP', [2, 0, 4, 1, 3], 22, ['B763', 'A320', 'C208', 'B738', 'B77W', 'AT76', 'E195', 'A332', 'A320', 'C208', 'B738', 'A321']),
  },
  {
    id: 'FO-05-2', fo: 'FO-05', nome: 'Espera: duas pilhas (dois lados)', passo: 2, console: 'APP-SP',
    objetivo: 'Excesso dos dois lados da final: duas esperas, níveis em cada pilha e liberação alternada.',
    observar: ['tempo total em espera', 'ordem de saída da espera', 'perdas de separação', 'uso das duas pilhas'],
    duracaoS: 3000,
    // 12 chegadas em 4 min, alternando oeste (GSP1/GSP2) e leste (GSP4/GSP5)
    itens: fila('SBSP', [0, 4, 1, 3], 20, Array.from({ length: 12 }, (_, k) => (k % 5 === 4 ? 'B763' : 'A320'))),
  },
  {
    id: 'FO-05-3', fo: 'FO-05', nome: 'Espera: SBSP e SBGR ao mesmo tempo', passo: 3, console: 'APP-SP',
    objetivo: 'Excesso em dois aeródromos vizinhos: pilhas que não se atrapalham e transferência entre esperas.',
    observar: ['tempo total em espera', 'ordem de saída da espera', 'perdas de separação', 'transferência entre esperas'],
    duracaoS: 3000,
    itens: [
      ...fila('SBSP', [0, 4, 1, 3], 30, Array.from({ length: 8 }, (_, k) => (k % 4 === 3 ? 'B763' : 'A320'))),
      ...fila('SBGR', [0, 4, 2, 1], 30, Array.from({ length: 8 }, (_, k) => (k % 3 === 2 ? 'B77W' : 'B738')), 15),
    ],
  },
  {
    id: 'FO-06-2', fo: 'FO-06', nome: 'Coordenação: três setores adjacentes', passo: 2, console: 'ACC-CW',
    objetivo: 'Aceitar e oferecer com APP-SP, APP-RJ e ACC-BS ao mesmo tempo, antes de cada limite.',
    observar: ['ofertas antes do limite', 'limite cruzado sem handoff', 'antecedência das ofertas', 'transferências de comunicação'],
    duracaoS: 1500,
    itens: [
      { k: 'partida', aero: 'SBSP', saida: 3, entraS: 0, tipo: 'A320' },
      { k: 'partida', aero: 'SBSP', saida: 4, entraS: 150, tipo: 'B738' },
      { k: 'partida', aero: 'SBRJ', saida: 2, entraS: 60, tipo: 'E195' },       // APP-RJ → ACC-CW (SRJ3)
      { k: 'chegada', aero: 'SBSP', portao: 1, entraS: 0, tipo: 'E195' },
      { k: 'chegada', aero: 'SBSP', portao: 0, entraS: 200, tipo: 'A321' },
      { k: 'reta', por: { x: 20, y: 38 }, rumoM: 20, emS: 400, nivelFt: 35000, tipo: 'B77W' },
      { k: 'reta', por: { x: -20, y: 38 }, rumoM: 200, emS: 500, nivelFt: 36000, tipo: 'A332' },
      { k: 'reta', por: { x: 160, y: 38 }, rumoM: 330, emS: 450, nivelFt: 38000, tipo: 'B763' },
    ],
  },
  {
    id: 'FO-06-3', fo: 'FO-06', nome: 'Coordenação: pedidos de nível fora do acordo', passo: 3, console: 'ACC-CW',
    objetivo: 'Como o passo 2, mais pedidos de nível dos pilotos que exigem coordenar com o setor seguinte.',
    observar: ['ofertas antes do limite', 'limite cruzado sem handoff', 'pedidos atendidos e tempo de resposta', 'coordenações (XFL)'],
    duracaoS: 1500,
    itens: [
      { k: 'partida', aero: 'SBSP', saida: 3, entraS: 0, tipo: 'A320', pedido: { aposS: 300, nivelFt: 39000, motivo: 'nível ótimo, acima do previsto na saída' } },
      { k: 'partida', aero: 'SBSP', saida: 4, entraS: 150, tipo: 'B738' },
      { k: 'partida', aero: 'SBRJ', saida: 2, entraS: 60, tipo: 'E195' },
      { k: 'chegada', aero: 'SBSP', portao: 1, entraS: 0, tipo: 'E195' },
      { k: 'chegada', aero: 'SBSP', portao: 0, entraS: 200, tipo: 'A321' },
      { k: 'reta', por: { x: 20, y: 38 }, rumoM: 20, emS: 400, nivelFt: 35000, tipo: 'B77W', pedido: { aposS: 300, nivelFt: 39000, motivo: 'turbulência; perto do limite com o ACC-BS' } },
      { k: 'reta', por: { x: -20, y: 38 }, rumoM: 200, emS: 500, nivelFt: 36000, tipo: 'A332', pedido: { aposS: 360, nivelFt: 32000, motivo: 'turbulência' } },
      { k: 'reta', por: { x: 160, y: 38 }, rumoM: 330, emS: 450, nivelFt: 38000, tipo: 'B763' },
    ],
  },
  {
    id: 'FO-06-4', fo: 'FO-06', nome: 'Coordenação: pedidos dos pilotos (nível, desvio, direto, descida)', passo: 4, console: 'ACC-CW',
    objetivo: 'Como o passo 3, com outros pedidos: desvio por tempo, direto a fixo e descida antecipada. Extensão do projeto além da progressão do catálogo.',
    observar: ['pedidos atendidos e tempo de resposta, por tipo', 'coordenação quando o pedido afeta o setor seguinte', 'limite cruzado sem handoff', 'separação durante o desvio'],
    duracaoS: 1500,
    itens: [
      { k: 'partida', aero: 'SBSP', saida: 3, entraS: 0, tipo: 'A320', pedido: { aposS: 300, nivelFt: 39000, motivo: 'nível ótimo, acima do previsto na saída' } },
      { k: 'partida', aero: 'SBSP', saida: 4, entraS: 150, tipo: 'B738' },
      { k: 'partida', aero: 'SBRJ', saida: 2, entraS: 60, tipo: 'E195' },
      { k: 'chegada', aero: 'SBSP', portao: 1, entraS: 0, tipo: 'E195' },
      { k: 'chegada', aero: 'SBSP', portao: 0, entraS: 200, tipo: 'A321', pedido: { aposS: 20, tipo: 'direto', motivo: 'para encurtar a aproximação' } },
      { k: 'reta', por: { x: 20, y: 38 }, rumoM: 20, emS: 400, nivelFt: 35000, tipo: 'B77W', pedido: { aposS: 300, tipo: 'desvio', lado: 'D', graus: 20, motivo: 'formação meteorológica à frente' } },
      { k: 'reta', por: { x: -20, y: 38 }, rumoM: 200, emS: 500, nivelFt: 36000, tipo: 'A332', pedido: { aposS: 360, nivelFt: 32000, motivo: 'turbulência' } },
      { k: 'reta', por: { x: 160, y: 38 }, rumoM: 330, emS: 450, nivelFt: 38000, tipo: 'B763', pedido: { aposS: 200, tipo: 'descida', motivo: 'início de descida antes do previsto' } },
    ],
  },
  // ---------------- FO-17: ocorrências ACAS (TA, RA), revisualização radar e comunicações ----------------
  {
    id: 'FO-17-1', fo: 'FO-17', nome: 'Ocorrência ACAS: TA num cruzamento a 3 NM', passo: 1, console: null, respostaRa: true,
    objetivo: 'Só monitorar. Prever o conflito (CF antes do STCA) e acompanhar a ocorrência: perda de separação com TA, sem RA (passagem a ~1 NM no mesmo nível). Depois, abrir a revisualização.',
    observar: ['antecedência da marcação CF em relação ao STCA', 'ocorrência registrada (TA, classificação preliminar)', 'leitura da revisualização: menor distância, instante e órgão'],
    duracaoS: 600, conflitos: [[0, 1]],
    itens: [
      { k: 'reta', por: P_ACC_BS, rumoM: 90, emS: 360, nivelFt: 35000, tipo: 'A320' },
      { k: 'reta', por: { x: 3, y: 120 }, rumoM: 0, emS: 360, nivelFt: 35000, tipo: 'B738' },
      { k: 'reta', por: { x: 0, y: 140 }, rumoM: 90, emS: 360, nivelFt: 37000, tipo: 'E195' },
      { k: 'reta', por: { x: 30, y: 100 }, rumoM: 270, emS: 300, nivelFt: 36000, tipo: 'B763' },
    ],
  },
  {
    id: 'FO-17-2', fo: 'FO-17', nome: 'Ocorrência ACAS: RA por desvio de nível (rota)', passo: 2, console: 'ACC-CW', respostaRa: true,
    objetivo: 'Controlar o setor. Uma aeronave deixa o FL340 sem autorização (só o modo C mostra) e entra no nível de um tráfego cruzando. Detectar e agir (informação de tráfego, instrução) antes do RA; se vier o RA: não tentar mudar a trajetória até "livre de conflito", acusar o relato ("ciente") e, com o retorno, reautorizar ou confirmar o nível (MCA 100-16 art. 69–72; Doc 4444 15.7.3.2–15.7.3.3 e 12.3.1.2 r–y).',
    observar: ['tempo entre o início do desvio (modo C) e a primeira ação do controlador', 'instruções dadas durante o RA (recusadas pelo piloto)', 'reautorização depois de "livre de conflito"', 'classificação preliminar da ocorrência'],
    duracaoS: 720, conflitos: [[0, 1]],
    itens: [
      { k: 'reta', por: P_ACC_CW1, rumoM: 90, emS: 360, nivelFt: 35000, tipo: 'A320' },
      { k: 'reta', por: P_ACC_CW1, rumoM: 180, emS: 360, nivelFt: 34000, tipo: 'B738', desvioNivel: { aposS: 250, nivelFt: 35000 } },
      { k: 'reta', por: P_ACC_CW2, rumoM: 180, emS: 420, nivelFt: 36000, tipo: 'E195' },
      { k: 'reta', por: { x: 20, y: -80 }, rumoM: 270, emS: 500, nivelFt: 38000, tipo: 'A332' },
    ],
  },
  {
    id: 'FO-17-3', fo: 'FO-17', nome: 'Ocorrência ACAS: RA frontal na TMA e fonia do piloto', passo: 3, console: 'APP-SP', respostaRa: true,
    objetivo: 'Controlar a TMA. Dois tráfegos vetorados em frontal na mesma altitude (7.000 ft) entram quase juntos: resolver antes do STCA; se o RA acontecer, cumprir a fraseologia do relato de RA e reautorizar. A fonia (instruções, relatos, "impossibilitado") fica transcrita na revisualização.',
    observar: ['resolução antes do STCA (instrução vertical ou lateral)', 'instruções durante o RA', 'acuse do relato e reautorização depois de "livre de conflito"', 'chegadas normais mantidas'],
    duracaoS: 720, conflitos: [[0, 1]],
    itens: [
      { k: 'reta', por: P_TSP3, rumoM: 90, emS: 300, nivelFt: 7000, tipo: 'A320' },
      { k: 'reta', por: P_TSP3, rumoM: 270, emS: 300, nivelFt: 7000, tipo: 'E195' },
      { k: 'chegada', aero: 'SBSP', portao: 1, entraS: 0, tipo: 'B738' },
      { k: 'chegada', aero: 'SBSP', portao: 3, entraS: 120, tipo: 'A321' },
    ],
  },
  {
    id: 'FO-17-4', fo: 'FO-17', nome: 'Revisualização radar e debriefing de duas ocorrências', passo: 4, console: null, respostaRa: true,
    objetivo: 'Só monitorar. Duas ocorrências em sequência (TA sem RA; RA por desvio de nível). Ao fim, abrir a revisualização de cada uma e preencher a apuração: classificação (ICA 81-4: risco crítico/potencial; OACI A–D), menor separação, sequência da fonia e o que o controle poderia ter feito.',
    observar: ['ocorrências registradas e classificação preliminar', 'apuração do aluno × classificação preliminar (o sistema não dá veredito)', 'reconstrução da linha do tempo da fonia'],
    duracaoS: 900, conflitos: [[0, 1], [2, 3]],
    itens: [
      { k: 'reta', por: P_ACC_BS, rumoM: 90, emS: 300, nivelFt: 35000, tipo: 'A320' },
      { k: 'reta', por: { x: 3, y: 120 }, rumoM: 0, emS: 300, nivelFt: 35000, tipo: 'B738' },
      { k: 'reta', por: P_ACC_CW1, rumoM: 90, emS: 360, entraS: 240, nivelFt: 37000, tipo: 'B77W' },
      { k: 'reta', por: P_ACC_CW1, rumoM: 180, emS: 360, entraS: 240, nivelFt: 36000, tipo: 'A321', desvioNivel: { aposS: 250, nivelFt: 37000 } },
      { k: 'reta', por: { x: 30, y: 100 }, rumoM: 270, emS: 300, nivelFt: 36000, tipo: 'B763' },
    ],
  },
);
ROTEIROS.sort((a, b) => a.fo.localeCompare(b.fo) || a.passo - b.passo);

export const roteiro = (id: string) => ROTEIROS.find(r => r.id === id) ?? null;
