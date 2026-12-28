import {
  FLOW_LEVELING_TUNING,
  evaluateFlowLeveling,
  feedbackScore,
  matchesFlowTarget,
  rpeFlowScore,
  type FlowSignalInput,
} from '@src/mirror/rules/flow-leveling.util';

const NOW = new Date('2026-12-28T15:00:00.000Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

const fb = (verdict: 'easy' | 'right' | 'hard', days = 0, difficulty = 2): FlowSignalInput => ({
  source: 'feedback',
  value: feedbackScore(verdict),
  verdict,
  difficulty,
  at: daysAgo(days),
});

describe('nivelamento dinâmico de Flow (Fase 16, itens 18 e 21)', () => {
  it('fica em learning enquanto há menos sinais que o mínimo e ignora sinais fora da janela', () => {
    const view = evaluateFlowLeveling([fb('hard', 1), fb('hard', 2), fb('hard', 40)], NOW);
    expect(view.zone).toBe('learning');
    expect(view.signalCount).toBe(2);
    expect(view.dailyGoalFactor).toBe(1);
    expect(view.summary).toContain('faltam 3 sinais');
  });

  it('detecta ritmo fácil demais (tédio), sugere +10% e degrau acima, e aponta dificuldade calibrável', () => {
    const signals = [
      fb('easy', 1, 2),
      fb('easy', 2, 2),
      fb('easy', 3, 2),
      fb('easy', 4, 2),
      { source: 'rpe' as const, value: rpeFlowScore(2), difficulty: 2, at: daysAgo(2) },
    ];
    const view = evaluateFlowLeveling(signals, NOW);
    expect(view.zone).toBe('bored');
    expect(view.score).toBeLessThanOrEqual(FLOW_LEVELING_TUNING.boredThreshold);
    expect(view.dailyGoalFactor).toBe(1.1);
    expect(view.recommendedDifficulty).toEqual({ min: 2, max: 3 });
    expect(view.difficultyNote).toContain('Nv. 2 pareceram fáceis');
    expect(view.whyDetail).toContain('4 tarefas marcadas como “foi fácil”');
    expect(matchesFlowTarget(3, view)).toBe('stretch');
    expect(matchesFlowTarget(1, view)).toBeNull();
  });

  it('detecta ritmo puxado demais (sobrecarga), sugere -15% e tarefas mais acessíveis', () => {
    const signals = [
      fb('hard', 0, 3),
      fb('hard', 1, 3),
      fb('hard', 2, 3),
      { source: 'rpe' as const, value: rpeFlowScore(9), difficulty: 3, at: daysAgo(1) },
      { source: 'friction' as const, value: 0.7, difficulty: 3, at: daysAgo(2) },
    ];
    const view = evaluateFlowLeveling(signals, NOW);
    expect(view.zone).toBe('anxious');
    expect(view.dailyGoalFactor).toBe(0.85);
    expect(view.recommendedDifficulty).toEqual({ min: 2, max: 3 });
    expect(view.difficultyNote).toContain('Nv. 3 pesaram bastante');
    expect(view.signals.map((s) => s.source)).toEqual(['feedback', 'rpe', 'friction']);
    expect(matchesFlowTarget(2, view)).toBe('ease');
    expect(matchesFlowTarget(4, view)).toBeNull();
  });

  it('sinais recentes pesam mais que antigos e equilíbrio resulta na zona de Flow', () => {
    const signals = [
      fb('easy', 25, 2),
      fb('easy', 24, 2),
      fb('right', 1, 2),
      fb('right', 1, 2),
      fb('right', 0, 2),
      fb('hard', 0, 2),
    ];
    const view = evaluateFlowLeveling(signals, NOW);
    expect(view.zone).toBe('flow');
    expect(view.dailyGoalFactor).toBe(1);
    expect(matchesFlowTarget(2, view)).toBeNull();
  });
});
