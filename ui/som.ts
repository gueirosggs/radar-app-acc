/**
 * Sons do alarme (core/alarme_sonoro.ts), sintetizados com Web Audio (sem arquivo de áudio).
 * Amarelo: dois tons suaves ascendentes (660 → 880 Hz, senoide, 0,15 s cada, volume 0,15).
 * Vermelho: três pulsos alternados 1000/750 Hz (onda quadrada, 0,12 s, volume 0,3) — mais áspero e insistente.
 * Valores: escolha de projeto (AC 25.1322-1 pede som de warning distinto e mais urgente que o de caution).
 * O navegador só libera áudio depois de um clique na página (política de autoplay).
 */
import type { NivelSom } from '../core/alarme_sonoro';

let ctx: AudioContext | null = null;
export const SONS: Record<NivelSom, { freqs: number[]; dur: number; vol: number; onda: OscillatorType }> = {
  amarelo: { freqs: [660, 880], dur: 0.15, vol: 0.15, onda: 'sine' },
  vermelho: { freqs: [1000, 750, 1000, 750, 1000, 750], dur: 0.12, vol: 0.3, onda: 'square' },
};

export function tocar(n: NivelSom) {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const s = SONS[n]; let t = ctx.currentTime;
    for (const f of s.freqs) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = s.onda; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(s.vol, t + 0.01); g.gain.linearRampToValueAtTime(0, t + s.dur);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + s.dur + 0.02); t += s.dur + 0.03;
    }
  } catch { /* sem áudio no ambiente */ }
}
