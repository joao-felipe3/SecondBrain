import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ref } from 'vue';
import MicroCelebrationToast from '~/components/shared/MicroCelebrationToast.vue';
import KanbanCardAccents from '~/features/tasks/components/kanban/KanbanCardAccents.vue';
import DayInsightsDrawer from '~/features/day/components/DayInsightsDrawer.vue';
import LearnedPreferencesCard from '~/features/settings/components/LearnedPreferencesCard.vue';
import { evaluateVariableBonus, useMicroCelebration } from '~/composables/ui/useMicroCelebration';
import { applyLearnedMultiplier, classifyTaskFlow } from '~/features/tasks/composables/useFlowHints';
import { DEFAULT_SETTINGS } from '~/composables/useSettings';

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  remove: vi.fn(),
  updateSettings: vi.fn(),
  fetchSettings: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    get: apiMocks.get,
    post: apiMocks.post,
    remove: apiMocks.remove,
  }),
}));

vi.mock('~/composables/useSettings', async () => {
  const actual = await vi.importActual<typeof import('~/composables/useSettings')>(
    '~/composables/useSettings',
  );
  return {
    ...actual,
    useSettings: () => ({
      effective: ref({
        ...actual.DEFAULT_SETTINGS,
        microCelebrationEnabled: true,
        variableRewardsTier: 'high' as const,
        soundEnabled: false,
      }),
      updateSettings: apiMocks.updateSettings,
      fetchSettings: apiMocks.fetchSettings,
    }),
  };
});

describe('Fase 12 Fatia 3: Micro-celebração, Flow, Diário e Relatório de Viés', () => {
  beforeEach(() => {
    apiMocks.get.mockReset();
    apiMocks.post.mockReset();
    apiMocks.remove.mockReset();
    apiMocks.updateSettings.mockReset();
    useMicroCelebration().clearCelebration();
  });

  it('useMicroCelebration + MicroCelebrationToast exibem conquista, bônus determinístico e permitem silenciar', async () => {
    expect(evaluateVariableBonus('t1', 'off', true)).toBeNull();
    expect(evaluateVariableBonus('t1', 'high', false)).toBeNull();

    const w = mount(MicroCelebrationToast);
    useMicroCelebration().triggerTaskCelebration({ _id: 't-abc', name: 'Fechar módulo' });
    await flushPromises();

    expect(w.find('.mcel-toast').exists()).toBe(true);
    expect(w.text()).toContain('Fechar módulo');

    await w.find('.mcel-mute').trigger('click');
    expect(apiMocks.updateSettings).toHaveBeenCalledWith(expect.any(String), {
      microCelebrationEnabled: false,
    });
    expect(w.find('.mcel-toast').exists()).toBe(false);
  });

  it('classifyTaskFlow, applyLearnedMultiplier e KanbanCardAccents exibem selos Decompor/Batch', () => {
    const anxious = classifyTaskFlow({ _id: '1', difficult: 5, pomodorosPlanned: 4 });
    expect(anxious?.kind).toBe('anxious');
    expect(anxious?.shortLabel).toBe('Decompor');

    const bored = classifyTaskFlow({ _id: '2', difficult: 1, pertExpectedMinutes: 10 });
    expect(bored?.kind).toBe('bored');
    expect(bored?.shortLabel).toBe('Batch');

    const mult = applyLearnedMultiplier(2, ['Escrita'], { escrita: 1.5 });
    expect(mult).toEqual({ matchedTag: 'escrita', multiplier: 1.5, suggestedPomodoros: 3 });

    const card = mount(KanbanCardAccents, {
      props: { task: { _id: '1', difficult: 5, pomodorosPlanned: 4 }, column: 'todo' },
    });
    expect(card.find('.accent-flow').text()).toBe('Decompor');
  });

  it('DayInsightsDrawer carrega timeline, viés, aplica multiplicador e reseta padrões', async () => {
    apiMocks.get.mockImplementation((path: string) => {
      if (path.includes('/timeline')) {
        return Promise.resolve({
          progressSummary: {
            currentStreakDays: 4,
            bestStreakDays: 7,
            completedLast7Days: 5,
            advancingProjects: [{ projectId: 'p1', projectName: 'Chinês', completedCount: 3 }],
          },
          timeline: [
            {
              id: 'task:1',
              kind: 'task-victory',
              title: 'Vogais simples',
              subtitle: 'Chinês',
              occurredAt: '2026-12-18T12:00:00.000Z',
            },
          ],
        });
      }
      if (path.includes('/estimation-bias')) {
        return Promise.resolve({
          minSamples: 3,
          categories: [
            {
              tag: 'escrita',
              sampleSize: 3,
              avgEstimatedMinutes: 25,
              avgActualMinutes: 35,
              suggestedMultiplier: 1.4,
              label: '×1.4',
              appliedMultiplier: null,
            },
          ],
          learnedPreferences: DEFAULT_SETTINGS.learnedPreferences,
        });
      }
      return Promise.resolve({ anxious: [], bored: [] });
    });
    apiMocks.post.mockResolvedValue({
      tagMultipliers: { escrita: 1.4 },
      peakHour: 10,
      preferredFocusMinutes: 30,
      updatedAt: 'now',
    });
    apiMocks.remove.mockResolvedValue({
      tagMultipliers: {},
      peakHour: null,
      preferredFocusMinutes: null,
      updatedAt: null,
    });

    const w = mount(DayInsightsDrawer, {
      props: { open: false },
      global: {
        stubs: {
          teleport: true,
          TrainingLog: true,
          NuxtLink: { template: '<a :href="to" @click.prevent><slot /></a>', props: ['to'] },
        },
      },
    });
    await w.setProps({ open: true });
    await flushPromises();

    // abre nas sessões (Fase 15B); o progresso é a segunda aba
    expect(w.findComponent({ name: 'TrainingLog' }).exists()).toBe(true);
    await w
      .findAll('.did-tab')
      .find((b) => b.text().includes('Progresso'))!
      .trigger('click');
    expect(w.text()).toContain('4d');
    expect(w.text()).toContain('Vogais simples');
    // daqui se chega à tela Evolução (Fase 17), e a gaveta fecha
    await w.find('a[href="/evolution"]').trigger('click');
    expect(w.emitted('close')).toHaveLength(1);

    const biasTab = w.findAll('.did-tab').find((b) => b.text().includes('Viés'))!;
    await biasTab.trigger('click');
    expect(w.text()).toContain('#escrita · ×1.4');

    const applyBtn = w.findAll('.did-btn').find((b) => b.text().includes('Aplicar'))!;
    await applyBtn.trigger('click');
    await flushPromises();
    expect(apiMocks.post).toHaveBeenCalled();

    const resetBtn = w.findAll('.did-btn').find((b) => b.text().includes('Resetar'))!;
    await resetBtn.trigger('click');
    await flushPromises();
    expect(apiMocks.remove).toHaveBeenCalled();
  });

  it('LearnedPreferencesCard exibe multiplicadores e emite reset', async () => {
    apiMocks.remove.mockResolvedValue({
      tagMultipliers: {},
      peakHour: null,
      preferredFocusMinutes: null,
      updatedAt: null,
    });
    const w = mount(LearnedPreferencesCard, {
      props: {
        modelValue: {
          tagMultipliers: { escrita: 1.4 },
          peakHour: 9,
          preferredFocusMinutes: 30,
          updatedAt: '2026-12-18',
        },
      },
    });
    expect(w.text()).toContain('#escrita ×1.4');
    await w.find('.lp-btn--danger').trigger('click');
    await flushPromises();
    expect(w.emitted('update:modelValue')?.[0]).toEqual([
      { tagMultipliers: {}, peakHour: null, preferredFocusMinutes: null, updatedAt: null },
    ]);
  });
});
