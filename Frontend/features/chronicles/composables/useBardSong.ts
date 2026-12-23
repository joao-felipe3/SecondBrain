/**
 * O canto do Bardo: toca o trecho (Lyria, 30 s com voz) e transforma a voz em abertura da boca da marionete.
 *
 * O Lyria devolve a letra com o tempo de cada verso (`[2.4:7.2] Na guilda acesa…`), mas não a trilha da voz
 * separada. A boca só mexe dentro dos versos (nos intervalos o alaúde não a abre) e acompanha a energia na
 * faixa da voz (300 a 3400 Hz), comparada ao pico recente: sílaba forte abre, pausa fecha.
 * Respeita o mudo da guilda: mudo, o Bardo canta sem som (a boca continua).
 */
import { onBeforeUnmount, ref, watch } from 'vue';
import { apiRequest } from '~/composables/api/http';
import { getAudioContext, isMuted } from '~/composables/audio/audioEngine';

export interface BardSongLine {
  start: number;
  end: number;
  text: string;
}

export interface BardSong {
  /** caminho na API (o pedido leva a sessão) ou endereço completo, na prova em desenvolvimento */
  src: string;
  lines: BardSongLine[];
}

/** volume do canto em relação aos outros sons da guilda */
export const SONG_VOLUME = 0.8;
/** a boca abre e fecha em rampa nas pontas de cada verso (s) */
const LINE_FADE_S = 0.12;
/** o trecho do Lyria corta seco nos 30 s: o canto some nos últimos segundos (s) */
export const SONG_FADE_S = 3.5;

/** Agenda o fim suave: volume cheio até `duration - fade`, depois desce até zero no fim do trecho. */
export function scheduleFadeOut(
  gain: Pick<AudioParam, 'setValueAtTime' | 'linearRampToValueAtTime'>,
  startedAt: number,
  duration: number,
  fade = SONG_FADE_S,
): void {
  const f = Math.min(fade, duration / 2);
  gain.setValueAtTime(1, startedAt + duration - f);
  gain.linearRampToValueAtTime(0, startedAt + duration);
}

/** Letra do Lyria: uma linha por verso, `[início:fim] texto` (segundos). Linhas sem tempo ficam de fora. */
export function parseTimedLyrics(text: string): BardSongLine[] {
  const lines: BardSongLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*\[(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)\]\s*(.*)$/.exec(raw);
    if (!m) continue;
    const start = Number(m[1]);
    const end = Number(m[2]);
    if (end > start) lines.push({ start, end, text: m[3]!.trim() });
  }
  return lines;
}

/** O verso que está sendo cantado no instante `t` (s), ou nenhum. */
export function lineAt(lines: BardSongLine[], t: number): BardSongLine | null {
  return lines.find((l) => t >= l.start && t < l.end) ?? null;
}

/** 0 fora dos versos, 1 dentro, com rampa curta nas pontas. */
export function lineGate(lines: BardSongLine[], t: number, fade = LINE_FADE_S): number {
  let g = 0;
  for (const l of lines) {
    if (t < l.start || t > l.end) continue;
    g = Math.max(g, Math.min(1, (t - l.start) / fade, (l.end - t) / fade));
  }
  return g;
}

/** Abertura (0..1) pela energia da voz em relação ao pico recente: abaixo de 30% do pico, fechada. */
export function mouthOpening(level: number, peak: number, gate: number): number {
  if (gate <= 0 || peak <= 1e-5) return 0;
  const x = (level / peak - 0.3) / 0.55;
  return Math.min(1, Math.max(0, x)) * gate;
}

export function useBardSong() {
  /** abertura da boca, 0..1 (vai para o parâmetro `boca` da marionete) */
  const mouth = ref(0);
  const playing = ref(false);
  /** o verso de agora, ou o último cantado (a folha mostra enquanto o Bardo canta) */
  const line = ref<BardSongLine | null>(null);

  let ctx: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  let out: GainNode | null = null;
  let analyser: AnalyserNode | null = null;
  let raf = 0;
  let startedAt = 0;
  let peak = 0;
  const buffers = new Map<string, Promise<AudioBuffer>>();

  const load = (c: AudioContext, src: string) => {
    let p = buffers.get(src);
    if (!p) {
      const bytes = /^https?:/.test(src)
        ? fetch(src).then((r) => r.arrayBuffer())
        : apiRequest<ArrayBuffer>(src, { responseType: 'arrayBuffer' });
      p = bytes.then((b) => c.decodeAudioData(b));
      p.catch(() => buffers.delete(src));
      buffers.set(src, p);
    }
    return p;
  };

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (source) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // já tinha parado
      }
      source.disconnect();
      source = null;
    }
    out?.disconnect();
    analyser?.disconnect();
    out = analyser = null;
    playing.value = false;
    mouth.value = 0;
    line.value = null;
  }

  /** Toca o canto (precisa vir de um clique: o navegador só libera som depois de um gesto). */
  async function play(song: BardSong) {
    stop();
    ctx = getAudioContext();
    if (!ctx) return;
    const buffer = await load(ctx, song.src);
    source = ctx.createBufferSource();
    source.buffer = buffer;
    out = ctx.createGain();
    out.gain.value = isMuted.value ? 0 : SONG_VOLUME;
    out.connect(ctx.destination);
    // o fim suave fica num ganho à parte: o mudo mexe em `out` sem desfazer a rampa
    const fade = ctx.createGain();
    source.connect(fade);
    fade.connect(out);
    // a análise vem antes do volume (mudo, a boca continua cantando) e depois do fim suave (a boca fecha junto)
    const voice = ctx.createBiquadFilter();
    voice.type = 'bandpass';
    voice.frequency.value = 1000;
    voice.Q.value = 0.6;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    fade.connect(voice);
    voice.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    peak = 0;
    source.onended = () => stop();
    startedAt = ctx.currentTime;
    scheduleFadeOut(fade.gain, startedAt, buffer.duration);
    source.start();
    playing.value = true;

    const frame = () => {
      if (!ctx || !analyser) return;
      const t = ctx.currentTime - startedAt;
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const s of samples) sum += s * s;
      const level = Math.sqrt(sum / samples.length);
      peak = Math.max(level, peak * 0.995); // o pico recente esquece devagar (~3 s)
      mouth.value = mouthOpening(level, peak, lineGate(song.lines, t));
      line.value = lineAt(song.lines, t) ?? line.value; // entre os versos a folha guarda o último
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  watch(isMuted, (m) => {
    if (out) out.gain.value = m ? 0 : SONG_VOLUME;
  });
  onBeforeUnmount(stop);

  return { mouth, playing, line, play, stop };
}
