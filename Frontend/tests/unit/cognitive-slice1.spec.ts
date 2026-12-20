import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import {
  computeZeigarnikItems,
  groupTasksByProjectChunks,
} from '~/features/tasks/composables/useCognitiveSummary';
import CognitiveNextStepBar from '~/features/tasks/components/kanban/CognitiveNextStepBar.vue';
import CognitiveSettingsSection from '~/features/settings/components/CognitiveSettingsSection.vue';
import { DEFAULT_SETTINGS } from '~/composables/useSettings';

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    post: vi.fn().mockResolvedValue({ data: null, error: null }),
  }),
}));

describe('Fase 12 Fatia 1 — Arquitetura Cognitiva (Frontend)', () => {
  it('calcula Zeigarnik e Próximo Passo priorizando em andamento e adiadas', () => {
    const items = computeZeigarnikItems([
      { _id: '1', name: 'Aberta simples', status: 'todo', priority: 1, isConcluded: false } as any,
      {
        _id: '2',
        name: 'Adiada 2x',
        status: 'todo',
        priority: 2,
        postponeCount: 2,
        isConcluded: false,
      } as any,
      { _id: '3', name: 'Em andamento', status: 'doing', priority: 3, isConcluded: false } as any,
    ]);

    expect(items[0]?.taskId).toBe('3');
    expect(items[0]?.reason).toBe('Em andamento');
    expect(items[1]?.taskId).toBe('2');
    expect(items[1]?.reason).toBe('Adiada 2x');
  });

  it('agrupa projetos grandes (> threshold) em chunks progressivos por onda/WBS', () => {
    const tasks = Array.from({ length: 8 }, (_, idx) => ({
      _id: `t-${idx}`,
      name: `Task ${idx}`,
      status: 'todo',
      project: 'p1',
      waveId: idx < 4 ? 'w1' : 'w2',
      isConcluded: false,
    })) as any[];

    const groups = groupTasksByProjectChunks(tasks, [{ _id: 'p1', name: 'Grimório' }], 7);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.totalTasks).toBe(8);
    expect(groups[0]?.chunks).toHaveLength(2);
  });

  it('CognitiveNextStepBar exibe próximo passo, pendências, chunks e emite ações', async () => {
    const sampleTask = { _id: 't1', name: 'Finalizar módulo', status: 'doing' } as any;
    const nextStep = {
      taskId: 't1',
      name: 'Finalizar módulo',
      status: 'doing',
      priority: 3,
      postponeCount: 0,
      reason: 'Em andamento',
      urgencyScore: 60,
      task: sampleTask,
    };

    const wrapper = mount(CognitiveNextStepBar, {
      props: {
        nextStep,
        zeigarnikItems: [nextStep],
        projectChunks: [
          {
            projectId: 'p1',
            projectName: 'Projeto A',
            totalTasks: 9,
            chunks: [{ chunkKey: 'w1', label: 'Etapa w1', taskIds: ['t1'], count: 4 }],
          },
        ],
        activeChunkKey: null,
        dismissed: false,
      },
    });

    expect(wrapper.text()).toContain('Próximo Passo');
    expect(wrapper.text()).toContain('Em Aberto (Zeigarnik)');
    expect(wrapper.text()).toContain('Etapa w1 (4)');

    await wrapper.find('.cog-btn--primary').trigger('click');
    expect(wrapper.emitted('open-task')?.[0]).toEqual([sampleTask]);

    await wrapper.find('.cog-actions .cog-btn:not(.cog-btn--primary)').trigger('click');
    expect(wrapper.emitted('dismiss')?.[0]).toEqual(['next-step-bar']);
  });

  it('CognitiveSettingsSection emite alterações de autonomia e módulos', async () => {
    const wrapper = mount(CognitiveSettingsSection, {
      props: {
        visibleLimit: DEFAULT_SETTINGS.cognitiveVisibleLimit,
        chunkingThreshold: DEFAULT_SETTINGS.chunkingThreshold,
        defaultTasksView: DEFAULT_SETTINGS.defaultTasksView,
        microCelebrationEnabled: DEFAULT_SETTINGS.microCelebrationEnabled,
        enabledModules: DEFAULT_SETTINGS.enabledModules,
      },
      global: {
        stubs: {
          'v-slider': true,
          'v-checkbox': true,
        },
      },
    });

    const buttons = wrapper.findAll('.cog-view-btn');
    await buttons[1]!.trigger('click');
    expect(wrapper.emitted('update:defaultTasksView')?.[0]).toEqual(['day']);
  });
});
