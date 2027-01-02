import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFocusMode } from '~/composables/ui/useFocusMode';
import type { StudyTrack } from '~/features/academy/academy.types';
import AcademyStudyMode from '~/features/academy/components/AcademyStudyMode.vue';

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => apiMock,
}));

function makeTrack(): StudyTrack {
  return {
    id: 'track-1',
    title: 'Rust na Prática',
    topic: 'Rust',
    goal: 'Escrever um CLI',
    currentBackground: '',
    weeklyHours: 5,
    projectId: 'proj-1',
    status: 'active',
    tutor: { name: 'Arquimedes', tone: 'practical', complexity: 'intermediate' },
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
        title: 'Ownership e Borrow Checker',
        summary: 'Entender posse única e empréstimos.',
        kind: 'core',
        estimatedMinutes: 30,
        status: 'in_progress',
        objectives: ['Explicar move vs borrow'],
        resources: [
          {
            id: 'res-1',
            title: 'The Rust Book',
            url: 'https://doc.rust-lang.org/book/',
            kind: 'docs',
            note: '',
            source: 'curation',
            addedAt: '2026-12-29T12:00:00Z',
          },
        ],
        summaries: [
          {
            id: 'sum-1',
            depth: 'practical',
            summary: 'Cada valor em Rust tem exatamente um dono por vez.',
            analogy: 'Como uma chave única de armário.',
            keyPoints: ['Um único dono', 'Borrow imutável ou mutável'],
            checkQuestion: 'Por que Rust evita duas referências mutáveis simultâneas?',
            source: 'ai',
            generatedAt: '2026-12-29T12:00:00Z',
          },
        ],
        quickNotes: 'Nota inicial do módulo',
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
      resourcesCount: 1,
      summariesCount: 1,
    },
  };
}

describe('Academia — Modo de Estudo Minimalista e Coping (Fatia 4)', () => {
  beforeEach(() => {
    apiMock.get.mockReset();
    apiMock.post.mockReset();
    apiMock.patch.mockReset();
    apiMock.remove.mockReset();
    useFocusMode().exit();
  });

  it('ativa o modo foco global, salva notas, registra sessão com RPE e exibe intervenção de coping', async () => {
    const initialState = {
      trackId: 'track-1',
      moduleId: 'mod-1',
      quickNotes: 'Nota inicial do módulo',
      sessions: [],
      totalLoggedMinutes: 40,
      averageRpe: 8.5,
      diagnostics: {
        blocked: true,
        severity: 'high' as const,
        signals: [
          {
            code: 'excessive-time' as const,
            label: 'Tempo acima da estimativa',
            detail: '40 min acumulados (+33% sobre 30 min).',
          },
        ],
        summary: 'Detectamos sinais claros de fadiga ou bloqueio.',
        recommendedKind: 'active-break' as const,
      },
    };

    apiMock.get.mockResolvedValue(initialState);
    apiMock.patch.mockResolvedValue({ quickNotes: 'Anotação atualizada no foco' });
    apiMock.post.mockImplementation((url: string) => {
      if (url.endsWith('/sessions')) {
        return Promise.resolve({
          session: {
            id: 's-1',
            trackId: 'track-1',
            moduleId: 'mod-1',
            moduleTitle: 'Ownership e Borrow Checker',
            startedAt: '2026-12-29T22:00:00Z',
            endedAt: '2026-12-29T22:25:00Z',
            durationMinutes: 25,
            pomodorosCompleted: 1,
            rpe: 8,
            stuckSignal: true,
            notes: 'Anotação atualizada no foco',
            copingUsed: 'none',
          },
          state: { ...initialState, totalLoggedMinutes: 65 },
        });
      }
      if (url.endsWith('/coping')) {
        return Promise.resolve({
          usedAi: true,
          intervention: {
            kind: 'micro-exercise',
            title: 'Micro-exercício de 2 min em Ownership',
            durationMinutes: 2,
            intro: 'Comece por um único exemplo de move.',
            steps: ['Crie uma String', 'Passe para outra variável e observe o compilador'],
            workedExample: 'let s1 = String::from("oi"); let s2 = s1;',
            checkPrompt: 'O que acontece ao imprimir s1?',
            source: 'ai',
          },
        });
      }
      return Promise.resolve({});
    });

    const wrapper = mount(AcademyStudyMode, {
      props: { track: makeTrack(), initialModuleId: 'mod-1' },
    });

    try {
      await flushPromises();
      expect(useFocusMode().isFocusMode.value).toBe(true);
      // a tela do relógio não pode abrir por cima do estudo
      expect(useFocusMode().hasOwnScreen.value).toBe(true);
      expect(wrapper.text()).toContain('Cada valor em Rust tem exatamente um dono');
      expect(wrapper.text()).toContain('Tempo acima da estimativa');

      // Salva notas rápidas
      await wrapper.get('.academy-notes-area').setValue('Anotação atualizada no foco');
      await wrapper
        .findAll('button')
        .find((b) => b.text().includes('Salvar notas'))!
        .trigger('click');
      await flushPromises();
      expect(apiMock.patch).toHaveBeenCalledWith('/academy/tracks/track-1/modules/mod-1/notes', {
        notes: 'Anotação atualizada no foco',
      });

      // Pede micro-exercício de 2 min
      await wrapper
        .findAll('.academy-coping-btn')
        .find((b) => b.text().includes('Micro-exercício'))!
        .trigger('click');
      await flushPromises();
      expect(apiMock.post).toHaveBeenCalledWith(
        '/academy/tracks/track-1/modules/mod-1/coping',
        expect.objectContaining({ kind: 'micro-exercise' }),
      );
      expect(wrapper.text()).toContain('Micro-exercício de 2 min em Ownership');

      // Registra sessão de estudo
      await wrapper.get('.academy-session-form').trigger('submit');
      await flushPromises();
      expect(apiMock.post).toHaveBeenCalledWith(
        '/academy/tracks/track-1/modules/mod-1/sessions',
        expect.objectContaining({ durationMinutes: 25, copingUsed: 'micro-exercise' }),
      );
    } finally {
      wrapper.unmount();
    }

    expect(useFocusMode().isFocusMode.value).toBe(false);
  });

  const loaded = {
    trackId: 'track-1',
    moduleId: 'mod-1',
    quickNotes: 'Nota inicial do módulo',
    sessions: [],
    totalLoggedMinutes: 0,
    averageRpe: null,
    diagnostics: {
      blocked: false,
      severity: 'none' as const,
      signals: [],
      summary: '',
      recommendedKind: 'micro-exercise' as const,
    },
  };
  const url = '/academy/tracks/track-1/modules/mod-1/notes';
  const mountMode = () =>
    mount(AcademyStudyMode, { props: { track: makeTrack(), initialModuleId: 'mod-1' } });

  it('grava as notas sozinho ao parar de digitar e ao sair sem tocar em salvar', async () => {
    vi.useFakeTimers();
    apiMock.get.mockResolvedValue(loaded);
    apiMock.patch.mockImplementation((_url: string, body: { notes: string }) =>
      Promise.resolve({ quickNotes: body.notes }),
    );
    const wrapper = mountMode();
    try {
      await flushPromises();
      const notes = wrapper.get('.academy-notes-area');
      await notes.setValue('parou de digitar');
      await vi.advanceTimersByTimeAsync(1500);
      expect(apiMock.patch).toHaveBeenLastCalledWith(url, { notes: 'parou de digitar' });

      await notes.setValue('saiu na hora');
      wrapper.unmount();
      await flushPromises();
      expect(apiMock.patch).toHaveBeenLastCalledWith(url, { notes: 'saiu na hora' });
      expect(apiMock.patch).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('não grava por cima das notas quando elas não puderam ser carregadas', async () => {
    apiMock.get.mockRejectedValue(new Error('sem rede'));
    apiMock.post.mockRejectedValue(new Error('sem rede'));
    const wrapper = mountMode();
    await flushPromises();
    expect(wrapper.get('.academy-notes-area').attributes('disabled')).toBeDefined();
    await wrapper.get('.academy-session-form').trigger('submit');
    await flushPromises();
    expect(apiMock.post.mock.calls[0]![1].notes).toBeUndefined();
    wrapper.unmount();
    expect(apiMock.patch).not.toHaveBeenCalled();
  });
});
