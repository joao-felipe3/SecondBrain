import { averageRpe, buildFallbackCoping, detectStudyBlock } from '@src/academy/academy-focus.rules';

describe('academy-focus.rules (Fase 18, Fatia 4)', () => {
  it('reporta ritmo saudável quando não há desvios nem fadiga', () => {
    const diag = detectStudyBlock({
      estimatedMinutes: 60,
      totalLoggedMinutes: 40,
      moduleCompleted: false,
      sessionCount: 2,
      latestDurationMinutes: 25,
      recentRpes: [5, 6],
      recentStuckCount: 0,
    });

    expect(diag.blocked).toBe(false);
    expect(diag.severity).toBe('none');
    expect(diag.signals).toEqual([]);
  });

  it('detecta desvio ≥ 25% da estimativa e várias sessões sem concluir sugerindo exemplo pronto', () => {
    const diag = detectStudyBlock({
      estimatedMinutes: 40,
      totalLoggedMinutes: 55,
      moduleCompleted: false,
      sessionCount: 3,
      latestDurationMinutes: 20,
      recentRpes: [6, 6, 6],
      recentStuckCount: 0,
    });

    expect(diag.blocked).toBe(true);
    expect(diag.severity).toBe('high');
    expect(diag.signals.map((s) => s.code)).toEqual(['excessive-time', 'repeated-sessions']);
    expect(diag.recommendedKind).toBe('worked-example');
  });

  it('detecta fadiga (RPE alto ou sessão longa) recomendando pausa ativa', () => {
    expect(averageRpe([8, 7, 9])).toBe(8);
    const diag = detectStudyBlock({
      estimatedMinutes: 90,
      totalLoggedMinutes: 65,
      moduleCompleted: false,
      sessionCount: 1,
      latestDurationMinutes: 65,
      recentRpes: [8],
      recentStuckCount: 0,
    });

    expect(diag.blocked).toBe(true);
    expect(diag.severity).toBe('high');
    expect(diag.signals.map((s) => s.code)).toEqual(['long-session', 'high-rpe']);
    expect(diag.recommendedKind).toBe('active-break');
  });

  it('detecta travamento explícito recomendando micro-exercício de 2 min', () => {
    const diag = detectStudyBlock({
      estimatedMinutes: 60,
      totalLoggedMinutes: 15,
      moduleCompleted: false,
      sessionCount: 1,
      latestDurationMinutes: 15,
      recentRpes: [5],
      recentStuckCount: 1,
    });

    expect(diag.blocked).toBe(true);
    expect(diag.severity).toBe('high');
    expect(diag.recommendedKind).toBe('micro-exercise');
  });

  it('gera intervenções locais de fallback para os 3 tipos de coping', () => {
    const base = {
      topic: 'Rust',
      moduleTitle: 'Borrow Checker',
      moduleSummary: 'Referências mutáveis e imutáveis.',
      objectives: ['Corrigir conflito de borrow'],
    };

    const micro = buildFallbackCoping({ ...base, kind: 'micro-exercise' });
    const worked = buildFallbackCoping({ ...base, kind: 'worked-example' });
    const activeBreak = buildFallbackCoping({ ...base, kind: 'active-break' });

    expect(micro.durationMinutes).toBe(2);
    expect(micro.source).toBe('rule');
    expect(worked.workedExample).toContain('Borrow Checker');
    expect(activeBreak.durationMinutes).toBe(5);
    expect(activeBreak.steps.length).toBeGreaterThanOrEqual(3);
  });
});
