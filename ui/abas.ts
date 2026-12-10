/**
 * Endereço de outra aba da mesma aplicação (estação do pseudopiloto e afins).
 *
 * Publicada como artefato do claude.ai, a página roda numa moldura (iframe) isolada: um link relativo
 * ("#pseudopiloto") aberto em outra aba carrega a moldura sozinha, fora do claude.ai, e o navegador a recusa
 * (ERR_BLOCKED_BY_RESPONSE) ou a abre noutra partição de armazenamento, onde o BroadcastChannel não encontra
 * a tela do controlador. Pela documentação do servidor de artefatos, só um "#nome" simples (letras, dígitos
 * e hífen) passa da URL do artefato ao location.hash. Por isso, na moldura, o link vai à URL pública do
 * artefato + "#nome": as duas abas ficam sob o claude.ai, na mesma partição, e o canal entre abas funciona.
 * Fora da moldura (servidor próprio, desenvolvimento), o link continua relativo.
 */
export const URL_ARTEFATO = 'https://claude.ai/artifact/BUZ2wQkY9eXkWhdHq2EsMY';

export function emMoldura(): boolean {
  try { return window.self !== window.top; } catch { return true; }
}

/** URL de outra aba: `nome` só com letras, dígitos e hífen. */
export function urlAba(nome: string, moldura = emMoldura()): string {
  if (!/^[a-z0-9-]+$/i.test(nome)) throw new Error(`nome de aba inválido: ${nome}`);
  return moldura ? `${URL_ARTEFATO}#${nome}` : `#${nome}`;
}

/** Posição do pseudopiloto na URL: "#pseudopiloto-p2" (forma que passa pelo artefato) ou "#pseudopiloto?pos=P2" (antiga). */
export function posicaoDaUrl(hash: string): string {
  const m = /^#pseudopiloto-p(\d+)$/i.exec(hash);
  if (m) return 'P' + m[1];
  return new URLSearchParams(hash.split('?')[1] ?? '').get('pos') ?? 'P1';
}
