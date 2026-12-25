// Motor de áudio compartilhado: estado de mudo, contexto Web Audio, saídas por sala e ajudantes dos sons sintetizados.
// Os sons em si ficam em hallSounds, muralSounds, calendarSounds e shopSounds; `useGuildAudio` junta tudo na mesma API de sempre.
import { ref } from 'vue';
import { readDeviceFlag, saveDeviceFlag } from '~/composables/ui/deviceFlag';

const MUTED_KEY = 'guild-muted';
/** O 🔊 das salas: silencia todos os sons do app, inclusive os sinos do foco. */
export const isMuted = ref(false);

export function setMuted(value: boolean) {
  isMuted.value = value;
  saveDeviceFlag(MUTED_KEY, value);
}

/** Traz o que a pessoa escolheu da última vez neste aparelho. */
export function restoreMuted() {
  isMuted.value = readDeviceFlag(MUTED_KEY, false);
}

export const isAmbientPlaying = ref(false);

let audioCtx: AudioContext | null = null;

/** Volume dos sons do Mural de Contratos (folhas, espadas e tochas), em relação aos demais. */
export const MURAL_VOLUME = 0.55;
let muralBus: GainNode | null = null;

/** Volume dos sons dos objetos da Sala de Campanhas (ampulheta e esfera). */
export const CALENDAR_VOLUME = 0.45;
let calendarBus: GainNode | null = null;

export function calendarOutput(ctx: AudioContext): AudioNode {
  if (!calendarBus || calendarBus.context !== ctx) {
    calendarBus = ctx.createGain();
    calendarBus.gain.value = CALENDAR_VOLUME;
    calendarBus.connect(ctx.destination);
  }
  return calendarBus;
}

/** Volume dos sons dos objetos da Taverna (baús, balança, alaúde). */
export const SHOP_VOLUME = 0.5;
let shopBus: GainNode | null = null;

export function shopOutput(ctx: AudioContext): AudioNode {
  if (!shopBus || shopBus.context !== ctx) {
    shopBus = ctx.createGain();
    shopBus.gain.value = SHOP_VOLUME;
    shopBus.connect(ctx.destination);
  }
  return shopBus;
}

/** Saída comum dos sons do mural: um ganho antes do alto-falante. */
export function muralOutput(ctx: AudioContext): AudioNode {
  if (!muralBus || muralBus.context !== ctx) {
    muralBus = ctx.createGain();
    muralBus.gain.value = MURAL_VOLUME;
    muralBus.connect(ctx.destination);
  }
  return muralBus;
}

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext || (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

/** roda `render` com o contexto ativo; no primeiro gesto o contexto ainda pode estar suspenso */
export function withRunningContext(render: (ctx: AudioContext) => void) {
  if (isMuted.value) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state !== 'running') {
    ctx
      .resume()
      .then(() => render(ctx))
      .catch(() => {});
    return;
  }
  render(ctx);
}

/** buffer de ruído com envelope de "fibras" (estalos esparsos), base dos sons de papel e pena */
export function noiseBuffer(ctx: AudioContext, dur: number, grain: number) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let crackle = 0;
  for (let i = 0; i < len; i++) {
    if (Math.random() < grain) crackle = 1;
    crackle *= 0.993;
    data[i] = (Math.random() * 2 - 1) * (0.35 + 0.65 * crackle);
  }
  return buffer;
}
