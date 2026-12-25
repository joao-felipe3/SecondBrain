import { beforeEach, describe, expect, it } from 'vitest';
import { shallowMount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';
import TaskForm from '~/features/tasks/components/forms/TaskForm.vue';
import { draftOwner } from '../mocks/taskDraft';

const open = (project: string, projects: any[]) => {
  const task = reactive({
    _id: 't1',
    name: 'Ler o edital',
    project: project as string | null,
    deadline: '2026-12-24T15:00:00.000Z',
    pomodorosPlanned: 2,
    checklist: [],
  });
  const { task: shown, provide } = draftOwner(task);
  const wrapper = shallowMount(TaskForm as any, {
    props: { task: shown, projects },
    global: { provide },
  });
  return { task, wrapper };
};

beforeEach(() => setActivePinia(createPinia()));

describe('TaskForm: projeto da missão aberta por link', () => {
  it('não perde o projeto enquanto a lista de projetos não chega', async () => {
    const { task, wrapper } = open('p1', []);
    expect(task.project).toBe('p1');

    await wrapper.setProps({ projects: [{ _id: 'p1', name: 'Filosofia' }] });
    expect(task.project).toBe('Filosofia');
  });

  it('com a lista carregada, um projeto que não existe mais continua sendo limpo', () => {
    const { task } = open('apagado', [{ _id: 'p1', name: 'Filosofia' }]);
    expect(task.project).toBeNull();
  });
});
