import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import TaskFormTemplates from '~/features/tasks/components/forms/TaskFormTemplates.vue';
import { answerConfirm, useConfirmState } from '~/composables/ui/useConfirm';
import { resetTemplatesState } from '~/composables/useTemplates';
import { draftOwner } from '../mocks/taskDraft';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const projects = [
  { _id: 'p1', name: 'Chinês' },
  { _id: 'p2', name: 'Inglês' },
];
const aula = {
  _id: 't1',
  name: 'Aula',
  kind: 'task',
  fields: {
    name: 'Aula de chinês',
    priority: 3,
    difficulty: 2,
    pomodorosPlanned: 4,
    projectId: 'p1',
    checklist: ['revisar'],
  },
};
const habito = {
  _id: 'h1',
  name: 'Alongar',
  kind: 'habit',
  fields: {
    name: 'Alongar ao acordar',
    priority: 2,
    difficulty: 1,
    pomodorosPlanned: 1,
    projectId: null,
    checklist: [],
    recurringRule: { frequency: 'daily', interval: 1 },
    target: 5,
    category: 'health',
  },
};

let wrapper: VueWrapper | null = null;
const mountIt = async (draft: any, isCreate = true) => {
  const { task, provide } = draftOwner(draft);
  wrapper = mount(TaskFormTemplates, { props: { task, projects, isCreate }, global: { provide } });
  await flushPromises();
  return wrapper;
};

beforeEach(() => {
  resetTemplatesState();
  window.localStorage.clear();
  Object.values(http).forEach((fn) => fn.mockReset());
  http.get.mockResolvedValue([aula, habito]);
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

describe('TaskFormTemplates', () => {
  it('ao criar, lista os modelos (hábito marcado); ao editar, só aparece o salvar', async () => {
    const w = await mountIt({ name: null });
    expect(w.findAll('[aria-label="Usar modelo"] option').map((o) => o.text())).toEqual([
      'Escolha um modelo…',
      'Aula',
      'Alongar (hábito)',
    ]);
    w.unmount();
    const edit = await mountIt({ name: 'X' }, false);
    expect(edit.find('[aria-label="Usar modelo"]').exists()).toBe(false);
    expect(edit.find('[aria-label="Nome do modelo"]').exists()).toBe(true);
  });

  it('sem modelos salvos, não mostra o seletor', async () => {
    http.get.mockResolvedValue([]);
    const w = await mountIt({ name: null });
    expect(w.find('[aria-label="Usar modelo"]').exists()).toBe(false);
  });

  it('escolher um modelo preenche a tarefa do formulário e avisa', async () => {
    const task: any = { name: null, priority: 1, difficult: 1, pomodorosPlanned: 1, project: null };
    const w = await mountIt(task);
    const select = w.find<HTMLSelectElement>('[aria-label="Usar modelo"]');
    select.element.value = 't1';
    await select.trigger('change');
    expect(task).toMatchObject({
      name: 'Aula de chinês',
      priority: 3,
      difficult: 2,
      pomodorosPlanned: 4,
      project: 'Chinês',
      checklist: ['revisar'],
    });
    expect(w.find('.tft-message').text()).toContain('aplicado');
  });

  it('escolher um modelo de hábito faz da tarefa um hábito, com a regra', async () => {
    const task: any = { name: null };
    const w = await mountIt(task);
    const select = w.find<HTMLSelectElement>('[aria-label="Usar modelo"]');
    select.element.value = 'h1';
    await select.trigger('change');
    expect(task).toMatchObject({
      microTaskType: 'habit',
      recurringRule: { frequency: 'daily', interval: 1 },
      target: 5,
      category: 'health',
    });
  });

  it('Salvar como modelo manda o tipo e os campos da tarefa; sem nome do modelo usa o nome da tarefa', async () => {
    http.post.mockResolvedValue({ ...aula, _id: 'n1', name: 'Aula nova' });
    const w = await mountIt(
      {
        name: 'Aula nova',
        priority: 2,
        difficult: 1,
        pomodorosPlanned: 2,
        project: 'Inglês',
        checklist: ['a'],
      },
      false,
    );
    await w.find('.tft-btn').trigger('click');
    await flushPromises();
    const [url, body] = http.post.mock.calls[0]!;
    expect(url).toBe('/templates/default-user');
    expect(body).toMatchObject({
      name: 'Aula nova',
      kind: 'task',
      fields: { name: 'Aula nova', projectId: 'p2', checklist: ['a'] },
    });
    expect(w.find('.tft-message').text()).toBe('Modelo salvo.');
  });

  it('um hábito é salvo como modelo de hábito; com nome próprio usa esse nome', async () => {
    http.post.mockResolvedValue({ ...habito, _id: 'n2' });
    const w = await mountIt(
      {
        name: 'Meditar',
        microTaskType: 'habit',
        recurringRule: { frequency: 'weekly', interval: 1 },
        target: 3,
        category: 'mindfulness',
      },
      false,
    );
    await w.find('[aria-label="Nome do modelo"]').setValue('Meu hábito');
    await w.find('.tft-btn').trigger('click');
    await flushPromises();
    expect(http.post.mock.calls[0]![1]).toMatchObject({
      name: 'Meu hábito',
      kind: 'habit',
      fields: {
        recurringRule: { frequency: 'weekly', interval: 1 },
        target: 3,
        category: 'mindfulness',
      },
    });
  });

  it('tarefa sem nome não vira modelo; o erro do servidor aparece', async () => {
    const empty = await mountIt({ name: '  ' }, false);
    await empty.find('.tft-btn').trigger('click');
    expect(empty.find('.tft-message').text()).toContain('Dê um nome à tarefa');
    expect(http.post).not.toHaveBeenCalled();
    empty.unmount();

    http.post.mockRejectedValue({ data: { message: 'Já existe um modelo com esse nome.' } });
    const dup = await mountIt({ name: 'Aula' }, false);
    await dup.find('.tft-btn').trigger('click');
    await flushPromises();
    expect(dup.find('.tft-message').text()).toBe('Já existe um modelo com esse nome.');
  });

  it('gerenciar, também ao editar: renomear grava o nome novo e apagar pede confirmação', async () => {
    http.get.mockResolvedValue([habito]);
    http.patch.mockResolvedValue({ ...habito, name: 'Alongar bem' });
    http.remove.mockResolvedValue({ deleted: true });
    const w = await mountIt({ name: 'X' }, false);
    const list = () => w.find('[aria-label="Modelos salvos"]');
    expect(list().exists()).toBe(false);
    expect(w.find('.tft-link').text()).toBe('Gerenciar modelos (1)');
    await w.find('.tft-link').trigger('click');

    await list().find('[aria-label="Renomear Alongar"]').trigger('click');
    await list().find('[aria-label="Novo nome de Alongar"]').setValue('Alongar bem');
    await list().find('.tm-btn').trigger('click');
    await flushPromises();
    expect(http.patch).toHaveBeenCalledWith('/templates/default-user/h1', { name: 'Alongar bem' });

    await list().find('[aria-label="Apagar Alongar bem"]').trigger('click');
    expect(useConfirmState().question.value?.title).toBe('Apagar o modelo?');
    expect(http.remove).not.toHaveBeenCalled();
    answerConfirm(true);
    await flushPromises();
    expect(http.remove).toHaveBeenCalledWith('/templates/default-user/h1');
    // apagou o último: a lista vazia continua aberta até a pessoa fechar
    expect(list().text()).toContain('Nenhum modelo salvo');
    await w.find('.tft-link').trigger('click');
    expect(w.find('.tft-link').exists()).toBe(false);
  });

  it('sem modelos salvos, não oferece gerenciar', async () => {
    http.get.mockResolvedValue([]);
    const w = await mountIt({ name: 'X' }, false);
    expect(w.find('.tft-link').exists()).toBe(false);
  });
});
