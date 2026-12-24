// Fase 17, itens 44 e 47: a ficha do contrato em português, sem controles que não fazem nada.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, h, reactive } from 'vue';

vi.mock('~/composables/api/useApi', () => ({
  useApi: () => ({ get: () => Promise.resolve({ data: null, error: null }) }),
}));

import TaskForm from '~/features/tasks/components/forms/TaskForm.vue';
import PhoneTaskForm from '~/features/tasks/components/phone/PhoneTaskForm.vue';
import HistoryFocusTab from '~/features/tasks/components/tabs/HistoryFocusTab.vue';
import { kindLabel } from '~/features/chronicles/composables/useChronicles';

const field = defineComponent({ props: ['label'], setup: (p) => () => h('span', String(p.label)) });
const newTask = () =>
  reactive({ name: 'Ler', project: 'TCC', notification: '2026-12-20T12:00:00.000Z' }) as any;

beforeEach(() => setActivePinia(createPinia()));

describe('ficha do contrato', () => {
  it.each([
    ['Create', 'Novo contrato'],
    ['Edit', 'Editar contrato'],
  ])('no computador (%s), tudo em português e sem a data de lembrete', async (createOrEdit, title) => {
    const task = newTask();
    const wrapper = mount(TaskForm, {
      props: { task, projects: [{ _id: 'p', name: 'TCC' }], createOrEdit },
      global: {
        renderStubDefaultSlot: true,
        stubs: {
          CommonTextField: field,
          CommonSlider: field,
          CommonDatePickerField: field,
          CommonSelect: field,
          CommonEffortSelect: true,
          CommonDescriptionField: true,
          TaskFormTemplates: true,
          TaskFormKit: true,
          VRow: { template: '<div><slot /></div>' },
          VCol: { template: '<div><slot /></div>' },
        },
      },
    });
    await flushPromises();
    const text = wrapper.text();
    for (const word of [title, 'Título', 'Missão', 'Manutenção', 'Dificuldade', 'Prioridade', 'Prazo'])
      expect(text).toContain(word);
    expect(text).not.toMatch(/Quest|Upkeep|Task|Difficulty|Priority|Deadline|Notification|Lembr/);
    // o valor que já estava gravado não se perde
    expect(task.notification).toBe('2026-12-20T12:00:00.000Z');
  });

  it('no celular também não há "Lembrar em"', async () => {
    const wrapper = mount(PhoneTaskForm, {
      props: { task: newTask(), projects: [{ _id: 'p', name: 'TCC' }], create: true },
      global: { stubs: { TaskFormTemplates: true, TaskFormKit: true } },
    });
    await flushPromises();
    expect(wrapper.text()).toContain('Prazo');
    expect(wrapper.text()).not.toContain('Lembrar');
  });

  it('a aba de feedback não tem mais o "Histórico" vazio', () => {
    const wrapper = mount(HistoryFocusTab, {
      global: { stubs: { FeedbackTab: true, WoopTab: true } },
    });
    expect(wrapper.findAll('.subtab-pill').map((b) => b.text())).toEqual(['💬 Feedback', '🧠 WOOP']);
  });
});

describe('Diário', () => {
  it('a nota da Caixa de Descarga é da pessoa, não um conselho', () => {
    const entry = { kind: 'mentor-note', title: 'Nota', body: '', generationSource: 'local' } as any;
    expect(kindLabel({ ...entry, metadata: { brainDumpId: 'b1' } })).toBe('Sua nota');
    expect(kindLabel(entry)).toBe('Conselho do Mestre');
    expect(kindLabel({ ...entry, kind: 'outro' })).toBe('Registro');
  });
});
