import type { StudySummaryData } from './academy-study.rules';

export const FLASHCARD_SOURCES = ['ai', 'rule', 'manual'] as const;
export type FlashcardSource = (typeof FLASHCARD_SOURCES)[number];

export const QUIZ_QUESTION_KINDS = ['multiple-choice', 'short-answer', 'code'] as const;
export type QuizQuestionKind = (typeof QUIZ_QUESTION_KINDS)[number];

export const QUIZ_STATUSES = ['open', 'graded'] as const;
export type QuizStatus = (typeof QUIZ_STATUSES)[number];

export const QUIZ_VERDICTS = ['correct', 'partial', 'incorrect', 'self-check'] as const;
export type QuizVerdict = (typeof QUIZ_VERDICTS)[number];

export interface FlashcardDraft {
  front: string;
  back: string;
  source?: FlashcardSource;
}

export interface QuizQuestion {
  id: string;
  kind: QuizQuestionKind;
  prompt: string;
  options: string[];
  correctIndex: number | null;
  modelAnswer: string;
  explanation: string;
  codeLanguage: string | null;
}

export interface ClientQuizQuestion {
  id: string;
  kind: QuizQuestionKind;
  prompt: string;
  options: string[];
  codeLanguage: string | null;
  correctIndex?: number | null;
  modelAnswer?: string;
  explanation?: string;
}

export interface RawQuizQuestion {
  kind?: QuizQuestionKind;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  modelAnswer?: string;
  explanation?: string;
  codeLanguage?: string;
}

export interface QuizResultItem {
  questionId: string;
  verdict: QuizVerdict;
  scorePercent: number | null;
  comment: string;
}

export const MAX_FLASHCARDS_PER_TRACK = 300;
export const MAX_FRONT_LENGTH = 300;
export const MAX_BACK_LENGTH = 800;
export const MAX_QUIZ_QUESTIONS = 8;
/** O que cabe no pedido à IA. */
export const MAX_NOTE_TEXT_FOR_AI = 6000;

/** Um trecho curto não rende oito perguntas. */
export const cardsForText = (text: string): number =>
  Math.max(2, Math.min(8, Math.ceil(text.length / 200)));

export function normalizeFront(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.,;:!?]+$/g, '')
    .trim();
}

export function dedupeCards(
  existingFronts: readonly string[],
  incoming: readonly FlashcardDraft[],
  max: number,
): FlashcardDraft[] {
  const seen = new Set(existingFronts.map(normalizeFront).filter(Boolean));
  const out: FlashcardDraft[] = [];

  for (const item of incoming) {
    if (out.length >= max) break;
    const front = String(item.front ?? '')
      .trim()
      .slice(0, MAX_FRONT_LENGTH);
    const back = String(item.back ?? '')
      .trim()
      .slice(0, MAX_BACK_LENGTH);
    if (!front || !back) continue;
    const key = normalizeFront(front);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ front, back, ...(item.source ? { source: item.source } : {}) });
  }

  return out;
}

function pickReferenceSummary(summaries: readonly StudySummaryData[]): StudySummaryData | null {
  if (!summaries.length) return null;
  return (
    summaries.find((item) => item.depth === 'eli10') ??
    summaries.find((item) => item.depth === 'practical') ??
    summaries[0] ??
    null
  );
}

function pickPracticalSummary(summaries: readonly StudySummaryData[]): StudySummaryData | null {
  if (!summaries.length) return null;
  return summaries.find((item) => item.depth === 'practical') ?? summaries[0] ?? null;
}

export function buildFallbackFlashcards(input: {
  moduleTitle: string;
  moduleSummary: string;
  objectives: readonly string[];
  summaries: readonly StudySummaryData[];
  count: number;
}): FlashcardDraft[] {
  const cap = Math.max(1, Math.min(12, Math.round(input.count)));
  const simple = pickReferenceSummary(input.summaries);
  const practical = pickPracticalSummary(input.summaries);
  const fallbackBack = (
    input.moduleSummary.trim() || `Revise os conceitos essenciais do módulo "${input.moduleTitle}".`
  ).slice(0, MAX_BACK_LENGTH);

  const candidates: FlashcardDraft[] = [];

  for (const summary of input.summaries) {
    for (const point of summary.keyPoints) {
      candidates.push({
        front: `Explique com suas palavras: ${point}`,
        back: (simple?.summary || summary.summary || fallbackBack).slice(0, MAX_BACK_LENGTH),
      });
    }
    if (summary.checkQuestion.trim()) {
      candidates.push({
        front: summary.checkQuestion.trim(),
        back: (practical?.summary || summary.summary || fallbackBack).slice(0, MAX_BACK_LENGTH),
      });
    }
  }

  for (const objective of input.objectives) {
    if (!objective.trim()) continue;
    candidates.push({
      front: `Como você faria: ${objective.trim()}?`,
      back: fallbackBack,
    });
  }

  if (!candidates.length) {
    candidates.push(
      {
        front: `Qual é o problema central resolvido por "${input.moduleTitle}"?`,
        back: fallbackBack,
      },
      {
        front: `Cite um exemplo prático mínimo de "${input.moduleTitle}".`,
        back: (
          practical?.analogy ||
          `Descreva em 2 frases onde "${input.moduleTitle}" aparece na prática e qual resultado produz.`
        ).slice(0, MAX_BACK_LENGTH),
      },
    );
  }

  return dedupeCards([], candidates, cap);
}

function normalizeSingleQuestion(
  raw: RawQuizQuestion,
  index: number,
  includeCode: boolean,
): QuizQuestion | null {
  const prompt = String(raw.prompt ?? '')
    .trim()
    .slice(0, 600);
  if (!prompt) return null;

  let kind: QuizQuestionKind = raw.kind ?? 'short-answer';
  if (kind === 'code' && !includeCode) kind = 'short-answer';

  const options =
    kind === 'multiple-choice'
      ? (raw.options ?? [])
          .map((opt) =>
            String(opt ?? '')
              .trim()
              .slice(0, 240),
          )
          .filter(Boolean)
          .slice(0, 5)
      : [];

  let correctIndex: number | null = null;
  if (kind === 'multiple-choice') {
    const rawIdx = raw.correctIndex;
    const isValidIndex =
      typeof rawIdx === 'number' && Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < options.length;
    if (options.length < 2 || !isValidIndex) {
      kind = 'short-answer';
    } else {
      correctIndex = rawIdx;
    }
  }

  const finalOptions = kind === 'multiple-choice' ? options : [];
  const modelAnswer = String(raw.modelAnswer ?? '')
    .trim()
    .slice(0, 1500);
  const explanation = String(raw.explanation ?? '')
    .trim()
    .slice(0, 800);
  const codeLanguage =
    kind === 'code'
      ? String(raw.codeLanguage ?? '')
          .trim()
          .slice(0, 30) || 'txt'
      : null;

  return {
    id: `q-${index + 1}`,
    kind,
    prompt,
    options: finalOptions,
    correctIndex,
    modelAnswer,
    explanation,
    codeLanguage,
  };
}

export function normalizeQuizQuestions(
  raw: readonly RawQuizQuestion[],
  includeCode: boolean,
): QuizQuestion[] {
  const out: QuizQuestion[] = [];
  for (const item of raw) {
    if (out.length >= MAX_QUIZ_QUESTIONS) break;
    const normalized = normalizeSingleQuestion(item, out.length, includeCode);
    if (normalized) out.push(normalized);
  }
  return out;
}

export function buildFallbackQuiz(input: {
  moduleTitle: string;
  moduleSummary: string;
  objectives: readonly string[];
  summaries: readonly StudySummaryData[];
  count: number;
}): QuizQuestion[] {
  const cap = Math.max(2, Math.min(MAX_QUIZ_QUESTIONS, Math.round(input.count)));
  const practical = pickPracticalSummary(input.summaries);
  const fallbackModel = (
    practical?.summary ||
    input.moduleSummary.trim() ||
    `Uma boa resposta apresenta o conceito central de "${input.moduleTitle}" e um exemplo concreto.`
  ).slice(0, 1500);

  const raw: RawQuizQuestion[] = [];

  for (const summary of input.summaries) {
    if (summary.checkQuestion.trim()) {
      raw.push({
        kind: 'short-answer',
        prompt: summary.checkQuestion.trim(),
        modelAnswer: summary.summary.slice(0, 1500),
        explanation: summary.analogy.slice(0, 800),
      });
    }
    for (const point of summary.keyPoints) {
      raw.push({
        kind: 'short-answer',
        prompt: `Explique com um exemplo curto: ${point}`,
        modelAnswer: `${point}. ${summary.summary}`.slice(0, 1500),
        explanation: 'Compare se sua explicação cobriu o conceito sem decorar jargão.',
      });
    }
  }

  for (const objective of input.objectives) {
    if (!objective.trim()) continue;
    raw.push({
      kind: 'short-answer',
      prompt: `Descreva os passos para atingir: ${objective.trim()}`,
      modelAnswer: fallbackModel,
      explanation: 'Verifique se os passos estão na ordem certa e produzem um resultado observável.',
    });
  }

  if (raw.length < 2) {
    raw.push(
      {
        kind: 'short-answer',
        prompt: `Com suas palavras, o que é "${input.moduleTitle}" e por que isso importa?`,
        modelAnswer: fallbackModel,
        explanation: 'Avalie clareza, precisão e ligação com o objetivo da trilha.',
      },
      {
        kind: 'short-answer',
        prompt: `Monte um exemplo mínimo prático envolvendo "${input.moduleTitle}".`,
        modelAnswer: `Exemplo curto demonstrando a ideia principal de "${input.moduleTitle}" em ação.`,
        explanation: 'Um exemplo simples valida melhor o entendimento do que repetir a definição.',
      },
    );
  }

  return normalizeQuizQuestions(raw.slice(0, cap), false);
}

export function gradeObjective(
  question: QuizQuestion,
  choiceIndex: number | null | undefined,
): { verdict: 'correct' | 'incorrect'; scorePercent: number } {
  const isCorrect =
    question.kind === 'multiple-choice' &&
    question.correctIndex !== null &&
    typeof choiceIndex === 'number' &&
    choiceIndex === question.correctIndex;
  return isCorrect
    ? { verdict: 'correct', scorePercent: 100 }
    : { verdict: 'incorrect', scorePercent: 0 };
}

export function computeQuizScore(
  results: readonly Pick<QuizResultItem, 'scorePercent'>[],
): number | null {
  const scored = results
    .map((item) => item.scorePercent)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  if (!scored.length) return null;
  const total = scored.reduce((sum, value) => sum + value, 0);
  return Math.round(total / scored.length);
}

export function toClientQuestion(question: QuizQuestion, revealAnswers: boolean): ClientQuizQuestion {
  const base: ClientQuizQuestion = {
    id: question.id,
    kind: question.kind,
    prompt: question.prompt,
    options: [...question.options],
    codeLanguage: question.codeLanguage,
  };
  if (!revealAnswers) return base;
  return {
    ...base,
    correctIndex: question.correctIndex,
    modelAnswer: question.modelAnswer,
    explanation: question.explanation,
  };
}
