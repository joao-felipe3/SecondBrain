import { ref, type Ref } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { useApiFetch } from '~/composables/useApiFetch';
import type {
  Flashcard,
  FlashcardWithPreview,
  GenerateFlashcardsResponse,
  GenerateQuizResponse,
  ReviewFlashcardResponse,
  ReviewGrade,
  ReviewQueueResponse,
  ReviewStats,
  StudyQuiz,
  SubmitQuizPayload,
  SubmitQuizResponse,
} from '../academy-practice.types';

const EMPTY_STATS: ReviewStats = { total: 0, due: 0, newCount: 0, learning: 0, mature: 0 };

export function useAcademyPractice() {
  const { get, post, patch, remove } = useApiFetch();

  const cards = ref<Flashcard[]>([]);
  const queue = ref<FlashcardWithPreview[]>([]);
  const stats = ref<ReviewStats>({ ...EMPTY_STATS });
  const quizzes = ref<StudyQuiz[]>([]);
  const currentQuiz = ref<StudyQuiz | null>(null);

  const loadingCards = ref(false);
  const generatingCards = ref(false);
  const reviewing = ref(false);
  const generatingQuiz = ref(false);
  const submittingQuiz = ref(false);
  const savingCard = ref(false);

  const notice = ref<string | null>(null);
  const error = ref<string | null>(null);

  async function runAction<T>(
    flag: Ref<boolean>,
    fallbackMessage: string,
    fn: () => Promise<T>,
  ): Promise<T | null> {
    flag.value = true;
    error.value = null;
    try {
      return await fn();
    } catch (err) {
      error.value = apiErrorMessage(err, fallbackMessage);
      return null;
    } finally {
      flag.value = false;
    }
  }

  async function loadCards(trackId: string, moduleId?: string) {
    await runAction(loadingCards, 'Não foi possível carregar os flashcards.', async () => {
      const qs = moduleId ? `?moduleId=${encodeURIComponent(moduleId)}` : '';
      const list = await get<Flashcard[]>(`/academy/tracks/${trackId}/flashcards${qs}`);
      cards.value = Array.isArray(list) ? list : [];
    });
  }

  async function loadQueue(trackId: string) {
    await runAction(loadingCards, 'Não foi possível carregar a fila de revisão.', async () => {
      const res = await get<ReviewQueueResponse>(`/academy/tracks/${trackId}/review/queue`);
      queue.value = Array.isArray(res?.cards) ? res.cards : [];
      stats.value = res?.stats ?? { ...EMPTY_STATS };
    });
  }

  function generateCards(trackId: string, moduleId: string, count = 8) {
    notice.value = null;
    return runAction(generatingCards, 'Não foi possível gerar flashcards.', async () => {
      const res = await post<GenerateFlashcardsResponse>(
        `/academy/tracks/${trackId}/modules/${moduleId}/flashcards/generate`,
        { count },
      );
      if (res.addedCount > 0) {
        notice.value = res.usedAi
          ? `${res.addedCount} flashcard(s) criado(s) pela IA.`
          : `${res.addedCount} flashcard(s) criado(s). ${res.fallbackReason ?? ''}`.trim();
      } else {
        notice.value = res.fallbackReason ?? 'Nenhum flashcard novo para adicionar.';
      }
      await Promise.all([loadCards(trackId), loadQueue(trackId)]);
      return res;
    });
  }

  function createCard(
    trackId: string,
    payload: { front: string; back: string; moduleId?: string | null },
  ) {
    return runAction(savingCard, 'Não foi possível criar o flashcard.', async () => {
      const created = await post<Flashcard>(`/academy/tracks/${trackId}/flashcards`, payload);
      cards.value = [created, ...cards.value];
      await loadQueue(trackId);
      return created;
    });
  }

  function updateCard(
    trackId: string,
    cardId: string,
    payload: { front?: string; back?: string; resetProgress?: boolean },
  ) {
    return runAction(savingCard, 'Não foi possível atualizar o flashcard.', async () => {
      const updated = await patch<Flashcard>(`/academy/tracks/${trackId}/flashcards/${cardId}`, payload);
      cards.value = cards.value.map((item) => (item.id === updated.id ? updated : item));
      await loadQueue(trackId);
      return updated;
    });
  }

  function removeCard(trackId: string, cardId: string) {
    return runAction(savingCard, 'Não foi possível excluir o flashcard.', async () => {
      await remove(`/academy/tracks/${trackId}/flashcards/${cardId}`);
      cards.value = cards.value.filter((item) => item.id !== cardId);
      queue.value = queue.value.filter((item) => item.id !== cardId);
      await loadQueue(trackId);
      return true;
    });
  }

  function reviewCard(trackId: string, cardId: string, grade: ReviewGrade) {
    return runAction(reviewing, 'Não foi possível registrar a revisão.', async () => {
      const res = await post<ReviewFlashcardResponse>(
        `/academy/tracks/${trackId}/flashcards/${cardId}/review`,
        { grade },
      );
      stats.value = res.stats;
      cards.value = cards.value.map((item) => (item.id === res.card.id ? res.card : item));
      return res;
    });
  }

  async function loadQuizzes(trackId: string) {
    try {
      const list = await get<StudyQuiz[]>(`/academy/tracks/${trackId}/quizzes`);
      quizzes.value = Array.isArray(list) ? list : [];
      if (currentQuiz.value && !quizzes.value.some((q) => q.id === currentQuiz.value?.id)) {
        currentQuiz.value = null;
      }
    } catch {
      quizzes.value = [];
    }
  }

  function generateQuiz(
    trackId: string,
    payload: { moduleId: string; count: number; includeCode: boolean },
  ) {
    notice.value = null;
    return runAction(generatingQuiz, 'Não foi possível gerar o quiz.', async () => {
      const res = await post<GenerateQuizResponse>(`/academy/tracks/${trackId}/quizzes`, payload);
      currentQuiz.value = res.quiz;
      quizzes.value = [res.quiz, ...quizzes.value.filter((q) => q.id !== res.quiz.id)];
      notice.value = res.usedAi
        ? 'Quiz gerado pelo tutor. Responda sem consultar o gabarito.'
        : (res.fallbackReason ?? 'Quiz gerado no modo local (autoavaliação).');
      return res;
    });
  }

  function submitQuiz(trackId: string, quizId: string, payload: SubmitQuizPayload) {
    notice.value = null;
    return runAction(submittingQuiz, 'Não foi possível corrigir o quiz.', async () => {
      const res = await post<SubmitQuizResponse>(
        `/academy/tracks/${trackId}/quizzes/${quizId}/submit`,
        payload,
      );
      currentQuiz.value = res.quiz;
      quizzes.value = quizzes.value.map((item) => (item.id === res.quiz.id ? res.quiz : item));
      return res;
    });
  }

  async function openQuiz(trackId: string, quizId: string) {
    error.value = null;
    try {
      currentQuiz.value = await get<StudyQuiz>(`/academy/tracks/${trackId}/quizzes/${quizId}`);
    } catch (err) {
      error.value = apiErrorMessage(err, 'Não foi possível abrir o quiz.');
    }
  }

  function removeQuiz(trackId: string, quizId: string) {
    return runAction(submittingQuiz, 'Não foi possível excluir o quiz.', async () => {
      await remove(`/academy/tracks/${trackId}/quizzes/${quizId}`);
      quizzes.value = quizzes.value.filter((item) => item.id !== quizId);
      if (currentQuiz.value?.id === quizId) currentQuiz.value = null;
      return true;
    });
  }

  return {
    cards,
    queue,
    stats,
    quizzes,
    currentQuiz,
    loadingCards,
    generatingCards,
    reviewing,
    generatingQuiz,
    submittingQuiz,
    savingCard,
    notice,
    error,
    loadCards,
    loadQueue,
    generateCards,
    createCard,
    updateCard,
    removeCard,
    reviewCard,
    loadQuizzes,
    generateQuiz,
    submitQuiz,
    openQuiz,
    removeQuiz,
  };
}
