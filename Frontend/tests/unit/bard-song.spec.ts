import { describe, expect, it } from 'vitest';
import {
  lineAt,
  lineGate,
  mouthOpening,
  parseTimedLyrics,
  scheduleFadeOut,
  SONG_FADE_S,
} from '~/features/chronicles/composables/useBardSong';

const LYRIA = `[2.4:7.2] Na guilda acesa a chama não se apagou,
[7.2:12.0] sete dias de estrada e o herói não parou.

[Chorus]
[14.4:19.2] Canta, alaúde, a semana que venceu:`;

describe('canto do Bardo', () => {
  it('lê a letra do Lyria com o tempo de cada verso e ignora o resto', () => {
    expect(parseTimedLyrics(LYRIA)).toEqual([
      { start: 2.4, end: 7.2, text: 'Na guilda acesa a chama não se apagou,' },
      { start: 7.2, end: 12, text: 'sete dias de estrada e o herói não parou.' },
      { start: 14.4, end: 19.2, text: 'Canta, alaúde, a semana que venceu:' },
    ]);
  });

  it('acha o verso do instante e nada no intervalo', () => {
    const lines = parseTimedLyrics(LYRIA);
    expect(lineAt(lines, 3)?.text).toMatch(/^Na guilda/);
    expect(lineAt(lines, 7.2)?.text).toMatch(/^sete dias/);
    expect(lineAt(lines, 13)).toBeNull();
  });

  it('a boca só mexe dentro dos versos, com rampa nas pontas', () => {
    const lines = parseTimedLyrics(LYRIA);
    expect(lineGate(lines, 1)).toBe(0);
    expect(lineGate(lines, 13)).toBe(0);
    expect(lineGate(lines, 2.46)).toBeCloseTo(0.5, 5);
    expect(lineGate(lines, 4)).toBe(1);
    expect(lineGate(lines, 7.2)).toBe(0); // entre um verso e o seguinte: respira (fecha um instante)
    expect(lineGate(lines, 7.4)).toBe(1);
  });

  it('abre pela voz em relação ao pico recente', () => {
    expect(mouthOpening(0.2, 1, 1)).toBe(0); // abaixo de 30% do pico: fechada
    expect(mouthOpening(0.85, 1, 1)).toBeCloseTo(1, 5);
    expect(mouthOpening(0.575, 1, 1)).toBeCloseTo(0.5, 5);
    expect(mouthOpening(0.85, 1, 0.5)).toBeCloseTo(0.5, 5);
    expect(mouthOpening(1, 1, 0)).toBe(0); // fora dos versos
    expect(mouthOpening(0.5, 0, 1)).toBe(0); // silêncio desde o começo
  });

  it('termina sumindo nos últimos segundos, sem corte seco', () => {
    const calls: string[] = [];
    const gain = {
      setValueAtTime: (v: number, t: number) => calls.push(`set ${v} @${t}`),
      linearRampToValueAtTime: (v: number, t: number) => calls.push(`ramp ${v} @${t}`),
    } as unknown as AudioParam;
    scheduleFadeOut(gain, 10, 30);
    expect(calls).toEqual([`set 1 @${10 + 30 - SONG_FADE_S}`, 'ramp 0 @40']);
    calls.length = 0;
    scheduleFadeOut(gain, 0, 4); // trecho curto: a rampa ocupa no máximo a metade
    expect(calls).toEqual(['set 1 @2', 'ramp 0 @4']);
  });
});
