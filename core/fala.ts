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

export interface Fala { texto: string; falado: string }

/** Pedido de nível do piloto: "Centro Curitiba, SIM104, solicita nível 390, turbulência". */
export function pedidoNivel(orgao: string | null, id: string, nivelFt: number, motivo: string): Fala {
  const chamada = (orgao && CHAMADA[orgao]) || orgao || 'Controle';
  const fl = String(Math.round(nivelFt / 100)).padStart(3, '0');
  return {
    texto: `${chamada}, ${id}, solicita nível ${fl}, ${motivo}`,
    falado: `${chamada}, ${indicativoFalado(id)}, solicita nível ${digitos(fl)}, ${motivo}`,
  };
}
