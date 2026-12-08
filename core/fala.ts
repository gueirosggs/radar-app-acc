/**
 * Fala do pseudopiloto: frase escrita (para ler) e forma falada (para síntese de voz).
 *
 * MODELO DE PROJETO, a conferir com o MCA 100-16 (Fraseologia de Tráfego Aéreo; conferir edição vigente) antes
 * de usar em avaliação: o estudo `docs/estudo_ihm_desempenho_pseudopiloto.md` §4.3 registra que nenhuma frase
 * foi tirada da norma sem lê-la. O que segue é a estrutura usual da chamada (órgão, indicativo, mensagem) e:
 *  - números ditos algarismo por algarismo, com "meia" para o 6 (uso corrente na fonia brasileira; conferir);
 *  - letras do indicativo pelo alfabeto fonético da OACI (Anexo 10, Vol. II); os indicativos do simulador são
 *    fictícios e não têm designador telefônico.
 *  - nome de chamada do órgão: `CHAMADA` (ilustrativo; conferir na AIP).
 */
export const CHAMADA: Record<string, string> = {
  'APP-SP': 'Controle São Paulo', 'APP-RJ': 'Controle Rio', 'ACC-CW': 'Centro Curitiba', 'ACC-BS': 'Centro Brasília',
};
const DIGITO = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'meia', 'sete', 'oito', 'nove'];
const FONETICO: Record<string, string> = {
  A: 'Alfa', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', H: 'Hotel', I: 'India', J: 'Juliett',
  K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November', O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango',
  U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu',
};

/** Algarismo por algarismo ("390" → "três nove zero"). */
export const digitos = (s: string) => [...s].map(c => DIGITO[Number(c)] ?? c).join(' ');
/** Indicativo falado ("SIM104" → "Sierra India Mike um zero quatro"). */
export const indicativoFalado = (id: string) => [...id].map(c => FONETICO[c] ?? DIGITO[Number(c)] ?? c).join(' ');

import type { ConteudoPedido } from './cenario';

export interface Fala { texto: string; falado: string }

/** Nome de fixo falado: com algarismo, letra a letra pelo alfabeto fonético ("GSP3"); sem, como palavra. */
export const fixoFalado = (nome: string) => /\d/.test(nome) ? indicativoFalado(nome) : nome;

/**
 * Pedido do piloto (modelo de projeto; conferir MCA 100-16):
 *  - nível:   "Centro Curitiba, SIM104, solicita nível 390, turbulência"
 *  - desvio:  "Centro Curitiba, SIM104, solicita desvio 20 graus à direita, formação meteorológica"
 *  - direto:  "Centro Curitiba, SIM104, solicita direto GSP3, economia de combustível"
 *  - descida: "Centro Curitiba, SIM104, solicita descida, descida antecipada"
 * Graus ditos algarismo por algarismo ("dois zero graus"), como os demais números.
 */
export function pedidoFala(orgao: string | null, id: string, p: ConteudoPedido, motivo: string): Fala {
  // setor de um órgão ("APP-SP S1", variante TMA-SP 2000) usa a chamada do órgão
  const chamada = (orgao && (CHAMADA[orgao] ?? CHAMADA[orgao.split(' ')[0]])) || orgao || 'Controle';
  let msg: string, dito: string;
  switch (p.tipo) {
    case 'nivel': { const fl = String(Math.round(p.nivelFt / 100)).padStart(3, '0'); msg = `nível ${fl}`; dito = `nível ${digitos(fl)}`; break; }
    case 'desvio': { const lado = p.lado === 'D' ? 'à direita' : 'à esquerda'; msg = `desvio ${p.graus} graus ${lado}`; dito = `desvio ${digitos(String(p.graus))} graus ${lado}`; break; }
    case 'direto': msg = `direto ${p.fixo}`; dito = `direto ${fixoFalado(p.fixo)}`; break;
    case 'descida': msg = dito = 'descida'; break;
  }
  return { texto: `${chamada}, ${id}, solicita ${msg}, ${motivo}`, falado: `${chamada}, ${indicativoFalado(id)}, solicita ${dito}, ${motivo}` };
}

/** Pedido de nível (atalho). */
export const pedidoNivel = (orgao: string | null, id: string, nivelFt: number, motivo: string): Fala =>
  pedidoFala(orgao, id, { tipo: 'nivel', nivelFt }, motivo);
