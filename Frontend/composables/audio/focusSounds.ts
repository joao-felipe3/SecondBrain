// Sons do pomodoro: o sino de fim de foco, o toque suave de fim de pausa e o estalo curto do sprint. Sintetizados,
// como os das salas; respeitam o mudo da guilda (`withRunningContext`).
import { muralOutput, withRunningContext } from './audioEngine';

/** Uma nota de sino: a fundamental e dois harmônicos que apagam mais depressa, como bronze batido. */
function bell(
  ctx: AudioContext,
  out: AudioNode,
  start: number,
  frequency: number,
  volume: number,
  tail: number,
) {
  [
    { ratio: 1, gain: 1, decay: tail },
    { ratio: 2.76, gain: 0.35, decay: tail * 0.55 },
    { ratio: 5.4, gain: 0.15, decay: tail * 0.3 },
  ].forEach((partial) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency * partial.ratio;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume * partial.gain, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + partial.decay);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + partial.decay + 0.05);
  });
}

/** Fim de um foco: duas badaladas de sino. */
export function playFocusEndSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const out = muralOutput(ctx);
    bell(ctx, out, now, 523.25, 0.22, 1.8); // dó
    bell(ctx, out, now + 0.38, 659.25, 0.2, 2.2); // mi
  });
}

/** Fim de uma pausa: uma badalada mais suave e mais aguda, chamando de volta ao foco. */
export function playBreakEndSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    bell(ctx, muralOutput(ctx), now, 783.99, 0.15, 1.2); // sol
  });
}

/** Fim do sprint de 2 minutos: um sininho curto. */
export function playSprintEndSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    bell(ctx, muralOutput(ctx), now, 1046.5, 0.14, 0.7); // dó agudo
  });
}
