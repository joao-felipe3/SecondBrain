import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudyTrack } from '~/features/academy/academy.types';
import AcademyHall from '~/features/academy/components/AcademyHall.vue';

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => apiMock,
}));

const stubs = {
  NuxtLink: {
    template: '<a :href="to"><slot /></a>',
    props: ['to'],
  },
};

function makeTrack(overrides: Partial<StudyTrack> = {}): StudyTrack {
  return {
    id: 'track-1',
    title: 'Filosofia Grega',
    topic: 'Pré-socráticos',
    goal: 'Ler os fragmentos de Heráclito',
    currentBackground: 'Leitura introdutória',
    weeklyHours: 4,
    projectId: null,
    status: 'active',
    tutor: { name: 'Mentor da Academia', tone: 'socratic', complexity: 'intermediate' },
    privacy: {
      allowAi: true,
      shareBackground: true,
      shareStudyHistory: false,
      allowWebResearch: false,
      useMyNotes: false,
    },
    prerequisites: [
      {
        id: 'pre-1',
        topic: 'Contexto histórico da Jônia',
        reason: 'Situa os primeiros pensadores.',
        status: 'needs-warmup',
        warmupModuleId: 'mod-1',
      },
    ],
    modules: [
      {
        id: 'mod-1',
        order: 0,
        title: 'Aquecimento: mapa da Grécia antiga',
        summary: 'Visão rápida das colônias jônicas.',
        kind: 'warmup',
        estimatedMinutes: 30,
        status: 'pending',
        objectives: ['Localizar Mileto e Éfeso'],
        resources: [],
        summaries: [],
        completedAt: null,
      },
      {
        id: 'mod-2',
        order: 1,
        title: 'Tales, Anaximandro e o Ápeiron',
        summary: 'A busca pela arché.',
        kind: 'core',
        estimatedMinutes: 50,
        status: 'pending',
        objectives: ['Comparar arché em Tales e Anaximandro'],
        resources: [],
        summaries: [],
        completedAt: null,
      },
    ],
    roadmapSource: 'ai',
    lastPlannedAt: '2026-12-29T12:00:00Z',
    deepResearch: null,
    summary: {
      totalModules: 2,
      completedModules: 0,
      warmupCount: 1,
      needsWarmupCount: 1,
      totalEstimatedMinutes: 80,
      remainingMinutes: 80,
      progressPercent: 0,
      resourcesCount: 0,
      summariesCount: 0,
    },
    ...overrides,
  };
}

async function openButton(hall: VueWrapper, label: string) {
  await hall
    .findAll('button')
    .find((button) => button.text() === label)!
    .trigger('click');
  await flushPromises();
}

describe('A sala da Academia: estante e velino', () => {
  beforeEach(() => {
    apiMock.get.mockReset();
  });

  it('mostra as trilhas como tomos na estante e troca a trilha pelo livro', async () => {
    const second = makeTrack({ id: 'track-2', title: 'Desenho de observação' });
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/academy/tracks') return Promise.resolve([makeTrack(), second]);
      if (url === '/academy/review/due-counts') return Promise.resolve({ 'track-2': 3 });
      return Promise.resolve([]);
    });

    const hall = mount(AcademyHall, { global: { stubs } });
    try {
      await flushPromises();
      const books = hall.findAll('.academy-track-item');
      expect(books).toHaveLength(2);
      expect(books[1]!.attributes('aria-label')).toBe(
        'Desenho de observação, 0/2 módulos, 3 para revisar',
      );

      await books[1]!.trigger('keydown', { key: 'Enter' });
      expect(hall.get('.vel-head h2').text()).toBe('Desenho de observação');
    } finally {
      hall.unmount();
    }
  });

  it('o velino dos cartões conta a fila e "Ver baralho" abre a folha no baralho', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/academy/tracks') return Promise.resolve([makeTrack()]);
      if (url === '/academy/tracks/track-1/review/queue') {
        return Promise.resolve({
          cards: [],
          stats: { total: 9, due: 4, newCount: 2, learning: 3, mature: 4 },
        });
      }
      return Promise.resolve([]);
    });

    const hall = mount(AcademyHall, { global: { stubs } });
    try {
      await flushPromises();
      await hall
        .findAll('[role="tab"]')
        .find((tab) => tab.text() === 'Cartões')!
        .trigger('click');
      await flushPromises();
      expect(hall.get('.vel-big').text()).toContain('4');
      expect(hall.find('[role="dialog"]').exists()).toBe(false);

      await openButton(hall, 'Ver baralho');
      expect(hall.find('[role="dialog"] .academy-deck').exists()).toBe(true);
    } finally {
      hall.unmount();
    }
  });
});
