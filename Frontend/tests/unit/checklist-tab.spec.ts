import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ChecklistTab from '~/features/tasks/components/tabs/ChecklistTab.vue';
import { useTaskStore } from '~/stores/task';

const stubs = {
  'v-progress-linear': true,
  'v-checkbox': true,
  'v-col': true,
  'v-text-field': true,
  'v-row': true,
};

describe('ChecklistTab: adicionar item', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('numa tarefa ainda sem id, o item entra no rascunho sem chamar a API', async () => {
    const store = useTaskStore();
    const spy = vi.spyOn(store, 'updateTask').mockResolvedValue(null as any);
    const task = { title: 'nova' } as any;
    const w = mount(ChecklistTab, { props: { task }, global: { stubs } });
    await w.find('.quick-add-row button').trigger('click');
    expect(task.checklist).toEqual([{ item: 'Novo item', completed: false }]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('numa tarefa salva, grava o checklist', async () => {
    const store = useTaskStore();
    const spy = vi.spyOn(store, 'updateTask').mockResolvedValue(null as any);
    const task = { _id: 't1', checklist: [] } as any;
    const w = mount(ChecklistTab, { props: { task }, global: { stubs } });
    await w.find('.quick-add-row button').trigger('click');
    expect(spy).toHaveBeenCalledWith('t1', { checklist: [{ item: 'Novo item', completed: false }] });
  });
});
