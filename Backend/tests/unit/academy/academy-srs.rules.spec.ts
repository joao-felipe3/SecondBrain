import {
  DEFAULT_EASE,
  MAX_EASE,
  MAX_INTERVAL_DAYS,
  MIN_EASE,
  RELEARN_MINUTES,
  applyReview,
  initialSrsState,
  isMature,
  previewIntervals,
} from '@src/academy/academy-srs.rules';

describe('academy-srs.rules (Fase 18, Fatia 3)', () => {
  const now = new Date('2026-12-29T12:00:00Z');

  it('inicializa cartão novo pronto para revisão imediata com facilidade padrão 2.5', () => {
    const state = initialSrsState(now);
    expect(state.easeFactor).toBe(DEFAULT_EASE);
    expect(state.intervalDays).toBe(0);
    expect(state.repetitions).toBe(0);
    expect(state.lapses).toBe(0);
    expect(state.dueAt.getTime()).toBe(now.getTime());
    expect(state.lastReviewedAt).toBeNull();
    expect(state.lastGrade).toBeNull();
  });

  it('agenda intervalos de referência 1, 6, 15 ao avaliar Bom três vezes seguidas', () => {
    const s1 = applyReview(initialSrsState(now), 'good', now);
    expect(s1.intervalDays).toBe(1);
    expect(s1.easeFactor).toBe(2.5);
    expect(s1.repetitions).toBe(1);

    const s2 = applyReview(s1, 'good', s1.dueAt);
    expect(s2.intervalDays).toBe(6);
    expect(s2.easeFactor).toBe(2.5);

    const s3 = applyReview(s2, 'good', s2.dueAt);
    expect(s3.intervalDays).toBe(15);
    expect(s3.easeFactor).toBe(2.5);
    expect(isMature(s3)).toBe(false);

    const s4 = applyReview(s3, 'good', s3.dueAt);
    expect(isMature(s4)).toBe(true);
  });

  it('aplica Errei (again) com queda de facilidade, lapso e reaprendizado em 10 min', () => {
    const s1 = applyReview(initialSrsState(now), 'again', now);
    expect(s1.easeFactor).toBe(1.96);
    expect(s1.repetitions).toBe(0);
    expect(s1.lapses).toBe(1);
    expect(s1.intervalDays).toBe(0);
    expect(s1.dueAt.getTime()).toBe(now.getTime() + RELEARN_MINUTES * 60 * 1000);
  });

  it('agenda Difícil (1, 3, 4) e Fácil (4, ef 2.6)', () => {
    const h1 = applyReview(initialSrsState(now), 'hard', now);
    const h2 = applyReview(h1, 'hard', h1.dueAt);
    const h3 = applyReview(h2, 'hard', h2.dueAt);
    expect([h1.intervalDays, h2.intervalDays, h3.intervalDays]).toEqual([1, 3, 4]);

    const e1 = applyReview(initialSrsState(now), 'easy', now);
    expect(e1.intervalDays).toBe(4);
    expect(e1.easeFactor).toBe(2.6);

    const e2 = applyReview(e1, 'easy', e1.dueAt);
    expect(e2.intervalDays).toBe(8);
  });

  it('respeita pisos e tetos de facilidade (1.3–3.0) e intervalo máximo (365 dias)', () => {
    let low = initialSrsState(now);
    for (let i = 0; i < 10; i++) low = applyReview(low, 'again', now);
    expect(low.easeFactor).toBe(MIN_EASE);

    let high = initialSrsState(now);
    for (let i = 0; i < 20; i++) high = applyReview(high, 'easy', now);
    expect(high.easeFactor).toBe(MAX_EASE);
    expect(high.intervalDays).toBe(MAX_INTERVAL_DAYS);
  });

  it('previewIntervals coincide exatamente com applyReview para cada nota', () => {
    const state = applyReview(initialSrsState(now), 'good', now);
    const preview = previewIntervals(state, now);
    expect(preview).toEqual({
      again: applyReview(state, 'again', now).intervalDays,
      hard: applyReview(state, 'hard', now).intervalDays,
      good: applyReview(state, 'good', now).intervalDays,
      easy: applyReview(state, 'easy', now).intervalDays,
    });
  });
});
