import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, h, nextTick, reactive } from 'vue';
import PhoneContractSheet from '~/features/tasks/components/phone/PhoneContractSheet.vue';
import { provideTaskDraft } from '~/features/tasks/composables/useTaskDraft';
import { useZoomState } from '~/features/tasks/composables/useZoomState';

const stubs = {
  teleport: true,
  TaskFormTemplates: true,
  TaskWaitingBox: true,
  StartHelpTab: true,
  HabitTimelineTab: true,
  HabitStatsTab: true,
  HistoryFocusTab: true,
  'v-row': { template: '<div><slot /></div>' },
  'v-col': { template: '<div><slot /></div>' },
  'v-checkbox': true,
  'v-text-field': true,
  'v-progress-linear': true,
  'v-alert': { template: '<div><slot /></div>' },
};

vi.mock('vue-router', () => ({
  useRouter: () => ({ beforeEach: () => () => {} }),
}));
vi.mock('~/composables/api/useApi', () => ({
  useApi: () => ({ get: vi.fn().mockResolvedValue({ data: null, error: null }), post: vi.fn() }),
}));
vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    get: vi.fn().mockResolvedValue({}),
    post: vi.fn().mockResolvedValue({}),
    fetch: vi.fn().mockResolvedValue({}),
  }),
}));

let wrapper: VueWrapper | null = null;
beforeEach(() => setActivePinia(createPinia()));
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

function mountSheet(create = true) {
  let zoom!: ReturnType<typeof useZoomState>;
  const Host = defineComponent({
    setup() {
      zoom = useZoomState();
      provideTaskDraft(zoom.editDraft);
      zoom.zoomedTask.value = reactive({ name: '', priority: 1, checklist: [] }) as never;
      return () =>
        h(PhoneContractSheet, {
          task: zoom.zoomedTask.value!,
          tasks: [],
          projects: [],
          create,
          move: vi.fn().mockResolvedValue(true),
        });
    },
  });
  wrapper = mount(Host, { global: { stubs } });
  return { zoom, wrapper };
}

describe('PhoneContractSheet (abas na criação e edição)', () => {
  it('exibe as abas de criação no topo e preserva o rascunho ao trocar entre elas', async () => {
    const { zoom, wrapper } = mountSheet(true);
    await flushPromises();

    expect(wrapper.findAll('[role="tab"]').map((t) => t.text())).toEqual([
      'Geral',
      'Checklist',
      'PERT',
      'Contexto',
      'WOOP',
    ]);

    await wrapper.get('#contract-name').setValue('Preparar apresentação');
    await wrapper.findAll('[role="tab"]')[1]!.trigger('click');
    expect(wrapper.find('.checklist-tab').exists()).toBe(true);
    expect(wrapper.find('.contract-hero-cta').text()).toBe('Criar contrato');

    await wrapper.get('.quick-add-input').setValue('Montar slides');
    await wrapper.get('.quick-add-row button').trigger('click');
    await flushPromises();

    expect(zoom.zoomedTask.value?.checklist).toEqual([{ item: 'Montar slides', completed: false }]);
    expect(wrapper.findAll('[role="tab"]')[1]!.text()).toBe('Checklist1');

    // voltar para Geral mantém o título digitado
    await wrapper.findAll('[role="tab"]')[0]!.trigger('click');
    expect((wrapper.get('#contract-name').element as HTMLTextAreaElement).value).toBe(
      'Preparar apresentação',
    );
  });

  it('tocar no selo P1 do cabeçalho cicla a prioridade no rascunho', async () => {
    const { zoom, wrapper } = mountSheet(true);
    await flushPromises();

    const seal = wrapper.get('.contract-seal');
    expect(seal.text()).toBe('P1');
    await seal.trigger('click');
    await nextTick();
    expect(zoom.zoomedTask.value?.priority).toBe(2);
    expect(wrapper.get('.contract-seal').text()).toBe('P2');
  });
});
