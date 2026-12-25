// O quadro é o único que escreve no rascunho da folha; as fichas pedem a ele cada mudança (`useTaskDraft`).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createApp, defineComponent, h, reactive, type Component } from 'vue';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => api.get(path),
    post: (body: unknown) => api.post(path, body),
  }),
}));
vi.mock('~/composables/ui/useNotice', async (original) => ({
  ...(await original<object>()),
  notify: vi.fn(),
}));

import PhoneTaskForm from '~/features/tasks/components/phone/PhoneTaskForm.vue';
import TaskFormKit from '~/features/tasks/components/forms/TaskFormKit.vue';
import ChecklistTab from '~/features/tasks/components/tabs/ChecklistTab.vue';
import { provideTaskDraft, useTaskDraft } from '~/features/tasks/composables/useTaskDraft';
import { useZoomState } from '~/features/tasks/composables/useZoomState';
import { useTaskStore } from '~/stores/task';

const list = () =>
  reactive<any[]>([
    {
      _id: 'a',
      name: 'Ler',
      project: 'TCC',
      pomodorosPlanned: 1,
      deadline: '2027-01-10T15:00:00.000Z',
      checklist: [{ item: 'Capítulo 1', completed: false }],
    },
    { _id: 'b', name: 'Escrever', project: 'TCC', pomodorosPlanned: 1, checklist: [] },
  ]);

let wrapper: VueWrapper | null = null;
/** um quadro de mentira, com o dono do rascunho de verdade */
function board(sheet: Component, props: object = {}) {
  let zoom!: ReturnType<typeof useZoomState>;
  const Board = defineComponent({
    setup() {
      zoom = useZoomState();
      provideTaskDraft(zoom.editDraft);
      return () =>
        zoom.zoomedTask.value
          ? h(sheet, { key: zoom.zoomedTask.value._id ?? '', task: zoom.zoomedTask.value, ...props })
          : h('i');
    },
  });
  const Check = { name: 'CheckStub', emits: ['update:modelValue'], template: '<i />' };
  const slot = { template: '<div><slot /></div>' };
  wrapper = mount(Board, {
    global: {
      stubs: {
        TaskFormTemplates: true,
        'v-row': slot,
        'v-col': slot,
        'v-checkbox': Check,
        'v-text-field': true,
        'v-progress-linear': true,
      },
    },
  });
  return { zoom, wrapper };
}
const form = () => board(PhoneTaskForm, { projects: [{ _id: 'p', name: 'TCC' }], create: false });

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: null, error: null });
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

describe('a ficha e o quadro', () => {
  it('o que se escreve vai para o rascunho e aparece no campo; a tarefa do quadro fica igual', async () => {
    const tasks = list();
    const before = JSON.stringify(tasks);
    const { zoom, wrapper } = form();
    zoom.zoomedTask.value = tasks[0];
    await flushPromises();
    await wrapper.get('#contract-name').setValue('Ler tudo');
    await wrapper.get('#contract-effort').setValue(3);
    await wrapper.get('[aria-label^="Prioridade"] button:nth-child(4)').trigger('click');
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Hábito')!
      .trigger('click');
    await wrapper.get('#contract-frequency').setValue('weekly');

    expect(zoom.zoomedTask.value).toMatchObject({
      name: 'Ler tudo',
      pomodorosPlanned: 3,
      priority: 4,
      microTaskType: 'habit',
      recurringRule: { frequency: 'weekly', interval: 1 },
    });
    expect(wrapper.get<HTMLInputElement>('#contract-name').element.value).toBe('Ler tudo');
    expect(JSON.stringify(tasks)).toBe(before);
  });

  it('a IA preenche a tarefa que pediu, mesmo se a pessoa já foi a outra', async () => {
    const tasks = list();
    let answer!: (value: unknown) => void;
    api.post.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { zoom, wrapper } = form();
    zoom.zoomedTask.value = tasks[0];
    await flushPromises();
    await wrapper.get('.label-row .ai-btn').trigger('click');
    zoom.zoomedTask.value = tasks[1];
    await flushPromises();
    answer({
      data: {
        description: 'Com calma',
        difficult: 3,
        kind: 'upkeep',
        pillar: 'sleep',
        deadline: '2027-02-01',
        checklist: ['abrir'],
        pomodorosPlanned: 2,
      },
    });
    await flushPromises();
    expect(zoom.zoomedTask.value).toMatchObject({ name: 'Escrever', checklist: [] });
    expect((zoom.zoomedTask.value as any).description).toBeUndefined();

    zoom.zoomedTask.value = tasks[0];
    await flushPromises();
    expect(zoom.zoomedTask.value).toMatchObject({
      name: 'Ler',
      description: 'Com calma',
      difficult: 3,
      kind: 'upkeep',
      pillar: 'sleep',
      deadline: new Date(2027, 1, 1, 12).toISOString(),
      checklist: [{ item: 'abrir', completed: false }],
      pomodorosPlanned: 2,
    });
  });

  it('um passo recusado depois de sair do checklist também volta a ser como era', async () => {
    const tasks = list();
    let answer!: (value: any) => void;
    vi.spyOn(useTaskStore(), 'updateMicroTaskChecklistItem').mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    );
    const { zoom, wrapper } = board(ChecklistTab);
    zoom.zoomedTask.value = tasks[0];
    await flushPromises();
    wrapper.findComponent({ name: 'CheckStub' }).vm.$emit('update:modelValue', true);
    expect((zoom.zoomedTask.value as any).checklist[0].completed).toBe(true);
    zoom.zoomedTask.value = tasks[1];
    await flushPromises();
    answer(null);
    await flushPromises();
    zoom.zoomedTask.value = tasks[0];
    expect((zoom.zoomedTask.value as any).checklist).toEqual([{ item: 'Capítulo 1', completed: false }]);
  });

  it('marcar um item do kit avisa o dono, sem mexer na lista recebida', async () => {
    const modelValue = [
      { label: 'fone', ready: false },
      { label: 'água', ready: false },
    ];
    const kit = mount(TaskFormKit, { props: { modelValue, visible: true } });
    await kit.findAll('input[type="checkbox"]')[1]!.setValue(true);
    expect(kit.emitted('update:modelValue')).toEqual([
      [[modelValue[0], { label: 'água', ready: true }]],
    ]);
    expect(modelValue[1]!.ready).toBe(false);
  });

  it('uma ficha sem dono do rascunho falha logo, em vez de perder o que se escreve', () => {
    const lone = () => createApp({}).runWithContext(() => useTaskDraft(() => ({})));
    expect(lone).toThrow('dono do rascunho');
  });
});
