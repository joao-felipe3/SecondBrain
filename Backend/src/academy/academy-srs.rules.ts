export const REVIEW_GRADES = ['again', 'hard', 'good', 'easy'] as const;
export type ReviewGrade = (typeof REVIEW_GRADES)[number];

export interface SrsState {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  dueAt: Date;
  lastReviewedAt: Date | null;
  lastGrade: ReviewGrade | null;
}

export const DEFAULT_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_EASE = 3.0;
export const MAX_INTERVAL_DAYS = 365;
export const RELEARN_MINUTES = 10;
export const NEW_CARDS_PER_SESSION = 20;
export const MATURE_INTERVAL_DAYS = 21;

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

const QUALITY_BY_GRADE: Record<ReviewGrade, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
};

function clampEase(value: number): number {
  const clamped = Math.max(MIN_EASE, Math.min(MAX_EASE, value));
  return Math.round(clamped * 100) / 100;
}

function clampInterval(days: number): number {
  return Math.max(1, Math.min(MAX_INTERVAL_DAYS, Math.round(days)));
}

function nextEaseFactor(currentEase: number, grade: ReviewGrade): number {
  const quality = QUALITY_BY_GRADE[grade];
  const delta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  return clampEase(currentEase + delta);
}

function computeNextIntervalDays(
  previousInterval: number,
  nextReps: number,
  easeFactor: number,
  grade: Exclude<ReviewGrade, 'again'>,
): number {
  if (grade === 'good') {
    if (nextReps === 1) return 1;
    if (nextReps === 2) return 6;
    return clampInterval(Math.round(previousInterval * easeFactor));
  }
  if (grade === 'hard') {
    if (nextReps === 1) return 1;
    if (nextReps === 2) return 3;
    return clampInterval(Math.max(previousInterval + 1, Math.round(previousInterval * 1.2)));
  }
  if (nextReps === 1) return 4;
  if (nextReps === 2) return clampInterval(Math.round(6 * 1.3));
  return clampInterval(Math.round(previousInterval * easeFactor * 1.3));
}

export function initialSrsState(now: Date): SrsState {
  return {
    easeFactor: DEFAULT_EASE,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    dueAt: new Date(now.getTime()),
    lastReviewedAt: null,
    lastGrade: null,
  };
}

/** Aplica uma revisão SM-2 determinística e devolve o próximo estado agendado. */
export function applyReview(state: SrsState, grade: ReviewGrade, now: Date): SrsState {
  const easeFactor = nextEaseFactor(state.easeFactor, grade);

  if (grade === 'again') {
    return {
      easeFactor,
      intervalDays: 0,
      repetitions: 0,
      lapses: state.lapses + 1,
      dueAt: new Date(now.getTime() + RELEARN_MINUTES * MINUTE_MS),
      lastReviewedAt: new Date(now.getTime()),
      lastGrade: 'again',
    };
  }

  const repetitions = state.repetitions + 1;
  const intervalDays = computeNextIntervalDays(state.intervalDays, repetitions, easeFactor, grade);

  return {
    easeFactor,
    intervalDays,
    repetitions,
    lapses: state.lapses,
    dueAt: new Date(now.getTime() + intervalDays * DAY_MS),
    lastReviewedAt: new Date(now.getTime()),
    lastGrade: grade,
  };
}

export function previewIntervals(state: SrsState, now: Date): Record<ReviewGrade, number> {
  return {
    again: applyReview(state, 'again', now).intervalDays,
    hard: applyReview(state, 'hard', now).intervalDays,
    good: applyReview(state, 'good', now).intervalDays,
    easy: applyReview(state, 'easy', now).intervalDays,
  };
}

export function isMature(state: Pick<SrsState, 'intervalDays'>): boolean {
  return state.intervalDays >= MATURE_INTERVAL_DAYS;
}
