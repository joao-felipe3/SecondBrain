// Nivelamento dinâmico de Flow e correção "foi fácil / foi difícil" (Fase 16, itens 18 e 21).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
    remove: () => http.remove(path),
  }),
}));

const openWhy = vi.hoisted(() => vi.fn());
const suggestionOn = vi.hoisted(() => ({ value: true }));
vi.mock('~/composables/useSuggestions', () => ({
  useSuggestions: () => ({ isOn: () => suggestionOn.value }),
  openWhy,
}));

import FlowFeedbackBar from '~/features/mirror/components/FlowFeedbackBar.vue';
import FlowLevelingPanel from '~/features/mirror/components/FlowLevelingPanel.vue';
import {
  dailyGoalText,
  difficultyBandText,
  type FlowLevelingView,
} from '~/features/mirror/utils/flowLeveling';

const ok = (data: unknown) => Promise.resolve({ data, error: null });

const sampleView = (extra: Partial<FlowLevelingView> = {}): FlowLevelingView => ({
  version: 1,
  enabled: true,
  zone: 'anxious',
  score: 0.62,
  signalCount: 6,
  minSignals: 5,
  dailyGoalFactor: 0.85,
  recommendedDifficulty: { min: 1, max: 2 },
  summary: 'Ritmo puxado demais (risco de sobrecarga).',
  advice: 'Sugestão: aliviar ~15% da meta hoje, priorizar missões Nv. 1 a 2.',
  whyDetail: 'Ritmo puxado demais. Sinais: 3 tarefas marcadas como “foi difícil”.',
  signals: [
    { source: 'feedback', effect: 'harder', label: '3 tarefas marcadas como “foi difícil”' },
    { source: 'rpe', effect: 'harder', label: '2 missões recentes com esforço alto (RPE ≥ 8)' },
  ],
  counts: { easy: 0, right: 1, hard: 3, totalFeedback: 4, rpeSamples: 2, frictionSamples: 0 },
  difficultyNote: 'Tarefas Nv. 3 pesaram bastante (3 de 3): vale quebrar em passos menores.',
  recentFeedback: [
    {
      taskId: '64b000000000000000000001',
      taskName: 'Revisar arquitetura',
      verdict: 'hard',
      difficulty: 3,
      day: '2026-12-28',
    },
  ],
  ...extra,
});

beforeEach(() => {
  setActivePinia(createPinia());
  suggestionOn.value = true;
  openWhy.mockReset();
  for (const mock of Object.values(http)) mock.mockReset();
});

describe('FlowFeedbackBar e FlowLevelingPanel (Fase 16, itens 18 e 21)', () => {
  it('formata faixa de dificuldade e ajuste de meta diária', () => {
    expect(difficultyBandText({ min: 2, max: 3 })).toBe('Nv. 2 a 3');
    expect(difficultyBandText({ min: 3, max: 3 })).toBe('Nv. 3');
    expect(dailyGoalText(1.1)).toBe('+10%');
    expect(dailyGoalText(0.85)).toBe('-15%');
    expect(dailyGoalText(1)).toBe('Normal');
  });

  it('FlowFeedbackBar envia "Foi difícil", confirma e abre auditoria com os sinais', async () => {
    http.post.mockResolvedValue(ok(sampleView()));
    const wrapper = mount(FlowFeedbackBar, {
      props: { taskId: '64b000000000000000000001', difficulty: 3 },
    });
    const hardBtn = wrapper.findAll('button').find((b) => b.text() === 'Foi difícil')!;
    await hardBtn.trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/mirror/flow/feedback', {
      taskId: '64b000000000000000000001',
      verdict: 'hard',
      difficulty: 3,
    });
    expect(wrapper.text()).toContain('Calibrado como “Foi difícil”');
    const whyBtn = wrapper.findAll('button').find((b) => b.text().includes('Por que perguntar'))!;
    await whyBtn.trigger('click');
    expect(openWhy).toHaveBeenCalledWith('flow-leveling', expect.stringContaining('foi difícil'));
  });

  it('FlowLevelingPanel mostra sinais de auditoria, permite corrigir veredito recente e zerar calibração', async () => {
    http.get.mockResolvedValue(ok(sampleView()));
    const wrapper = mount(FlowLevelingPanel);
    await flushPromises();
    expect(wrapper.text()).toContain('Puxado demais');
    expect(wrapper.text()).toContain('Nv. 1 a 2');
    expect(wrapper.text()).toContain('-15%');
    expect(wrapper.text()).toContain('3 tarefas marcadas como “foi difícil”');
    expect(wrapper.text()).toContain('Revisar arquitetura');

    // corrigir uma resposta recente para "Na medida"
    http.post.mockResolvedValue(ok(sampleView({ zone: 'flow', dailyGoalFactor: 1 })));
    const rightBtn = wrapper.findAll('button').find((b) => b.text() === 'Na medida')!;
    await rightBtn.trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/mirror/flow/feedback', {
      taskId: '64b000000000000000000001',
      verdict: 'right',
      difficulty: 3,
    });
    expect(wrapper.text()).toContain('Na zona de Flow');

    // zerar pede confirmação inline antes de chamar DELETE
    const resetTrigger = wrapper.findAll('button').find((b) => b.text() === 'Zerar calibração')!;
    await resetTrigger.trigger('click');
    expect(http.remove).not.toHaveBeenCalled();

    http.remove.mockResolvedValue(
      ok(
        sampleView({
          zone: 'learning',
          signalCount: 0,
          signals: [],
          recentFeedback: [],
          counts: { easy: 0, right: 0, hard: 0, totalFeedback: 0, rpeSamples: 0, frictionSamples: 0 },
        }),
      ),
    );
    const confirmReset = wrapper.findAll('button').find((b) => b.text() === 'Zerar')!;
    await confirmReset.trigger('click');
    await flushPromises();
    expect(http.remove).toHaveBeenCalledWith('/mirror/flow/feedback');
    expect(wrapper.text()).toContain('Calibração zerada');
  });
});
