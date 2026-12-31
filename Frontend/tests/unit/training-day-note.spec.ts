import { describe, expect, it } from 'vitest';
import { trainingDayText } from '~/features/training/trainingDayText';

const training = {
  capacityFactor: 0.75,
  avoidDeepFocusWindow: { startMinute: 1140, endMinute: 1230, label: '' },
};

describe('treino do dia no Gabinete e no foco (Fase 19, item 29)', () => {
  it('no Gabinete, conta o que muda no dia', () => {
    expect(trainingDayText(training)).toBe(
      'Treino hoje: cabe 75%. Evite foco profundo das 19:00 às 20:30.',
    );
    expect(trainingDayText({ capacityFactor: 1, avoidDeepFocusWindow: null })).toBe('');
    expect(trainingDayText(null)).toBe('');
  });

  it('no foco, só fala dentro da janela', () => {
    expect(trainingDayText(training, 1139)).toBe('');
    expect(trainingDayText(training, 1140)).toContain('até 20:30');
    expect(trainingDayText(training, 1230)).toBe('');
  });
});
