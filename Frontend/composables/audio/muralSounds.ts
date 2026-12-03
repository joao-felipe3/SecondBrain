// Sons do Mural de Contratos: arrastar pergaminho, martelo de cera, pena, folha rasgando, espada e tochas.
import { isMuted, MURAL_VOLUME, muralOutput, noiseBuffer, withRunningContext } from './audioEngine';

/** pergaminho raspando na madeira ao ser arrancado do mural (início do arrasto) */
export function playParchmentDragSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const dur = 0.5;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, dur, 0.006);
    src.playbackRate.value = 0.85 + Math.random() * 0.2;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.7;
    band.frequency.setValueAtTime(1400, now);
    band.frequency.exponentialRampToValueAtTime(2600, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.05);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(band).connect(gain).connect(muralOutput(ctx));
    src.start(now);
    src.stop(now + dur + 0.05);
  });
}

/** martelo de cera: baque grave de madeira + "tch" da cera amassando (ao concluir) */
export function playWaxStampSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;

    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(150, now);
    thump.frequency.exponentialRampToValueAtTime(55, now + 0.18);
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.55, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    thump.connect(thumpGain).connect(muralOutput(ctx));
    thump.start(now);
    thump.stop(now + 0.3);

    const squish = ctx.createBufferSource();
    squish.buffer = noiseBuffer(ctx, 0.18, 0.02);
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(1800, now);
    low.frequency.exponentialRampToValueAtTime(400, now + 0.16);
    const squishGain = ctx.createGain();
    squishGain.gain.setValueAtTime(0.0001, now + 0.01);
    squishGain.gain.exponentialRampToValueAtTime(0.3, now + 0.03);
    squishGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    squish.connect(low).connect(squishGain).connect(muralOutput(ctx));
    squish.start(now + 0.01);
    squish.stop(now + 0.22);
  });
}

/** pena de ganso riscando o pergaminho: três traços rápidos (ao salvar a edição) */
export function playQuillScratchSound() {
  withRunningContext((ctx) => {
    const start = ctx.currentTime + 0.01;
    const strokes = [
      { at: 0, dur: 0.16 },
      { at: 0.2, dur: 0.12 },
      { at: 0.36, dur: 0.22 },
    ];
    for (const s of strokes) {
      const t = start + s.at;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx, s.dur, 0.03);
      src.playbackRate.value = 1.1 + Math.random() * 0.3;
      const high = ctx.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.value = 2500;
      const peak = ctx.createBiquadFilter();
      peak.type = 'peaking';
      peak.frequency.setValueAtTime(4200 + Math.random() * 800, t);
      peak.gain.value = 9;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + s.dur);
      src.connect(high).connect(peak).connect(gain).connect(muralOutput(ctx));
      src.start(t);
      src.stop(t + s.dur + 0.03);
    }
  });
}

/** folha rasgando: chiado crescente e áspero que termina num estalo seco (ao excluir) */
export function playPaperTearSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const dur = 0.55;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, dur, 0.05);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 1.4;
    band.frequency.setValueAtTime(700, now);
    band.frequency.exponentialRampToValueAtTime(3800, now + dur * 0.85);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.12);
    gain.gain.linearRampToValueAtTime(0.42, now + dur * 0.85);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(band).connect(gain).connect(muralOutput(ctx));
    src.start(now);
    src.stop(now + dur + 0.05);
  });
}

/** espada saindo do suporte e batendo de volta (`scripts/mural-props/make_sounds.py`) */
export function playSwordDrawSound() {
  if (isMuted.value || typeof window === 'undefined') return;
  const audio = new Audio('/vfx/sword-draw.wav');
  audio.volume = 0.25 * MURAL_VOLUME;
  audio.play()?.catch(() => {});
}

/** tocha apagando: sopro que abafa o fogo e um chiado curto que morre */
export function playTorchOutSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const dur = 0.7;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, dur, 0.012);
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(3200, now);
    low.frequency.exponentialRampToValueAtTime(240, now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.4, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(low).connect(gain).connect(muralOutput(ctx));
    src.start(now);
    src.stop(now + dur + 0.05);
  });
}

/** tocha acendendo: lufada que cresce, com estalos */
export function playTorchLightSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const dur = 0.75;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, dur, 0.02);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.6;
    band.frequency.setValueAtTime(260, now);
    band.frequency.exponentialRampToValueAtTime(1500, now + 0.3);
    band.frequency.exponentialRampToValueAtTime(700, now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.5, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(band).connect(gain).connect(muralOutput(ctx));
    src.start(now);
    src.stop(now + dur + 0.05);
  });
}
