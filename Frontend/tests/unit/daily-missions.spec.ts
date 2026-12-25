import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { useDailyMissions } from '~/features/hall/composables/useDailyMissions';
import { useTaskStore } from '~/stores/task';

vi.mock('~/composables/audio/useGuildAudio', () => ({
  useGuildAudio: () => ({ playPaperFlipSound: vi.fn() }),
}));

beforeEach(() => {
  setActivePinia(createPinia());
  clearNotices();
});

describe('Missões do dia do saguão', () => {
  it('marcar uma missão com passo aberto no checklist diz por que ela não foi concluída', async () => {
    const store = useTaskStore();
    store.tasks = [
      { _id: 't1', name: 'Relatório', status: 'todo', checklist: [{ item: 'x', completed: false }] },
    ] as any;
    const { missions, toggleMission } = useDailyMissions();
    await toggleMission(missions.value[0]!);
    expect(store.tasks[0]!.isConcluded).toBeFalsy();
    expect(useNotices().notices.value.at(-1)!.text).toContain('Checklist incompleto: 0/1');
  });
});
