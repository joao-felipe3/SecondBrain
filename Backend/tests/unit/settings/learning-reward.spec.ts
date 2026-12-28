import {
  DEFAULT_LEARNING_REWARD,
  activeRewardFlags,
  hasActiveRewardSignal,
  normalizeLearningReward,
  sanitizeLearningReward,
} from '@src/settings/learning-reward';

describe('learning-reward (Fase 16, item 16)', () => {
  it('começa conservador: só resposta explícita ligada, sinais comportamentais por feature flag', () => {
    expect(DEFAULT_LEARNING_REWARD).toEqual({
      explicitFeedback: { enabled: true, weight: 100 },
      completedSameDay: { enabled: false, weight: 80 },
      postponedAgain: { enabled: false, weight: 60 },
      ignoredSuggestion: { enabled: false, weight: 30 },
    });
    expect(activeRewardFlags(DEFAULT_LEARNING_REWARD)).toEqual(['explicitFeedback']);
    expect(hasActiveRewardSignal(DEFAULT_LEARNING_REWARD)).toBe(true);
  });

  it('normaliza configurações antigas ou parciais e limita pesos entre 0 e 200', () => {
    const normalized = normalizeLearningReward({
      completedSameDay: { enabled: true, weight: 500 },
      postponedAgain: { weight: -20 },
    });
    expect(normalized).toEqual({
      explicitFeedback: { enabled: true, weight: 100 },
      completedSameDay: { enabled: true, weight: 200 },
      postponedAgain: { enabled: false, weight: 0 },
      ignoredSuggestion: { enabled: false, weight: 30 },
    });
  });

  it('sanitiza patch parcial, descarta chaves desconhecidas e retorna undefined sem mudança válida', () => {
    expect(sanitizeLearningReward(null)).toBeUndefined();
    expect(sanitizeLearningReward([])).toBeUndefined();
    expect(sanitizeLearningReward({ unknown: { enabled: true } })).toBeUndefined();

    const updated = sanitizeLearningReward(
      {
        completedSameDay: { enabled: true, weight: 120.4 },
        ignoredSuggestion: { enabled: true },
        __proto__: { polluted: true },
      },
      DEFAULT_LEARNING_REWARD,
    );
    expect(updated).toEqual({
      explicitFeedback: { enabled: true, weight: 100 },
      completedSameDay: { enabled: true, weight: 120 },
      postponedAgain: { enabled: false, weight: 60 },
      ignoredSuggestion: { enabled: true, weight: 30 },
    });
    expect(activeRewardFlags(updated!)).toEqual([
      'explicitFeedback',
      'completedSameDay',
      'ignoredSuggestion',
    ]);
  });

  it('peso 0 ou todas as flags desligadas desativam o sinal com segurança', () => {
    const allOff = normalizeLearningReward({
      explicitFeedback: { enabled: false, weight: 100 },
      completedSameDay: { enabled: true, weight: 0 },
      postponedAgain: { enabled: false, weight: 60 },
      ignoredSuggestion: { enabled: false, weight: 30 },
    });
    expect(activeRewardFlags(allOff)).toEqual([]);
    expect(hasActiveRewardSignal(allOff)).toBe(false);
  });
});
