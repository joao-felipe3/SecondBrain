import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ChecklistTab from '~/features/tasks/components/tabs/ChecklistTab.vue';
import { useTaskStore } from '~/stores/task';
import { draftOwner } from '../mocks/taskDraft';

const audio = vi.hoisted(() => ({ playQuillScratchSound: vi.fn() }));
const notify = vi.hoisted(() => vi.fn());
vi.mock('~/composables/audio/useGuildAudio', () => ({ useGuildAudio: () => audio }));
vi.mock('~/composables/ui/useNotice', () => ({ notify }));

const stubs = {
  'v-progress-linear': true,
  'v-checkbox': true,
  'v-col': true,
  'v-text-field': true,
  'v-row': true,
};

const open = (draft: any, extra: object = {}) => {
  const { task, provide } = draftOwner(draft);
  return mount(ChecklistTab, { props: { task }, global: { provide, stubs: { ...stubs, ...extra } } });
};

describe('ChecklistTab: adicionar item', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('numa tarefa ainda sem id, o item entra no rascunho sem chamar a API', async () => {
    const store = useTaskStore();
    const spy = vi.spyOn(store, 'updateTask').mockResolvedValue(null as any);
    const task = { title: 'nova' } as any;
    const w = open(task);
    await w.find('.quick-add-row button').trigger('click');
    expect(task.checklist).toEqual([{ item: 'Novo item', completed: false }]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('numa tarefa salva, grava o checklist', async () => {
    const store = useTaskStore();
    const spy = vi.spyOn(store, 'updateTask').mockResolvedValue(null as any);
    const task = { _id: 't1', checklist: [] } as any;
    const w = open(task);
    await w.find('.quick-add-row button').trigger('click');
    expect(spy).toHaveBeenCalledWith('t1', { checklist: [{ item: 'Novo item', completed: false }] });
  });
});

describe('ChecklistTab: marcar um passo', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    audio.playQuillScratchSound.mockReset();
    notify.mockReset();
  });

  const mountWith = (checklist: any[]) => {
    const task = { _id: 't1', checklist } as any;
    const slot = { template: '<div><slot /></div>' };
    const Check = { name: 'CheckStub', emits: ['update:modelValue'], template: '<i />' };
    const w = open(task, { 'v-row': slot, 'v-col': slot, 'v-checkbox': Check });
    const mark = async (done: boolean) => {
      w.findComponent({ name: 'CheckStub' }).vm.$emit('update:modelValue', done);
      await flushPromises();
    };
    return { task, mark, w };
  };

  it('a pena risca quando o servidor aceita, e só ao marcar', async () => {
    vi.spyOn(useTaskStore(), 'updateMicroTaskChecklistItem').mockResolvedValue({} as any);
    const { task, mark } = mountWith([{ item: 'Ler', completed: false }]);
    await mark(true);
    expect(task.checklist[0].completed).toBe(true);
    expect(audio.playQuillScratchSound).toHaveBeenCalledTimes(1);
    audio.playQuillScratchSound.mockReset();
    await mark(false);
    expect(audio.playQuillScratchSound).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('mostra quando o passo foi marcado; sem a hora guardada, só "Completo"', () => {
    const at = new Date(2026, 11, 25, 14, 30).toISOString();
    const { w } = mountWith([
      { item: 'Ler', completed: true, completedAt: at },
      { item: 'Antigo', completed: true },
      { item: 'Resumir', completed: false },
    ]);
    expect(w.findAll('.item-timestamp').map((el) => el.text())).toEqual([
      'Completo em 25/12/2026 14:30',
      'Completo',
    ]);
  });

  it.each([
    ['um passo', { item: 'Ler', completed: false }, 'updateMicroTaskChecklistItem'],
    ['um passo antigo, só texto', 'Ler', 'updateMicroTaskChecklistFull'],
  ] as const)('%s recusado volta a ser como era e avisa', async (_what, step, call) => {
    vi.spyOn(useTaskStore(), call).mockResolvedValue(null as any);
    const { task, mark } = mountWith([structuredClone(step)]);
    await mark(true);
    expect(task.checklist[0]).toEqual(step);
    expect(audio.playQuillScratchSound).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('marcar o passo'), 'error');
  });
});
