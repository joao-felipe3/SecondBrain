// Tipo de trabalho e aviso de tarefa vaga no formulário da missão (Fase 15B, itens 16 e 23).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick, reactive } from 'vue';

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({ get: () => http.get(path) }),
}));

import PhoneTaskForm from '~/features/tasks/components/phone/PhoneTaskForm.vue';
import { isVagueTask } from '~/features/mirror/utils/vagueTask';
import type { Project } from '~/models/Project';
import { draftOwner } from '../mocks/taskDraft';

const projects: Project[] = [
  { _id: 'p1', name: 'TCC', workType: 'writing' },
  { _id: 'p2', name: 'Casa' },
];
const open = async (extra: object = {}, create = true) => {
  const task = reactive<Record<string, any>>({
    name: 'Ler',
    project: 'TCC',
    deadline: '2026-12-24T15:00:00.000Z',
    pomodorosPlanned: 1,
    ...extra,
  });
  const { task: shown, provide } = draftOwner(task);
  const wrapper = mount(PhoneTaskForm, {
    props: { task: shown, projects, create },
    attachTo: document.body,
    global: { provide, stubs: { TaskFormTemplates: true, TaskFormKit: true } },
  });
  await flushPromises();
  return { task, wrapper };
};
const unclear = (repeats: boolean) =>
  http.get.mockImplementation((path: string) =>
    Promise.resolve({ data: path === '/mirror/patterns/unclear' ? { repeats } : null, error: null }),
  );

beforeEach(() => {
  setActivePinia(createPinia());
  document.body.innerHTML = '';
  unclear(false);
});

describe('tipo de trabalho', () => {
  it('diz o que a tarefa herda, e acompanha o projeto e o tipo de missão', async () => {
    const { task, wrapper } = await open();
    const first = () => wrapper.find('#contract-work-type option').text();
    expect(first()).toBe('Escrita (do projeto)');
    task.project = 'Casa';
    await nextTick();
    expect(first()).toBe('Sem tipo');
    task.kind = 'upkeep';
    await nextTick();
    expect(first()).toBe('Manutenção (rotina)');
  });

  it('a escolha fica na tarefa, e voltar ao herdado manda null', async () => {
    const { task, wrapper } = await open();
    const select = wrapper.find('#contract-work-type');
    await select.setValue('study');
    expect(task.workType).toBe('study');
    await wrapper.findAll('#contract-work-type option')[0]!.setValue();
    expect(task.workType).toBeNull();
  });
});

describe('aviso de tarefa vaga', () => {
  it('vaga é a tarefa sem critério, sem passos e quase sem descrição', () => {
    expect(isVagueTask({ name: 'Ler', description: 'capítulo' })).toBe(true);
    expect(isVagueTask({ description: 'Ler o capítulo 3 e anotar as dúvidas' })).toBe(false);
    expect(isVagueTask({ successCriteria: 'Resumo pronto' })).toBe(false);
    expect(isVagueTask({ checklist: ['Abrir o livro'] })).toBe(false);
  });

  it('leva ao critério de sucesso, some quando ele é escrito e não impede de salvar', async () => {
    unclear(true);
    const { wrapper } = await open();
    expect(wrapper.find('.vague-notice').exists()).toBe(true);
    expect(wrapper.emitted('valid')?.at(-1)).toEqual([true]);
    await wrapper.find('.vague-notice button').trigger('click');
    expect(document.activeElement?.id).toBe('contract-criteria');
    await wrapper.find('#contract-criteria').setValue('Resumo pronto');
    expect(wrapper.find('.vague-notice').exists()).toBe(false);
  });

  it('não aparece com o título em branco, ao editar, nem sem o padrão', async () => {
    unclear(true);
    expect((await open({ name: '' })).wrapper.find('.vague-notice').exists()).toBe(false);
    expect((await open({}, false)).wrapper.find('.vague-notice').exists()).toBe(false);
    unclear(false);
    expect((await open()).wrapper.find('.vague-notice').exists()).toBe(false);
  });
});
