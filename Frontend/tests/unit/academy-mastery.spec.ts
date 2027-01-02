import { flushPromises, mount } from '@vue/test-utils';
import { ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudyTrack } from '~/features/academy/academy.types';
import AcademyProgressTab from '~/features/academy/components/AcademyProgressTab.vue';

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
}));

const gameOnRef = vi.hoisted(() => ({ value: true }));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => apiMock,
}));

vi.mock('~/composables/useGameSwitch', () => ({
  useGameOn: () => ref(gameOnRef.value),
}));

const stubs = {
  NuxtLink: {
    template: '<a :href="to"><slot /></a>',
    props: ['to'],
  },
};

function makeTrack(): StudyTrack {
  return {
    id: 'track-1',
    title: 'Rust na Prática',
    topic: 'Rust',
    goal: 'Construir CLI',
    currentBackground: '',
    weeklyHours: 5,
    projectId: null,
    status: 'active',
    tutor: { name: 'Arquimedes', tone: 'practical', complexity: 'intermediate' },
    privacy: {
      allowAi: true,
      shareBackground: true,
      shareStudyHistory: true,
      allowWebResearch: false,
      useMyNotes: false,
    },
    prerequisites: [],
    modules: [],
    roadmapSource: 'ai',
    lastPlannedAt: null,
    deepResearch: null,
    summary: {
      totalModules: 1,
      completedModules: 1,
      warmupCount: 0,
      needsWarmupCount: 0,
      totalEstimatedMinutes: 30,
      remainingMinutes: 0,
      progressPercent: 100,
      resourcesCount: 0,
      summariesCount: 0,
    },
  };
}

const sampleProgress = {
  trackId: 'track-1',
  trackTitle: 'Rust na Prática',
  overallProficiency: 78,
  tier: 'master' as const,
  tierLabel: 'Domínio',
  totals: {
    modulesCompleted: 1,
    totalModules: 1,
    studyMinutes: 45,
    studyDays: 2,
    flashcardsTotal: 6,
    flashcardsMature: 4,
    quizzesGraded: 2,
    averageQuizScore: 88,
  },
  modules: [
    {
      id: 'mod-1',
      order: 0,
      title: 'Ownership',
      kind: 'core' as const,
      status: 'completed' as const,
      proficiency: 78,
      tier: 'master' as const,
      loggedMinutes: 45,
      estimatedMinutes: 30,
      flashcardsCount: 6,
      matureCount: 4,
      quizScore: 88,
    },
  ],
  skillTree: {
    level: 5,
    availablePoints: 1,
    unlockedCount: 2,
    totalCount: 12,
    nodes: [
      {
        id: 'focus_quick_flow',
        branch: 'focus' as const,
        branchLabel: 'Foco',
        name: 'Fluxo Acelerado',
        description: 'Fluxo começa antes.',
        unlocked: true,
        canUnlock: false,
      },
    ],
  },
};

describe('Academia — Progresso, Skill Trees e Exportação Markdown (Fatia 5)', () => {
  beforeEach(() => {
    apiMock.get.mockReset();
    apiMock.post.mockReset();
    gameOnRef.value = true;
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock'),
      revokeObjectURL: vi.fn(),
    });
  });

  it('exibe proficiência, Árvore de Habilidades quando jogo está ligado, diagnóstico IA e exportação Markdown', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/academy/tracks/track-1/progress') return Promise.resolve(sampleProgress);
      if (url === '/academy/tracks/track-1/export/markdown') {
        return Promise.resolve({ filename: 'rust-na-pratica.md', markdown: '# Rust', trackCount: 1 });
      }
      return Promise.resolve({});
    });
    apiMock.post.mockResolvedValue({
      overallScore: 82,
      levelLabel: 'Domínio',
      strengths: ['Alta retenção no SRS'],
      gaps: ['Praticar lifetimes avançados'],
      nextStep: 'Monte um projeto CLI com referências.',
      usedAi: true,
    });

    const wrapper = mount(AcademyProgressTab, {
      props: { track: makeTrack() },
      global: { stubs },
    });
    try {
      await flushPromises();
      expect(wrapper.text()).toContain('78%');
      expect(wrapper.text()).toContain('Domínio');
      expect(wrapper.text()).toContain('Árvore de Habilidades (Fase 10)');
      expect(wrapper.text()).toContain('Fluxo Acelerado');

      await wrapper
        .findAll('button')
        .find((b) => b.text().includes('Estimar proficiência'))!
        .trigger('click');
      await flushPromises();
      expect(apiMock.post).toHaveBeenCalledWith('/academy/tracks/track-1/progress/assess');
      expect(wrapper.text()).toContain('Alta retenção no SRS');

      await wrapper
        .findAll('button')
        .find((b) => b.text().includes('Exportar esta trilha'))!
        .trigger('click');
      await flushPromises();
      expect(apiMock.get).toHaveBeenCalledWith('/academy/tracks/track-1/export/markdown');
      expect(wrapper.text()).toContain('rust-na-pratica.md');
    } finally {
      wrapper.unmount();
    }
  });

  it('oculta o bloco gamificado de Árvore de Habilidades no modo sem jogo', async () => {
    gameOnRef.value = false;
    apiMock.get.mockResolvedValue(sampleProgress);

    const wrapper = mount(AcademyProgressTab, {
      props: { track: makeTrack() },
      global: { stubs },
    });
    try {
      await flushPromises();
      expect(wrapper.text()).toContain('78%');
      expect(wrapper.text()).not.toContain('Árvore de Habilidades');
    } finally {
      wrapper.unmount();
    }
  });
});
