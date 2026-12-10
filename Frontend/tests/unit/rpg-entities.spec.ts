import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import TaskRpgBadge from '~/features/rpg/components/TaskRpgBadge.vue';
import { resetRpgEntitiesState, useRpgEntities } from '~/composables/useRpgEntities';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

beforeEach(() => {
  setActivePinia(createPinia());
  resetRpgEntitiesState();
  http.get.mockReset();
  http.post.mockReset();
});

describe('TaskRpgBadge & useRpgEntities (Fase 10, Fatia 2)', () => {
  it('shows "Mago conjurando o portal" while job is queued or running', () => {
    useRpgEntities().jobs.value = [
      { taskId: 't1', status: 'running', attempts: 0, lastError: null },
    ];
    const w = mount(TaskRpgBadge, { props: { taskId: 't1', kind: 'quest' } });
    expect(w.text()).toContain('Mago conjurando o portal');
  });

  it('displays narrativeTitle, Boss Gate reasons, and allows AI conjuring when procedural', async () => {
    useRpgEntities().entities.value = [
      {
        taskId: 't2',
        projectId: 'p1',
        kind: 'boss',
        narrativeTitle: 'O Cerco da Gramática',
        monsterName: 'Dragão',
        monsterType: 'boss',
        flavorText: 'Prepare suas sessões.',
        maxHp: 300,
        currentHp: 300,
        status: 'active',
        generationSource: 'procedural',
        gateStatus: {
          unlocked: false,
          reasons: ['Concluir 2 sessão(ões) de foco na missão (0/2)'],
          progress: { sessions: 0, drills: 0, durability: 100 },
        },
      },
    ];
    http.post.mockResolvedValue({ taskId: 't2', status: 'queued', attempts: 0, lastError: null });

    const w = mount(TaskRpgBadge, { props: { taskId: 't2', kind: 'quest' } });
    expect(w.text()).toContain('O Cerco da Gramática');
    expect(w.text()).toContain('Chefe de Fase');
    expect(w.text()).toContain('Portão do Chefe trancado na arena');
    expect(w.text()).toContain('Concluir 2 sessão(ões)');

    await w.find('.conjure-btn').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/rpg\/entities\/.*\/t2\/conjure$/), {});
    expect(w.text()).toContain('Mago conjurando o portal');
  });

  it('hides completely for Upkeep tasks', () => {
    useRpgEntities().jobs.value = [
      { taskId: 'u1', status: 'queued', attempts: 0, lastError: null },
    ];
    const w = mount(TaskRpgBadge, { props: { taskId: 'u1', kind: 'upkeep' } });
    expect(w.find('.rpg-badge').exists()).toBe(false);
  });
});
