export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';
export type FlashcardSource = 'ai' | 'rule' | 'manual';
export type QuizQuestionKind = 'multiple-choice' | 'short-answer' | 'code';
export type QuizStatus = 'open' | 'graded';
export type QuizVerdict = 'correct' | 'partial' | 'incorrect' | 'self-check';

export interface FlashcardSrs {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  lastReviewedAt: string | null;
  lastGrade: ReviewGrade | null;
}

export interface Flashcard {
  id: string;
  trackId: string;
  moduleId: string | null;
  front: string;
  back: string;
  source: FlashcardSource;
  /** a nota de onde ele saiu */
  noteId?: string | null;
  dueAt: string;
  srs: FlashcardSrs;
  createdAt?: string;
}

export interface FlashcardWithPreview extends Flashcard {
  preview: Record<ReviewGrade, number>;
}

export interface ReviewStats {
  total: number;
  due: number;
  newCount: number;
  learning: number;
  mature: number;
}

export interface ReviewQueueResponse {
  cards: FlashcardWithPreview[];
  stats: ReviewStats;
}

export interface GenerateFlashcardsResponse {
  cards: Flashcard[];
  addedCount: number;
  usedAi: boolean;
  fallbackReason?: string;
}

export interface ReviewFlashcardResponse {
  card: Flashcard;
  stats: ReviewStats;
}

export interface QuizQuestion {
  id: string;
  kind: QuizQuestionKind;
  prompt: string;
  options: string[];
  codeLanguage: string | null;
  correctIndex?: number | null;
  modelAnswer?: string;
  explanation?: string;
}

/** O que está marcado na tela e ainda não foi enviado. */
export interface QuizDraft {
  choiceIndex: number | null;
  text: string;
}

export interface QuizAnswer {
  questionId: string;
  choiceIndex: number | null;
  text: string;
}

export interface QuizResult {
  questionId: string;
  verdict: QuizVerdict;
  scorePercent: number | null;
  comment: string;
}

export interface StudyQuiz {
  id: string;
  trackId: string;
  moduleId: string;
  moduleTitle: string;
  source: 'ai' | 'rule';
  status: QuizStatus;
  includeCode: boolean;
  questions: QuizQuestion[];
  answers: QuizAnswer[];
  results: QuizResult[];
  scorePercent: number | null;
  gradedAt: string | null;
  createdAt?: string;
}

export interface GenerateQuizResponse {
  quiz: StudyQuiz;
  usedAi: boolean;
  fallbackReason?: string;
}

export interface SubmitQuizPayload {
  answers: Array<{
    questionId: string;
    choiceIndex?: number | null;
    text?: string;
  }>;
}

export interface SubmitQuizResponse {
  quiz: StudyQuiz;
  usedAi: boolean;
}

export const REVIEW_GRADES: readonly ReviewGrade[] = ['again', 'hard', 'good', 'easy'];

export const REVIEW_GRADE_LABELS: Record<ReviewGrade, string> = {
  again: 'Errei',
  hard: 'Difícil',
  good: 'Bom',
  easy: 'Fácil',
};

export const FLASHCARD_SOURCE_LABELS: Record<FlashcardSource, string> = {
  ai: 'IA',
  rule: 'Local',
  manual: 'Manual',
};

export const QUIZ_KIND_LABELS: Record<QuizQuestionKind, string> = {
  'multiple-choice': 'Objetiva',
  'short-answer': 'Discursiva curta',
  code: 'Drill de código',
};

export const QUIZ_VERDICT_LABELS: Record<QuizVerdict, string> = {
  correct: 'Correta',
  partial: 'Parcial',
  incorrect: 'Incorreta',
  'self-check': 'Autoavaliação',
};

export function formatReviewInterval(days: number): string {
  if (days <= 0) return '10 min';
  if (days === 1) return '1 dia';
  if (days >= 30) {
    const months = Math.max(1, Math.round(days / 30));
    return `~${months} ${months === 1 ? 'mês' : 'meses'}`;
  }
  return `${days} dias`;
}

export function formatNextDueLabel(isoDate: string): string {
  const due = new Date(isoDate);
  if (Number.isNaN(due.getTime())) return '—';
  const diffMs = due.getTime() - Date.now();
  if (diffMs <= 0) return 'Agora';
  const diffHours = Math.ceil(diffMs / (60 * 60 * 1000));
  if (diffHours < 24) return `em ${diffHours}h`;
  const diffDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return diffDays === 1 ? 'amanhã' : `em ${diffDays} dias`;
}

/** "revisto hoje", "revisto ontem", "revisto há 3 dias"; o cartão nunca revisto é novo. */
export function formatLastReview(isoDate: string | null): string {
  const at = isoDate ? new Date(isoDate).getTime() : NaN;
  if (Number.isNaN(at)) return 'cartão novo';
  const days = Math.round((startOfDay(Date.now()) - startOfDay(at)) / (24 * 60 * 60 * 1000));
  if (days <= 0) return 'revisto hoje';
  return days === 1 ? 'revisto ontem' : `revisto há ${days} dias`;
}

const startOfDay = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
