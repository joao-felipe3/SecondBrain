import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ref } from 'vue';
import KanbanCardAccents from '~/features/tasks/components/kanban/KanbanCardAccents.vue';
import LearnedPreferencesCard from '~/features/settings/components/LearnedPreferencesCard.vue';
import { applyLearnedMultiplier, classifyTaskFlow } from '~/features/tasks/composables/useFlowHints';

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

describe('Fase 12 Fatia 3: Flow e preferências aprendidas', () => {
  beforeEach(() => {
    apiMocks.get.mockReset();
    apiMocks.post.mockReset();
    apiMocks.remove.mockReset();
    apiMocks.updateSettings.mockReset();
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
