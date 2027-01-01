// O baralho e os quizzes de uma trilha aberta: carregam ao entrar e avisam quando algo muda, para os selos da estante
// serem recontados. Usado pelas telas do computador e do celular.
import { computed, onMounted, reactive, ref, watch } from 'vue';
import type { StudyTrack } from '../academy.types';
import {
  formatNextDueLabel,
  type Flashcard,
  type FlashcardWithPreview,
  type QuizDraft,
  type QuizResult,
  type ReviewGrade,
  type StudyQuiz,
} from '../academy-practice.types';
import { useAcademyPractice } from './useAcademyPractice';

export function useFlashcardDesk(track: () => StudyTrack, changed: () => void) {
  const practice = useAcademyPractice();

  async function reload() {
    await Promise.all([practice.loadCards(track().id), practice.loadQueue(track().id)]);
  }
  onMounted(() => void reload());
  watch(
    () => track().id,
    () => void reload(),
  );

  async function told<T>(action: Promise<T | null>): Promise<T | null> {
    const res = await action;
    if (res) changed();
    return res;
  }

  return {
    ...practice,
    review: (cardId: string, grade: ReviewGrade) => told(practice.reviewCard(track().id, cardId, grade)),
    generate: (moduleId: string, count: number) =>
      told(practice.generateCards(track().id, moduleId, count)),
    create: (payload: { front: string; back: string; moduleId: string | null }) =>
      told(practice.createCard(track().id, payload)),
    update: (cardId: string, payload: { front: string; back: string }) =>
      told(practice.updateCard(track().id, cardId, payload)),
    discard: (cardId: string) => told(practice.removeCard(track().id, cardId)),
  };
}

/** A fila de hoje: quem errou volta para o fim dela, e o cartão seguinte entra com a resposta escondida. */
export function useReviewSession(
  queue: () => FlashcardWithPreview[],
  allCards: () => Flashcard[],
  reviewing: () => boolean,
  review: (cardId: string, grade: ReviewGrade) => void,
) {
  const sessionCards = ref<FlashcardWithPreview[]>([...queue()]);
  const revealed = ref(false);
  /** os que já saíram da fila */
  const done = ref(0);

  watch(queue, (next) => {
    sessionCards.value = [...next];
    revealed.value = false;
    done.value = 0;
  });

  const currentCard = computed(() => sessionCards.value[0] ?? null);

  const nextDueHint = computed(() => {
    const future = allCards()
      .map((card) => new Date(card.dueAt).getTime())
      .filter((ms) => !Number.isNaN(ms) && ms > Date.now())
      .sort((a, b) => a - b);
    return future.length ? formatNextDueLabel(new Date(future[0]!).toISOString()) : null;
  });

  function rate(grade: ReviewGrade) {
    const card = currentCard.value;
    if (!card || reviewing()) return;
    review(card.id, grade);
    const rest = sessionCards.value.slice(1);
    sessionCards.value = grade === 'again' ? [...rest, card] : rest;
    if (grade !== 'again') done.value += 1;
    revealed.value = false;
  }

  return { sessionCards, revealed, done, currentCard, nextDueHint, rate };
}

export const CARD_BATCH = { min: 4, max: 12, usual: 8 } as const;
export const QUIZ_SIZE = { min: 3, max: 8, usual: 5 } as const;

/** O número pedido, dentro do que o servidor aceita. */
export const withinSize = (value: number, size: { min: number; max: number; usual: number }) =>
  Math.max(size.min, Math.min(size.max, Math.round(Number(value) || size.usual)));

export const isAnswered = (draft: QuizDraft | undefined) =>
  !!draft && (draft.choiceIndex !== null || !!draft.text.trim());

export function useQuizDesk(track: () => StudyTrack, changed: () => void, firstModuleId?: string) {
  const practice = useAcademyPractice();
  const { currentQuiz } = practice;

  const selectedModuleId = ref(firstModuleId ?? track().modules[0]?.id ?? '');
  const questionCount = ref<number>(QUIZ_SIZE.usual);
  const includeCode = ref(false);
  const draftAnswers = reactive<Record<string, QuizDraft>>({});
  const practicing = ref(false);
  const isGraded = computed(() => currentQuiz.value?.status === 'graded');

  function syncDrafts(quiz: StudyQuiz | null) {
    for (const key of Object.keys(draftAnswers)) delete draftAnswers[key];
    for (const q of quiz?.questions ?? []) {
      const saved = quiz!.answers.find((ans) => ans.questionId === q.id);
      draftAnswers[q.id] = { choiceIndex: saved?.choiceIndex ?? null, text: saved?.text ?? '' };
    }
  }
  watch(currentQuiz, syncDrafts, { flush: 'sync' });

  watch(
    () => track().id,
    (id) => {
      selectedModuleId.value = track().modules[0]?.id ?? '';
      currentQuiz.value = null;
      practicing.value = false;
      void practice.loadQuizzes(id);
    },
  );
  onMounted(() => void practice.loadQuizzes(track().id));

  const resultFor = (questionId: string): QuizResult | undefined =>
    currentQuiz.value?.results.find((item) => item.questionId === questionId);

  async function told<T>(action: Promise<T | null>): Promise<T | null> {
    const res = await action;
    if (res) changed();
    return res;
  }

  async function generate() {
    if (!selectedModuleId.value) return null;
    return told(
      practice.generateQuiz(track().id, {
        moduleId: selectedModuleId.value,
        count: withinSize(questionCount.value, QUIZ_SIZE),
        includeCode: includeCode.value,
      }),
    );
  }

  async function submit() {
    const quiz = currentQuiz.value;
    if (!quiz) return null;
    const answers = quiz.questions.map((q) => ({
      questionId: q.id,
      choiceIndex: draftAnswers[q.id]?.choiceIndex ?? null,
      text: draftAnswers[q.id]?.text ?? '',
    }));
    return told(practice.submitQuiz(track().id, quiz.id, { answers }));
  }

  return {
    ...practice,
    selectedModuleId,
    questionCount,
    includeCode,
    draftAnswers,
    practicing,
    isGraded,
    resultFor,
    generate,
    submit,
    discard: (quizId: string) => told(practice.removeQuiz(track().id, quizId)),
  };
}
