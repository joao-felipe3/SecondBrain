import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudyTrack } from '~/features/academy/academy.types';
import { formatLastReview } from '~/features/academy/academy-practice.types';
import AcademyFlashcardsTab from '~/features/academy/components/AcademyFlashcardsTab.vue';
import AcademyQuizTab from '~/features/academy/components/AcademyQuizTab.vue';

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => apiMock,
}));

function makeTrack(overrides: Partial<StudyTrack> = {}): StudyTrack {
  return {
    id: 'track-1',
    title: 'Filosofia Grega',
    topic: 'Pré-socráticos',
    goal: 'Entender a busca pela arché',
    currentBackground: '',
    weeklyHours: 4,
    projectId: null,
    status: 'active',
    tutor: { name: 'Arquimedes', tone: 'socratic', complexity: 'intermediate' },
    privacy: {
      allowAi: true,
      shareBackground: true,
      shareStudyHistory: false,
      allowWebResearch: false,
      useMyNotes: false,
    },
    prerequisites: [],
    modules: [
      {
        id: 'mod-1',
        order: 0,
        title: 'Tales e a Água',
        summary: 'Primeiro naturalista de Mileto.',
        kind: 'core',
        estimatedMinutes: 30,
        status: 'in_progress',
        objectives: ['Explicar arché'],
        resources: [],
        summaries: [],
        completedAt: null,
      },
    ],
    roadmapSource: 'ai',
    lastPlannedAt: null,
    deepResearch: null,
    summary: {
      totalModules: 1,
      completedModules: 0,
      warmupCount: 0,
      needsWarmupCount: 0,
      totalEstimatedMinutes: 30,
      remainingMinutes: 30,
      progressPercent: 0,
      resourcesCount: 0,
      summariesCount: 0,
    },
    ...overrides,
  };
}

describe('Academia — Prática (Fatia 3)', () => {
  beforeEach(() => {
    apiMock.get.mockReset();
    apiMock.post.mockReset();
    apiMock.patch.mockReset();
    apiMock.remove.mockReset();
  });

  it('vira o flashcard na revisão, envia avaliação Bom e permite gerar/criar no baralho', async () => {
    const card = {
      id: 'card-1',
      trackId: 'track-1',
      moduleId: 'mod-1',
      front: 'O que é arché?',
      back: 'Princípio originário do cosmos.',
      source: 'ai' as const,
      dueAt: '2026-12-29T12:00:00Z',
      srs: {
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        lapses: 0,
        lastReviewedAt: null,
        lastGrade: null,
      },
      preview: { again: 0, hard: 1, good: 1, easy: 4 },
    };

    apiMock.get.mockImplementation((url: string) => {
      if (url === '/academy/tracks/track-1/flashcards') return Promise.resolve([card]);
      if (url === '/academy/tracks/track-1/review/queue') {
        return Promise.resolve({
          cards: [card],
          stats: { total: 1, due: 1, newCount: 1, learning: 0, mature: 0 },
        });
      }
      return Promise.resolve([]);
    });

    apiMock.post.mockImplementation((url: string) => {
      if (url === '/academy/tracks/track-1/flashcards/card-1/review') {
        return Promise.resolve({
          card: { ...card, srs: { ...card.srs, repetitions: 1, intervalDays: 1 } },
          stats: { total: 1, due: 0, newCount: 0, learning: 1, mature: 0 },
        });
      }
      if (url === '/academy/tracks/track-1/modules/mod-1/flashcards/generate') {
        return Promise.resolve({ cards: [], addedCount: 2, usedAi: true });
      }
      if (url === '/academy/tracks/track-1/flashcards') {
        return Promise.resolve({ ...card, id: 'card-2', front: 'Quem foi Tales?', source: 'manual' });
      }
      return Promise.resolve({});
    });

    const wrapper = mount(AcademyFlashcardsTab, { props: { track: makeTrack() } });
    try {
      await flushPromises();
      expect(wrapper.text()).toContain('O que é arché?');

      await wrapper
        .findAll('button')
        .find((b) => b.text().includes('Mostrar resposta'))!
        .trigger('click');
      await wrapper
        .findAll('.academy-grade-btn')
        .find((b) => b.text().includes('Bom'))!
        .trigger('click');
      await flushPromises();

      expect(apiMock.post).toHaveBeenCalledWith('/academy/tracks/track-1/flashcards/card-1/review', {
        grade: 'good',
      });
      expect(wrapper.text()).toContain('Nada para revisar agora');

      // Muda para aba Baralho e testa gerar + criar manual
      await wrapper
        .findAll('[role="tab"]')
        .find((b) => b.text().includes('Baralho'))!
        .trigger('click');
      await wrapper
        .findAll('button')
        .find((b) => b.text().includes('Gerar flashcards'))!
        .trigger('click');
      await flushPromises();

      expect(apiMock.post).toHaveBeenCalledWith(
        '/academy/tracks/track-1/modules/mod-1/flashcards/generate',
        { count: 8 },
      );

      await wrapper
        .findAll('button')
        .find((b) => b.text().includes('+ Novo cartão'))!
        .trigger('click');
      await wrapper.get('.academy-deck input[type="text"]').setValue('Quem foi Tales?');
      await wrapper.get('.academy-deck textarea').setValue('Filósofo de Mileto.');
      await wrapper.get('.academy-deck form').trigger('submit');
      await flushPromises();

      expect(apiMock.post).toHaveBeenCalledWith('/academy/tracks/track-1/flashcards', {
        front: 'Quem foi Tales?',
        back: 'Filósofo de Mileto.',
        moduleId: 'mod-1',
      });
    } finally {
      wrapper.unmount();
    }
  });

  it('gera quiz, responde objetiva + discursiva, corrige e exibe nota e comentário', async () => {
    const openQuiz = {
      id: 'quiz-1',
      trackId: 'track-1',
      moduleId: 'mod-1',
      moduleTitle: 'Tales e a Água',
      source: 'ai' as const,
      status: 'open' as const,
      includeCode: false,
      questions: [
        {
          id: 'q-1',
          kind: 'multiple-choice' as const,
          prompt: 'Qual a arché de Tales?',
          options: ['Água', 'Fogo'],
          codeLanguage: null,
        },
        {
          id: 'q-2',
          kind: 'short-answer' as const,
          prompt: 'Por que Mileto era estratégica?',
          options: [],
          codeLanguage: null,
        },
      ],
      answers: [],
      results: [],
      scorePercent: null,
      gradedAt: null,
    };
    const gradedQuiz = {
      ...openQuiz,
      status: 'graded' as const,
      scorePercent: 85,
      gradedAt: '2026-12-29T12:10:00Z',
      questions: [
        {
          ...openQuiz.questions[0]!,
          correctIndex: 0,
          modelAnswer: 'Água',
          explanation: 'Fonte de vida.',
        },
        { ...openQuiz.questions[1]!, modelAnswer: 'Porto comercial.', explanation: 'Troca cultural.' },
      ],
      results: [
        { questionId: 'q-1', verdict: 'correct' as const, scorePercent: 100, comment: 'Correto!' },
        {
          questionId: 'q-2',
          verdict: 'partial' as const,
          scorePercent: 70,
          comment: 'Boa resposta, cite o comércio marítimo.',
        },
      ],
    };

    apiMock.get.mockResolvedValue([]);
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/academy/tracks/track-1/quizzes') {
        return Promise.resolve({ quiz: openQuiz, usedAi: true });
      }
      if (url === '/academy/tracks/track-1/quizzes/quiz-1/submit') {
        return Promise.resolve({ quiz: gradedQuiz, usedAi: true });
      }
      return Promise.resolve({});
    });

    const wrapper = mount(AcademyQuizTab, { props: { track: makeTrack() } });
    try {
      await flushPromises();
      await wrapper.get('.academy-quiz-controls').trigger('submit');
      await flushPromises();

      expect(apiMock.post).toHaveBeenCalledWith('/academy/tracks/track-1/quizzes', {
        moduleId: 'mod-1',
        count: 5,
        includeCode: false,
      });

      await wrapper.get('input[type="radio"][value="0"]').setValue(true);
      await wrapper.get('.academy-short-input').setValue('Era um centro cultural.');
      await wrapper.get('.academy-quiz-body form').trigger('submit');
      await flushPromises();

      expect(apiMock.post).toHaveBeenCalledWith('/academy/tracks/track-1/quizzes/quiz-1/submit', {
        answers: [
          { questionId: 'q-1', choiceIndex: 0, text: '' },
          { questionId: 'q-2', choiceIndex: null, text: 'Era um centro cultural.' },
        ],
      });
      expect(wrapper.text()).toContain('Nota: 85%');
      expect(wrapper.text()).toContain('comércio marítimo');
    } finally {
      wrapper.unmount();
    }
  });
});

describe('a última revisão de um cartão', () => {
  it.each([
    [null, 'cartão novo'],
    [0, 'revisto hoje'],
    [1, 'revisto ontem'],
    [3, 'revisto há 3 dias'],
  ])('%s dia(s) atrás', (days, text) => {
    const at = days === null ? null : new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    expect(formatLastReview(at)).toBe(text);
  });
});
