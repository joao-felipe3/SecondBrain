// Fase 17B, item 5: tarefa sem prazo e repetição comum, sem virar hábito.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), notify: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => api.get(path),
    post: (body: unknown) => api.post(path, body),
    patch: (body: unknown) => api.patch(path, body),
  }),
}));
vi.mock('~/stores/player', () => ({ usePlayerStore: () => ({ refreshSoon: vi.fn() }) }));
vi.mock('~/composables/ui/useNotice', async (original) => ({
  ...(await original<object>()),
  notify: api.notify,
}));

import PhoneTaskForm from '~/features/tasks/components/phone/PhoneTaskForm.vue';
import RepeatDays from '~/features/tasks/components/forms/RepeatDays.vue';
import { repeatLabel, shortRepeatLabel } from '~/composables/utils/repeat';
import { useTaskStore } from '~/stores/task';
import { draftOwner } from '../mocks/taskDraft';

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: [], error: null });
});

const form = (task: Record<string, unknown>) => {
  const edited = reactive({ name: 'Ler', project: 'TCC', pomodorosPlanned: 1, ...task }) as any;
  const { task: shown, provide } = draftOwner(edited);
  const wrapper = mount(PhoneTaskForm, {
    props: { task: shown, projects: [{ _id: 'p', name: 'TCC' }], create: true },
    global: {
      provide,
      stubs: { TaskFormTemplates: true, TaskFormKit: true, HabitRuleFields: true },
    },
  });
  const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text);
  return { task: edited, wrapper, button };
};

describe('sem prazo, na ficha', () => {
  it('dá para salvar sem prazo e tirar o que já havia', async () => {
    const { task, wrapper, button } = form({ deadline: '2027-01-10T15:00:00.000Z' });
    await button('Deixar sem prazo')!.trigger('click');
    expect(task.deadline).toBeNull();
    expect(wrapper.text()).toContain('Sem prazo');
    expect(wrapper.emitted('valid')!.at(-1)).toEqual([true]);
  });

  it('o hábito precisa de data: não oferece', async () => {
    const { button } = form({
      deadline: '2027-01-10T15:00:00.000Z',
      microTaskType: 'habit',
      recurringRule: { frequency: 'daily', interval: 1 },
    });
    expect(button('Deixar sem prazo')).toBeUndefined();
  });
});

describe('repetição comum, na ficha', () => {
  it('escolher, mudar os dias e desligar', async () => {
    const { task, wrapper } = form({});
    const select = wrapper.get('#contract-repeat');
    await select.setValue('after-done');
    expect(task.repeat).toEqual({ mode: 'after-done', days: 30 });
    await wrapper.get('[aria-label="Dias até a tarefa voltar"]').setValue('10');
    expect(task.repeat).toEqual({ mode: 'after-done', days: 10 });
    await select.setValue('yearly');
    expect(task.repeat).toEqual({ mode: 'yearly' });
    await select.setValue(null);
    expect(task.repeat).toBeNull();
  });

  it('virar hábito tira a repetição comum, e ela some da ficha', async () => {
    const { task, wrapper, button } = form({ repeat: { mode: 'yearly' } });
    await button('Hábito')!.trigger('click');
    await flushPromises();
    expect(task.repeat).toBeNull();
    expect(wrapper.find('#contract-repeat').exists()).toBe(false);
  });

  it.each([
    ['0', 30],
    ['-4', 1],
    ['99999', 3650],
  ])('dias "%s" valem %i', async (typed, days) => {
    const wrapper = mount(RepeatDays, { props: { modelValue: 7 } });
    const input = wrapper.get('input');
    await input.setValue(typed);
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([days]);
  });

  it('textos do cartão e do contexto', () => {
    expect(shortRepeatLabel({ mode: 'yearly' })).toBe('↻ todo ano');
    expect(shortRepeatLabel({ mode: 'after-done', days: 1 })).toBe('↻ 1 dia');
    expect(repeatLabel({ mode: 'after-done', days: 30 })).toBe('Volta 30 dias depois de concluir');
    expect(shortRepeatLabel(undefined)).toBe('');
  });
});

describe('no servidor', () => {
  it('criar sem prazo manda `null`; quem não fala do prazo não manda nada', async () => {
    api.post.mockResolvedValue({ data: { id: '1', name: 'Ler' }, error: null });
    await useTaskStore().createTask({ name: 'Ler', deadline: null });
    expect(api.post.mock.calls[0]![1]).toHaveProperty('deadline', null);
    await useTaskStore().createTask({ name: 'Ler' });
    expect(api.post.mock.calls[1]![1]).not.toHaveProperty('deadline');
  });

  it('ao concluir, busca a próxima, e o aviso diz quando ela volta', async () => {
    const repeat = { mode: 'after-done', days: 30 };
    const done = { id: 'a', name: 'Trocar o filtro', isConcluded: true, status: 'done', repeat };
    const next = {
      id: 'b',
      name: 'Trocar o filtro',
      deadline: '2027-01-23T15:00:00.000Z',
      repeat: { ...repeat, previousId: 'a' },
    };
    api.patch.mockResolvedValue({ data: done, error: null });
    const store = useTaskStore();
    vi.spyOn(store, 'loadTasks').mockImplementation(async () => {
      store.tasks = [done, next] as any;
    });
    await store.sendCompletion('a');
    await flushPromises();
    expect(api.notify).toHaveBeenCalledWith('“Trocar o filtro” volta em 23/01/2027.', 'info');
  });
});
