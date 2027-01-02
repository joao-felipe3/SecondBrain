import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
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

const StudyModeStub = defineComponent({
  name: 'AcademyStudyMode',
  props: { initialModuleId: { type: String, default: '' }, roomError: { type: String, default: null } },
  emits: ['close', 'complete-module'],
  template: '<div class="study-mode-stub" />',
});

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

const defaultDeepStatus = {
  available: true,
  estimatedUsd: 0.25,
  remainingUsd: 1.5,
  runningNow: 0,
};

describe('Academia dos Sábios (/academy)', () => {
  beforeEach(() => {
    apiMock.get.mockReset();
    apiMock.post.mockReset();
    apiMock.patch.mockReset();
    apiMock.remove.mockReset();
  });

  it('abre vazia, cria uma trilha com tutor + privacidade padrão e gera o roadmap', async () => {
    const created = makeTrack({ prerequisites: [], modules: [] });
    const planned = makeTrack();

    apiMock.get.mockImplementation((url: string) => {
      if (url === '/academy/tracks') return Promise.resolve([]);
      if (url === '/academy/deep-research/status') return Promise.resolve(defaultDeepStatus);
      if (url === '/academy/review/due-counts') return Promise.resolve({});
      if (url === '/projects') return Promise.resolve([{ _id: 'proj-1', name: 'Aprender Filosofia' }]);
      return Promise.resolve([]);
    });
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/academy/tracks') return Promise.resolve(created);
      if (url === '/academy/tracks/track-1/plan') {
        return Promise.resolve({ track: planned, usedAi: true });
      }
      return Promise.resolve({});
    });

    const hall = mount(AcademyHall, { global: { stubs } });
    try {
      await flushPromises();
      expect(hall.get('h1').text()).toBe('Academia dos Sábios');
      expect(hall.text()).toContain('Escolha um tema para dominar');

      await hall.get('[aria-label="Nova trilha"]').trigger('click');
      const dialog = hall.get('[role="dialog"]');
      const inputs = dialog.findAll('input[type="text"]');
      await inputs[0]!.setValue('Filosofia Grega');
      await inputs[1]!.setValue('Pré-socráticos');

      // Privacidade conservadora por padrão: histórico e busca web começam desligados
      const checks = dialog.findAll('input[type="checkbox"]');
      expect((checks[0]!.element as HTMLInputElement).checked).toBe(true); // allowAi
      expect((checks[1]!.element as HTMLInputElement).checked).toBe(true); // shareBackground
      expect((checks[2]!.element as HTMLInputElement).checked).toBe(false); // shareStudyHistory
      expect((checks[3]!.element as HTMLInputElement).checked).toBe(false); // allowWebResearch

      await dialog.get('form').trigger('submit');
      await flushPromises();

      expect(apiMock.post).toHaveBeenCalledWith(
        '/academy/tracks',
        expect.objectContaining({
          title: 'Filosofia Grega',
          topic: 'Pré-socráticos',
          privacy: expect.objectContaining({
            allowAi: true,
            shareStudyHistory: false,
            allowWebResearch: false,
            useMyNotes: false,
          }),
        }),
      );
      expect(apiMock.post).toHaveBeenCalledWith('/academy/tracks/track-1/plan', {
        preserveCompleted: false,
      });
      expect(hall.text()).toContain('Tales, Anaximandro e o Ápeiron'); // no velino
      await openButton(hall, 'Ver os 2 módulos');
      expect(hall.get('[role="dialog"]').text()).toContain('Contexto histórico da Jônia');
    } finally {
      hall.unmount();
    }
  });

  it('atualiza pré-requisito, status de módulo e adiciona módulo manual', async () => {
    const initial = makeTrack();
    const updatedPrereq = makeTrack({
      prerequisites: [{ ...initial.prerequisites[0]!, status: 'known' }],
      summary: { ...initial.summary, needsWarmupCount: 0 },
    });
    const updatedMod = makeTrack({
      modules: [{ ...initial.modules[0]!, status: 'completed' }, initial.modules[1]!],
      summary: { ...initial.summary, completedModules: 1, progressPercent: 50, remainingMinutes: 50 },
    });

    apiMock.get.mockImplementation((url: string) => {
      if (url === '/academy/tracks') return Promise.resolve([initial]);
      if (url === '/academy/deep-research/status') return Promise.resolve(defaultDeepStatus);
      return Promise.resolve([]);
    });
    apiMock.patch.mockImplementation((url: string) => {
      if (url.includes('/prerequisites/')) return Promise.resolve(updatedPrereq);
      return Promise.resolve(updatedMod);
    });

    const hall = mount(AcademyHall, { global: { stubs } });
    try {
      await flushPromises();
      await openButton(hall, 'Ver os 2 módulos');

      const knownBtn = hall
        .findAll('.academy-prereq-controls button')
        .find((btn) => btn.text() === 'Já domino');
      await knownBtn!.trigger('click');
      await flushPromises();
      expect(apiMock.patch).toHaveBeenCalledWith('/academy/tracks/track-1/prerequisites/pre-1', {
        status: 'known',
      });

      const statusSelect = hall.get('.academy-status-select');
      await statusSelect.setValue('completed');
      await flushPromises();
      expect(apiMock.patch).toHaveBeenCalledWith('/academy/tracks/track-1/modules/mod-1', {
        status: 'completed',
      });
      expect(hall.text()).toContain('1 de 2 módulos');
    } finally {
      hall.unmount();
    }
  });

  it('abre no estudo do módulo ou na ferramenta que o projeto pediu, uma vez só', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/academy/tracks') {
        return Promise.resolve([makeTrack({ id: 'track-0', title: 'Outra' }), makeTrack()]);
      }
      if (url === '/academy/deep-research/status') return Promise.resolve(defaultDeepStatus);
      if (url === '/academy/review/due-counts') return Promise.resolve({});
      return Promise.resolve([]);
    });
    const visit = async (props: Record<string, string>) => {
      const hall = mount(AcademyHall, {
        props: { firstTrackId: 'track-1', ...props },
        global: { stubs: { ...stubs, AcademyStudyMode: StudyModeStub } },
      });
      await flushPromises();
      return hall;
    };

    const studying = await visit({ firstModuleId: 'mod-2' });
    expect(studying.getComponent(StudyModeStub).props('initialModuleId')).toBe('mod-2');
    // a tarefa com passo aberto não conclui, e quem está estudando vê o motivo
    apiMock.patch.mockRejectedValue(new Error('recusado'));
    studying.getComponent(StudyModeStub).vm.$emit('complete-module', 'mod-2');
    await flushPromises();
    expect(studying.getComponent(StudyModeStub).props('roomError')).toBeTruthy();
    studying.getComponent(StudyModeStub).vm.$emit('close');
    await flushPromises();
    expect(studying.findComponent(StudyModeStub).exists()).toBe(false);
    studying.unmount();

    const quiz = await visit({ firstTool: 'quiz' });
    expect(quiz.find('[aria-label="Fechar a folha"]').exists()).toBe(true);
    quiz.unmount();

    const gone = await visit({ firstModuleId: 'mod-9' }); // o módulo saiu da trilha
    expect(gone.findComponent(StudyModeStub).exists()).toBe(false);
    expect(gone.text()).toContain('Filosofia Grega');
    gone.unmount();
  });

  it('cobre Curadoria web, Deep Research com orçamento, Resumos/Analogias e Chat com o Tutor (Fatia 2)', async () => {
    const initial = makeTrack({
      privacy: {
        allowAi: true,
        shareBackground: true,
        shareStudyHistory: false,
        allowWebResearch: true,
        useMyNotes: false,
      },
    });
    const afterCuration = makeTrack({
      privacy: initial.privacy,
      modules: [
        {
          ...initial.modules[0]!,
          resources: [
            {
              id: 'res-1',
              title: 'Stanford Encyclopedia — Heraclitus',
              url: 'https://plato.stanford.edu/entries/heraclitus/',
              kind: 'docs',
              note: 'Curadoria automática verificada via busca web.',
              source: 'curation',
              addedAt: '2026-12-29T18:00:00Z',
            },
          ],
        },
        initial.modules[1]!,
      ],
      summary: { ...initial.summary, resourcesCount: 1 },
    });
    const afterDeepStart = makeTrack({
      ...afterCuration,
      deepResearch: {
        status: 'running',
        taskId: 'task-99',
        model: 'deep-research-pro',
        startedAt: '2026-12-29T18:05:00Z',
        completedAt: null,
        report: '',
        sources: [],
        error: null,
      },
    });
    const afterSummary = makeTrack({
      ...afterDeepStart,
      modules: [
        {
          ...afterDeepStart.modules[0]!,
          summaries: [
            {
              id: 'sum-1',
              depth: 'eli10',
              summary: 'Os filósofos da Jônia trocavam mitos por observação da natureza.',
              analogy: 'Como abrir o capô do carro para entender o motor em vez de achar que é mágica.',
              keyPoints: ['Origem em Mileto', 'Busca pela arché'],
              checkQuestion: 'Por que Mileto favoreceu o surgimento da filosofia?',
              source: 'ai',
              generatedAt: '2026-12-29T18:06:00Z',
            },
          ],
        },
        afterDeepStart.modules[1]!,
      ],
      summary: { ...afterDeepStart.summary, summariesCount: 1 },
    });

    apiMock.get.mockImplementation((url: string) => {
      if (url === '/academy/tracks') return Promise.resolve([initial]);
      if (url === '/academy/deep-research/status') return Promise.resolve(defaultDeepStatus);
      if (url === '/academy/tracks/track-1/chat') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    apiMock.post.mockImplementation((url: string) => {
      if (url === '/academy/tracks/track-1/modules/mod-1/curate') {
        return Promise.resolve({
          track: afterCuration,
          addedCount: 1,
          guideNote: 'Leia primeiro o verbete da Stanford Encyclopedia.',
          model: 'gemini-2.5-flash',
        });
      }
      if (url === '/academy/tracks/track-1/deep-research') {
        return Promise.resolve(afterDeepStart);
      }
      if (url === '/academy/tracks/track-1/modules/mod-1/summary') {
        return Promise.resolve({
          track: afterSummary,
          summary: afterSummary.modules[0]!.summaries[0]!,
          usedAi: true,
        });
      }
      if (url === '/academy/tracks/track-1/chat') {
        return Promise.resolve({
          userMessage: {
            id: 'm-1',
            trackId: 'track-1',
            moduleId: 'mod-1',
            role: 'user',
            content: 'O que é arché?',
            basis: [],
            followUpSuggestions: [],
            links: [],
            usedWeb: false,
            usedAi: false,
          },
          tutorMessage: {
            id: 'm-2',
            trackId: 'track-1',
            moduleId: 'mod-1',
            role: 'tutor',
            content: 'Arché é o princípio originário que sustenta o cosmos.',
            basis: ['trilha', 'modulo'],
            followUpSuggestions: ['Compare Tales e Heráclito'],
            links: [],
            usedWeb: false,
            usedAi: true,
          },
        });
      }
      return Promise.resolve({});
    });

    const hall = mount(AcademyHall, { global: { stubs } });
    try {
      await flushPromises();

      // 1. Aba Curadoria e Pesquisa
      const tabs = hall.findAll('[role="tab"]');
      await tabs.find((t) => t.text().includes('Pesquisa'))!.trigger('click');
      await flushPromises();
      await openButton(hall, 'Abrir pesquisa');

      expect(hall.text()).toContain('US$ 0,25');
      expect(hall.text()).toContain('US$ 1,50');

      const curateBtn = hall.findAll('button').find((b) => b.text().includes('Curar links gratuitos'));
      await curateBtn!.trigger('click');
      await flushPromises();

      expect(apiMock.post).toHaveBeenCalledWith('/academy/tracks/track-1/modules/mod-1/curate');
      expect(hall.text()).toContain('Stanford Encyclopedia — Heraclitus');

      const deepBtn = hall.findAll('button').find((b) => b.text().includes('Iniciar Pesquisa Profunda'));
      await deepBtn!.trigger('click');
      await flushPromises();

      expect(apiMock.post).toHaveBeenCalledWith('/academy/tracks/track-1/deep-research');
      expect(hall.text()).toContain('Pesquisa Profunda em andamento');

      // 2. Aba Resumos e Analogias
      await hall.get('[aria-label="Fechar a folha"]').trigger('click');
      await tabs.find((t) => t.text().includes('Resumos'))!.trigger('click');
      await flushPromises();
      await openButton(hall, 'Ler completo');

      const eli10Btn = hall
        .findAll('.academy-depth-bar button')
        .find((b) => b.text().includes('10 anos'));
      await eli10Btn!.trigger('click');
      const genBtn = hall
        .findAll('.academy-depth-bar button')
        .find((b) => b.text().includes('Gerar explicação'));
      await genBtn!.trigger('click');
      await flushPromises();

      expect(apiMock.post).toHaveBeenCalledWith('/academy/tracks/track-1/modules/mod-1/summary', {
        depth: 'eli10',
      });
      expect(hall.text()).toContain('abrir o capô do carro');
      expect(hall.text()).toContain('Por que Mileto favoreceu');

      // 3. Aba Chat com o Tutor
      await hall.get('[aria-label="Fechar a folha"]').trigger('click');
      await tabs.find((t) => t.text().includes('Tutor'))!.trigger('click');
      await flushPromises();
      await openButton(hall, 'Abrir conversa');

      expect(apiMock.get).toHaveBeenCalledWith('/academy/tracks/track-1/chat');
      const textarea = hall.get('.academy-chat-composer textarea');
      await textarea.setValue('O que é arché?');
      await hall.get('.academy-chat-composer').trigger('submit');
      await flushPromises();

      expect(apiMock.post).toHaveBeenCalledWith('/academy/tracks/track-1/chat', {
        question: 'O que é arché?',
        moduleId: 'mod-1',
        useWeb: false,
      });
      expect(hall.text()).toContain('princípio originário');
      expect(hall.text()).toContain('Compare Tales e Heráclito');
    } finally {
      hall.unmount();
    }
  });

  it('o endereço pedido por uma nota abre a trilha no módulo, de novo se ele for pedido de novo', async () => {
    const other = makeTrack({ id: 'track-2', title: 'Rust', modules: [] });
    const filed = makeTrack({ id: 'track-3', title: 'Arquivada', modules: [] });
    apiMock.get.mockImplementation(async (url: string) => {
      if (url === '/academy/tracks') return [other, makeTrack()];
      return url === '/academy/tracks/track-3' ? filed : [];
    });
    const target = { trackId: 'track-1', moduleId: 'mod-2' };
    const hall = mount(AcademyHall, { props: { target }, global: { stubs } });
    try {
      await flushPromises();
      const openModule = () => hall.get('.academy-sheet [aria-expanded="true"]').text();
      expect(openModule()).toContain('Tales, Anaximandro');

      await hall.get('[aria-label="Fechar a folha"]').trigger('click');
      expect(hall.find('.academy-sheet').exists()).toBe(false);
      await hall.setProps({ target: { ...target } });
      await flushPromises();
      expect(openModule()).toContain('Tales, Anaximandro');

      // a arquivada não vem na lista: é buscada sozinha
      await hall.setProps({ target: { trackId: 'track-3', moduleId: '' } });
      await flushPromises();
      expect(hall.get('.academy-desk').attributes('aria-label')).toBe('Trilha Arquivada');
    } finally {
      hall.unmount();
    }
  });
});
