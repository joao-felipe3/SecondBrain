// Sons da Taverna da Guilda, sintetizados (sem arquivos): o baú de loot tremendo, abrindo e fechando, a balança de
// latão e o alaúde. Os tempos do baú seguem `CHEST_OPEN` (a fechadura cede em ~0,42 s e a tampa abre logo depois).
import { CHEST_OPEN } from '~/features/shop/composables/useChest';
import { noiseBuffer, shopOutput, withRunningContext } from './audioEngine';

/** batida seca de madeira: ruído curto passado num filtro de banda, com um "corpo" grave */
function knock(ctx: AudioContext, out: AudioNode, at: number, pitch: number, level: number) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.08, 0.2);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = pitch * 6;
  band.Q.value = 3;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
  src.connect(band).connect(gain).connect(out);
  src.start(at);

  const body = ctx.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(pitch, at);
  body.frequency.exponentialRampToValueAtTime(pitch * 0.6, at + 0.1);
  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(level * 0.8, at);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
  body.connect(bodyGain).connect(out);
  body.start(at);
  body.stop(at + 0.14);
}

/** sino curto (parciais um pouco fora da harmonia, como metal) */
function bell(ctx: AudioContext, out: AudioNode, at: number, freq: number, level: number, length = 1.2) {
  for (const [ratio, part] of [
    [1, 1],
    [2.76, 0.35],
    [5.4, 0.12],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * ratio;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level * part, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length / ratio);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }
}

/** O baú treme: batidinhas da tampa, cada vez mais fortes. */
export function playChestRattleSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const out = shopOutput(ctx);
    [0.12, 0.2, 0.27, 0.33, 0.38].forEach((t, i) =>
      knock(ctx, out, now + t, 150 + (i % 2) * 30, 0.12 + i * 0.05),
    );
  });
}

/** A fechadura estala, a dobradiça range, e o tesouro "canta": arpejo de sinos e um sopro brilhante. */
export function playChestOpenSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const out = shopOutput(ctx);
    const latch = now + CHEST_OPEN.latch;

    // estalo da lingueta
    const click = ctx.createOscillator();
    click.type = 'square';
    click.frequency.setValueAtTime(2400, latch);
    click.frequency.exponentialRampToValueAtTime(900, latch + 0.03);
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.18, latch);
    clickGain.gain.exponentialRampToValueAtTime(0.001, latch + 0.05);
    click.connect(clickGain).connect(out);
    click.start(latch);
    click.stop(latch + 0.06);
    knock(ctx, out, latch + 0.02, 220, 0.25);

    // rangido da dobradiça: serra grave com vibrato, num filtro estreito que sobe
    const hingeAt = now + CHEST_OPEN.lidFrom;
    const creak = ctx.createOscillator();
    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(150, hingeAt);
    creak.frequency.linearRampToValueAtTime(260, hingeAt + 0.45);
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 34;
    const wobbleGain = ctx.createGain();
    wobbleGain.gain.value = 18;
    wobble.connect(wobbleGain).connect(creak.frequency);
    const creakBand = ctx.createBiquadFilter();
    creakBand.type = 'bandpass';
    creakBand.Q.value = 9;
    creakBand.frequency.setValueAtTime(700, hingeAt);
    creakBand.frequency.linearRampToValueAtTime(1300, hingeAt + 0.45);
    const creakGain = ctx.createGain();
    creakGain.gain.setValueAtTime(0.0001, hingeAt);
    creakGain.gain.exponentialRampToValueAtTime(0.16, hingeAt + 0.06);
    creakGain.gain.exponentialRampToValueAtTime(0.001, hingeAt + 0.5);
    creak.connect(creakBand).connect(creakGain).connect(out);
    creak.start(hingeAt);
    wobble.start(hingeAt);
    creak.stop(hingeAt + 0.55);
    wobble.stop(hingeAt + 0.55);

    // o tesouro: arpejo ascendente (dó maior com nona) e um brilho de ruído agudo que abre
    const shine = hingeAt + 0.18;
    [523.25, 659.25, 783.99, 1046.5, 1174.66].forEach((f, i) =>
      bell(ctx, out, shine + i * 0.075, f, 0.09, 1.6),
    );
    const air = ctx.createBufferSource();
    air.buffer = noiseBuffer(ctx, 1.4, 0.02);
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 5000;
    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0001, shine);
    airGain.gain.exponentialRampToValueAtTime(0.06, shine + 0.25);
    airGain.gain.exponentialRampToValueAtTime(0.0001, shine + 1.3);
    air.connect(high).connect(airGain).connect(out);
    air.start(shine);

    // moedas tilintando ao cair (sinos agudos espalhados)
    for (let i = 0; i < 9; i += 1) {
      const at = shine + 0.35 + i * 0.09 + (i % 3) * 0.02;
      bell(ctx, out, at, 2600 + ((i * 557) % 1400), 0.05, 0.25);
    }
  });
}

/** A tampa cai: batida surda de madeira e o ferro chacoalhando. */
export function playChestCloseSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const out = shopOutput(ctx);
    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(110, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    thud.connect(gain).connect(out);
    thud.start(now);
    thud.stop(now + 0.32);
    knock(ctx, out, now, 130, 0.35);
    knock(ctx, out, now + 0.09, 170, 0.1);
  });
}

/** A balança: os pratos de latão batendo de leve, duas vezes. */
export function playScaleSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const out = shopOutput(ctx);
    bell(ctx, out, now, 1180, 0.1, 0.9);
    bell(ctx, out, now + 0.42, 1320, 0.06, 0.7);
    bell(ctx, out, now + 0.95, 1180, 0.03, 0.5);
  });
}

/** Uma corda dedilhada (Karplus-Strong): ruído num laço curto que vai perdendo os agudos. */
function pluckBuffer(ctx: AudioContext, freq: number, seconds: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  const period = Math.max(2, Math.round(rate / freq));
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i += 1) ring[i] = Math.random() * 2 - 1;
  let index = 0;
  for (let i = 0; i < length; i += 1) {
    const next = (index + 1) % period;
    const value = ring[index]!;
    ring[index] = 0.5 * (value + ring[next]!) * 0.9965;
    data[i] = value;
    index = next;
  }
  return buffer;
}

/** O alaúde: um acorde de ré maior dedilhado de cima para baixo. */
export function playLuteSound() {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const out = shopOutput(ctx);
    const warm = ctx.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 3200;
    warm.connect(out);
    [146.83, 220, 293.66, 369.99].forEach((f, i) => {
      const src = ctx.createBufferSource();
      src.buffer = pluckBuffer(ctx, f, 2.2);
      const gain = ctx.createGain();
      gain.gain.value = 0.22;
      src.connect(gain).connect(warm);
      src.start(now + i * 0.045);
    });
  });
}

/**
 * Moedas jogadas do monte: um tilintar quando saem e, para cada uma, a batida na mesa no instante em que ela cai
 * (`landTimes`, em s desde agora) e o tinido curto do pulinho logo depois.
 */
export function playCoinTossSound(landTimes: number[]) {
  withRunningContext((ctx) => {
    const now = ctx.currentTime + 0.01;
    const out = shopOutput(ctx);
    bell(ctx, out, now, 2950, 0.05, 0.3);
    bell(ctx, out, now + 0.04, 3420, 0.035, 0.25);
    landTimes.forEach((t, i) => {
      const at = now + t;
      const pitch = 2300 + ((i * 613) % 1500);
      knock(ctx, out, at, 420 + (i % 3) * 60, 0.06);
      bell(ctx, out, at, pitch, 0.07, 0.4);
      bell(ctx, out, at + 0.11, pitch * 1.06, 0.03, 0.22);
    });
  });
}
