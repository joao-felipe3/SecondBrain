import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isAmbientPlaying,
  isMuted,
  noiseBuffer,
  restoreMuted,
  withRunningContext,
} from '~/composables/audio/audioEngine';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';

/** nó de áudio de mentira: qualquer propriedade vira uma função que devolve outro nó, e escritas são aceitas */
function fakeNode(): any {
  const target = function () {};
  return new Proxy(target, {
    get: (_t, prop) => (prop === 'then' || typeof prop === 'symbol' ? undefined : fakeNode()),
    set: () => true,
    apply: () => fakeNode(),
    construct: () => fakeNode(),
  });
}

let created = 0;
class FakeAudioContext {
  state = 'running';
  sampleRate = 44100;
  currentTime = 0;
  destination = fakeNode();
  constructor() {
    created += 1;
    return new Proxy(this, {
      get: (target: any, prop) => {
        if (prop in target) return target[prop];
        if (prop === 'createBuffer') {
          return (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) });
        }
        if (prop === 'resume') return () => Promise.resolve();
        return typeof prop === 'symbol' ? undefined : fakeNode();
      },
    });
  }
}

const SOUNDS = [
  'playCoinsSound',
  'playDaggerSound',
  'playPaperFlipSound',
  'playDoorOpenSound',
  'playDoorCloseSound',
  'playPortalHumSound',
  'playPennantFlutterSound',
  'playFootstepsStoneSound',
  'playParchmentDragSound',
  'playWaxStampSound',
  'playQuillScratchSound',
  'playPaperTearSound',
  'playTorchOutSound',
  'playTorchLightSound',
  'playHourglassFlipSound',
  'playSphereSpinSound',
  'playSwordDrawSound',
] as const;

beforeEach(() => {
  vi.useFakeTimers();
  created = 0;
  vi.stubGlobal('AudioContext', FakeAudioContext);
  (window as any).AudioContext = FakeAudioContext;
  // elemento de áudio de mentira, com os campos numéricos que o som da porta lê
  vi.stubGlobal(
    'Audio',
    class {
      volume = 1;
      duration = 1.2;
      readyState = 4;
      playbackRate = 1;
      currentTime = 0;
      addEventListener() {}
      pause() {}
      play() {
        return Promise.resolve();
      }
    },
  );
  isMuted.value = false;
  isAmbientPlaying.value = false;
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useGuildAudio (API única sobre o motor e os sons de cada sala)', () => {
  it('expõe o estado de mudo, o ambiente, o dispatcher e os 17 sons de sempre', () => {
    const audio = useGuildAudio() as Record<string, unknown>;
    for (const name of ['isMuted', 'isAmbientPlaying', 'toggleMute', 'playSFX', 'toggleAmbientSound']) {
      expect(audio[name], name).toBeDefined();
    }
    expect(audio.startAmbientSound).toBeTypeOf('function');
    expect(audio.stopAmbientSound).toBeTypeOf('function');
    for (const name of SOUNDS) expect(audio[name], name).toBeTypeOf('function');
  });

  it('cada som toca sem erro (nenhum identificador ficou para trás ao separar os módulos)', () => {
    const audio = useGuildAudio() as unknown as Record<string, () => void>;
    for (const name of SOUNDS) expect(() => audio[name]!(), name).not.toThrow();
    expect(created).toBe(1);
  });

  it('o dispatcher playSFX aceita todos os nomes e cai nos passos para um nome desconhecido', () => {
    const { playSFX } = useGuildAudio();
    const names = [
      'footsteps-stone',
      'coins',
      'dagger',
      'paper',
      'door',
      'portal-hum',
      'pennant',
      'flutter',
      'parchment-drag',
      'wax-stamp',
      'quill',
      'paper-tear',
      'nao-existe',
    ];
    for (const name of names) expect(() => playSFX(name), name).not.toThrow();
  });

  it('mudo não toca nada nem cria o contexto de áudio', () => {
    const audio = useGuildAudio() as unknown as Record<string, () => void>;
    isMuted.value = true;
    for (const name of SOUNDS) audio[name]!();
    expect(created).toBe(0);
  });

  it('o ambiente liga e desliga, e silenciar desliga o ambiente', () => {
    const audio = useGuildAudio();
    audio.startAmbientSound();
    expect(isAmbientPlaying.value).toBe(true);
    audio.toggleAmbientSound();
    expect(isAmbientPlaying.value).toBe(false);

    audio.startAmbientSound();
    audio.toggleMute();
    expect(isMuted.value).toBe(true);
    expect(isAmbientPlaying.value).toBe(false);
    audio.toggleMute();
    expect(isMuted.value).toBe(false);
  });
});

describe('audioEngine', () => {
  it('o mudo é lembrado neste aparelho depois de recarregar', () => {
    window.localStorage.removeItem('guild-muted');
    restoreMuted();
    expect(isMuted.value).toBe(false); // quem nunca mexeu ouve os sons

    const { toggleMute } = useGuildAudio();
    toggleMute();
    isMuted.value = false; // a página recarregou
    restoreMuted();
    expect(isMuted.value).toBe(true);

    toggleMute();
    restoreMuted();
    expect(isMuted.value).toBe(false);
  });

  it('withRunningContext só renderiza com som ligado', () => {
    const render = vi.fn();
    withRunningContext(render);
    expect(render).toHaveBeenCalledTimes(1);

    isMuted.value = true;
    withRunningContext(render);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('noiseBuffer tem a duração pedida', () => {
    const ctx = new FakeAudioContext() as unknown as AudioContext;
    const buffer = noiseBuffer(ctx, 0.5, 0.01) as unknown as { getChannelData: () => Float32Array };
    expect(buffer.getChannelData().length).toBe(Math.floor(44100 * 0.5));
  });
});
