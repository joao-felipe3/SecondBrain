// Sons da Sala de Campanhas: a ampulheta virando e a esfera girando (os estalos seguem a rotação real).
import { SPIN, spinTickTimes } from '~/features/calendar/composables/useArmillary';
import { calendarOutput, noiseBuffer, withRunningContext } from './audioEngine';

/** ampulheta virando: batida de vidro na madeira e a areia escorrendo logo depois */
export function playHourglassFlipSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const out = calendarOutput(ctx);

    const knock = ctx.createOscillator();
    const knockGain = ctx.createGain();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(900, now + 0.05);
    knock.frequency.exponentialRampToValueAtTime(380, now + 0.22);
    knockGain.gain.setValueAtTime(0.0001, now + 0.05);
    knockGain.gain.exponentialRampToValueAtTime(0.25, now + 0.06);
    knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    knock.connect(knockGain).connect(out);
    knock.start(now + 0.05);
    knock.stop(now + 0.35);

    const dur = 0.9;
    const sand = ctx.createBufferSource();
    sand.buffer = noiseBuffer(ctx, dur, 0.04);
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 3000;
    const sandGain = ctx.createGain();
    sandGain.gain.setValueAtTime(0.0001, now + 0.45);
    sandGain.gain.exponentialRampToValueAtTime(0.12, now + 0.6);
    sandGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45 + dur);
    sand.connect(high).connect(sandGain).connect(out);
    sand.start(now + 0.45);
    sand.stop(now + 0.5 + dur);
  });
}

/** esfera girando: engrenagem em estalos que desacelera e um sopro de vento */
export function playSphereSpinSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const out = calendarOutput(ctx);
    const length = SPIN.seconds;
    // um estalo a cada passo de rotação: rápido no começo, espaçado no fim, como a esfera de verdade
    spinTickTimes().forEach((t, i) => {
      const tick = ctx.createOscillator();
      const gain = ctx.createGain();
      tick.type = 'square';
      tick.frequency.value = 1500 + (t < 1 ? 200 : 0);
      gain.gain.setValueAtTime(0.0001, now + t);
      gain.gain.exponentialRampToValueAtTime(i % 2 ? 0.035 : 0.05, now + t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.025);
      tick.connect(gain).connect(out);
      tick.start(now + t);
      tick.stop(now + t + 0.03);
    });
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer(ctx, length, 0.004);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.7;
    band.frequency.setValueAtTime(900, now);
    band.frequency.exponentialRampToValueAtTime(260, now + length);
    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.0001, now);
    windGain.gain.exponentialRampToValueAtTime(0.14, now + 0.2);
    windGain.gain.exponentialRampToValueAtTime(0.001, now + length);
    wind.connect(band).connect(windGain).connect(out);
    wind.start(now);
    wind.stop(now + length + 0.1);
  });
}
