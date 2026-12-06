import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import QuickAddDialog from '~/features/planning/components/QuickAddDialog.vue';
import {
  closeQuickAdd,
  openQuickAdd,
  setQuickAddDefaultProject,
  useQuickAddDialog,
} from '~/composables/ui/useQuickAddDialog';
import { clearNotices } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { resetTemplatesState } from '~/composables/useTemplates';
import { answerConfirm, useConfirmState } from '~/composables/ui/useConfirm';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), post: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const Dialog = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup:
    (props, { slots, emit }) =>
    () =>
      props.modelValue
        ? h('div', { class: 'dialog' }, [
            h('button', { class: 'dialog-esc', onClick: () => emit('update:modelValue', false) }),
            slots.default?.(),
          ])
        : null,
});
const Card = defineComponent({
  setup:
    (_p, { slots }) =>
    () =>
      h('div', { class: 'card' }, slots.default?.()),
});

let wrapper: VueWrapper | null = null;
let createTask: ReturnType<typeof vi.fn>;
let createHabit: ReturnType<typeof vi.fn>;
let projects: ReturnType<typeof useProjectStore>;

const mountDialog = () => {
  wrapper = mount(QuickAddDialog, {
    attachTo: document.body,
    global: { components: { VDialog: Dialog, VCard: Card } },
  });
  return wrapper;
};
const open = async () => {
  openQuickAdd();
  await flushPromises();
};
const input = () => wrapper!.find<HTMLInputElement>('.qa-input');
const type = async (text: string) => {
  await input().setValue(text);
  await flushPromises();
};
const submitForm = async () => {
  await wrapper!.find('form').trigger('submit');
  await flushPromises();
};
const clickButton = async (text: string) => {
  await wrapper!
    .findAll('button')
    .find((b) => b.text() === text)!
    .trigger('click');
  await flushPromises();
};
const answer = (over: Record<string, unknown> = {}) => ({
  available: true,
  draft: {
    name: 'Ligar para o banco',
    deadline: '2026-12-10',
    priority: 3,
    difficulty: 2,
    pomodorosPlanned: 2,
    project: 'p1',
    checklist: ['Separar documentos'],
  },
  confidence: 'high',
  reasons: ['Semana que vem é dia 10'],
  ...over,
});

beforeEach(() => {
  setActivePinia(createPinia());
  createTask = vi.fn().mockResolvedValue({ _id: 'new' });
  createHabit = vi.fn().mockResolvedValue({ _id: 'habit' });
  useTaskStore().createTask = createTask as any;
  useTaskStore().createHabit = createHabit as any;
  projects = useProjectStore();
  projects.loadProjects = vi.fn().mockResolvedValue(undefined) as any;
  projects.projects = [{ _id: 'p1', name: 'Chinês HSK 4' }] as any;
  http.post.mockReset();
  http.get.mockReset().mockResolvedValue([]);
  resetTemplatesState();
  clearNotices();
  closeQuickAdd();
  setQuickAddDefaultProject(null);
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  closeQuickAdd();
  document.body.innerHTML = '';
});

describe('QuickAddDialog: a frase', () => {
  it('fechado, não mostra nada; aberto, carrega os projetos e põe o cursor no campo', async () => {
    mountDialog();
    expect(wrapper!.find('.dialog').exists()).toBe(false);
    await open();
    expect(projects.loadProjects).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(input().element);
    expect(wrapper!.find('.qa-hint').text()).toContain('Enter cria');
  });

  it('mostra o que foi reconhecido enquanto se digita', async () => {
    mountDialog();
    await open();
    await type('ligar amanhã !alta #chines hsk 4 2p');
    expect(wrapper!.findAll('.qa-chip').map((c) => c.text())).toEqual([
      expect.stringMatching(/^Prazo \d\d\/\d\d$/),
      'Prioridade alta',
      'Projeto Chinês HSK 4',
      '2 pomodoros',
    ]);
  });

  it('Criar fica desligado com o campo vazio', async () => {
    mountDialog();
    await open();
    expect(wrapper!.find('.qa-btn--main').attributes('disabled')).toBeDefined();
    await type('ligar');
    expect(wrapper!.find('.qa-btn--main').attributes('disabled')).toBeUndefined();
  });

  it('Enter com uma frase simples cria a tarefa e fecha, sem chamar a IA', async () => {
    mountDialog();
    await open();
    await type('comprar pão');
    await submitForm();
    expect(http.post).not.toHaveBeenCalled();
    expect(createTask).toHaveBeenCalledTimes(1);
    expect(createTask.mock.calls[0]![0]).toMatchObject({
      name: 'comprar pão',
      priority: 2,
      pomodorosPlanned: 1,
    });
    expect(useQuickAddDialog().isOpen.value).toBe(false);
  });

  it('cai no projeto do filtro do mural quando a frase não cita um', async () => {
    setQuickAddDefaultProject('p1');
    mountDialog();
    await open();
    await type('comprar pão');
    await submitForm();
    expect(createTask.mock.calls[0]![0].project).toBe('p1');
  });

  it('se criar falha, o diálogo continua aberto com o texto e o erro', async () => {
    createTask.mockResolvedValue(null);
    mountDialog();
    await open();
    await type('comprar pão');
    await submitForm();
    expect(useQuickAddDialog().isOpen.value).toBe(true);
    expect(input().element.value).toBe('comprar pão');
    expect(wrapper!.find('.qa-error').text()).toContain('Não foi possível criar');
  });

  it('fechar o diálogo (Esc) limpa o que estava escrito', async () => {
    mountDialog();
    await open();
    await type('comprar pão');
    await wrapper!.find('.dialog-esc').trigger('click');
    await flushPromises();
    await open();
    expect(input().element.value).toBe('');
  });
});

describe('QuickAddDialog: com IA', () => {
  const askAi = async (text = 'ligar para o banco semana que vem') => {
    http.post.mockResolvedValue(answer());
    mountDialog();
    await open();
    await type(text);
    await submitForm();
  };

  it('frase que as regras não entendem mostra o rascunho, com o que a IA preencheu destacado, sem criar', async () => {
    await askAi();
    expect(createTask).not.toHaveBeenCalled();
    expect(wrapper!.find('.qa-note').text()).toContain('A IA preencheu');
    const value = (label: string) =>
      (wrapper!.find(`[aria-label="${label}"]`).element as HTMLInputElement).value;
    expect([
      value('Nome'),
      value('Prazo'),
      value('Prioridade'),
      value('Pomodoros'),
      value('Projeto'),
    ]).toEqual(['Ligar para o banco', '2026-12-10', '3', '2', 'p1']);
    expect(wrapper!.findAll('.qa-field.is-ai').length).toBeGreaterThanOrEqual(5);
    expect((wrapper!.find('[aria-label="Passo 1"]').element as HTMLInputElement).value).toBe(
      'Separar documentos',
    );
    expect(wrapper!.find('.qa-reasons').text()).toContain('Semana que vem é dia 10');
  });

  it('o botão ✨ e Ctrl+Enter pedem a IA mesmo para uma frase simples', async () => {
    http.post.mockResolvedValue(answer());
    mountDialog();
    await open();
    await type('comprar pão');
    await wrapper!.find('.qa-ai').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(wrapper!.find('.qa-draft').exists()).toBe(true);

    await clickButton('Voltar');
    await input().trigger('keydown', { key: 'Enter', ctrlKey: true });
    await flushPromises();
    expect(http.post).toHaveBeenCalledTimes(2);
  });

  it('sem IA, mostra o aviso "usei as regras" e nenhum campo marcado como da IA', async () => {
    http.post.mockResolvedValue({ available: false, reason: 'credits' });
    mountDialog();
    await open();
    await type('ligar semana que vem');
    await submitForm();
    expect(wrapper!.find('.qa-note').text()).toBe('A IA está sem crédito; usei as regras.');
    expect(wrapper!.findAll('.qa-field.is-ai')).toHaveLength(0);
  });

  it('Criar tarefa usa o que foi editado no rascunho e fecha', async () => {
    await askAi();
    await wrapper!.find('[aria-label="Nome"]').setValue('Ligar para o gerente');
    await wrapper!.find('[aria-label="Prioridade"]').setValue('4');
    await wrapper!.find('form').trigger('submit');
    await flushPromises();
    expect(createTask.mock.calls[0]![0]).toMatchObject({
      name: 'Ligar para o gerente',
      priority: 4,
      project: 'p1',
      checklist: ['Separar documentos'],
    });
    expect(useQuickAddDialog().isOpen.value).toBe(false);
  });

  it('Voltar descarta o rascunho e mantém a frase', async () => {
    await askAi();
    await clickButton('Voltar');
    expect(wrapper!.find('.qa-draft').exists()).toBe(false);
    expect(input().element.value).toBe('ligar para o banco semana que vem');
  });

  it('enquanto a IA pensa, o campo fica travado e há um aviso', async () => {
    let release!: (v: unknown) => void;
    http.post.mockReturnValue(new Promise((r) => (release = r)));
    mountDialog();
    await open();
    await type('ligar semana que vem');
    await wrapper!.find('form').trigger('submit');
    await flushPromises();
    expect(input().attributes('disabled')).toBeDefined();
    expect(wrapper!.find('.qa-note').text()).toBe('Consultando a IA…');
    release(answer());
    await flushPromises();
    expect(wrapper!.find('.qa-draft').exists()).toBe(true);
  });
});

describe('QuickAddDialog: atalho', () => {
  it('"n" abre de qualquer lugar; depois de desmontar, não mais', async () => {
    mountDialog();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', cancelable: true }));
    await flushPromises();
    expect(useQuickAddDialog().isOpen.value).toBe(true);
    closeQuickAdd();
    wrapper!.unmount();
    wrapper = null;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', cancelable: true }));
    expect(useQuickAddDialog().isOpen.value).toBe(false);
  });
});

describe('QuickAddDialog: modelos', () => {
  const templates = [
    {
      _id: 't1',
      name: 'Aula de chinês',
      kind: 'task',
      fields: {
        name: 'Aula de chinês',
        priority: 3,
        difficulty: 2,
        pomodorosPlanned: 4,
        projectId: 'p1',
        checklist: ['Revisar tons'],
      },
    },
  ];
  const picker = () => wrapper!.find<HTMLSelectElement>('[aria-label="Usar modelo"]');

  it('sem modelos, não mostra a lista; com modelos, mostra os de tarefa e os de hábito (marcados)', async () => {
    mountDialog();
    await open();
    expect(picker().exists()).toBe(false);
    wrapper!.unmount();
    closeQuickAdd();

    http.get.mockResolvedValue([
      ...templates,
      { ...templates[0], _id: 'h', name: 'Hábito', kind: 'habit' },
    ]);
    resetTemplatesState();
    mountDialog();
    await open();
    expect(
      picker()
        .findAll('option')
        .map((o) => o.text()),
    ).toEqual(['Usar um modelo…', 'Aula de chinês', 'Hábito (hábito)']);
  });

  it('escolher um modelo abre o rascunho com os campos dele, sem marcar nada como da IA', async () => {
    http.get.mockResolvedValue(templates);
    mountDialog();
    await open();
    (picker().element as HTMLSelectElement).value = 't1';
    await picker().trigger('change');
    await flushPromises();
    const value = (label: string) =>
      (wrapper!.find(`[aria-label="${label}"]`).element as HTMLInputElement).value;
    expect([value('Nome'), value('Prioridade'), value('Pomodoros'), value('Projeto')]).toEqual([
      'Aula de chinês',
      '3',
      '4',
      'p1',
    ]);
    expect(wrapper!.findAll('.qa-field.is-ai')).toHaveLength(0); // nada veio da IA
    expect(http.post).not.toHaveBeenCalled();
  });

  it('Salvar como modelo guarda o rascunho com o nome dado e avisa', async () => {
    http.post.mockResolvedValueOnce(answer());
    mountDialog();
    await open();
    await type('ligar para o banco semana que vem');
    await submitForm();
    http.post.mockResolvedValueOnce({ _id: 'n1', name: 'Banco', kind: 'task', fields: {} });
    await wrapper!.find('[aria-label="Nome do modelo"]').setValue('Banco');
    await clickButton('Salvar como modelo');
    const [url, body] = http.post.mock.calls.at(-1)!;
    expect(url).toBe('/templates/default-user');
    expect(body).toMatchObject({
      name: 'Banco',
      kind: 'task',
      fields: { name: 'Ligar para o banco', priority: 3, pomodorosPlanned: 2, projectId: 'p1' },
    });
    expect(wrapper!.findAll('.qa-note').at(-1)!.text()).toBe('Modelo salvo.');
    expect((wrapper!.find('[aria-label="Nome do modelo"]').element as HTMLInputElement).value).toBe('');
  });

  it('mostra o erro do servidor ao salvar um modelo repetido', async () => {
    http.post.mockResolvedValueOnce(answer());
    mountDialog();
    await open();
    await type('ligar para o banco semana que vem');
    await submitForm();
    http.post.mockRejectedValueOnce({ data: { message: 'Já existe um modelo com esse nome.' } });
    await wrapper!.find('[aria-label="Nome do modelo"]').setValue('Banco');
    await clickButton('Salvar como modelo');
    expect(wrapper!.findAll('.qa-note').at(-1)!.text()).toBe('Já existe um modelo com esse nome.');
  });

  it('com o nome da tarefa apagado, não salva o modelo', async () => {
    http.post.mockResolvedValueOnce(answer());
    mountDialog();
    await open();
    await type('ligar para o banco semana que vem');
    await submitForm();
    await wrapper!.find('[aria-label="Nome"]').setValue('  ');
    await clickButton('Salvar como modelo');
    expect(wrapper!.findAll('.qa-note').at(-1)!.text()).toBe(
      'Dê um nome à tarefa antes de salvar o modelo.',
    );
    expect(http.post).toHaveBeenCalledTimes(1);
  });
});

describe('QuickAddDialog: checklist editável', () => {
  it('passos da frase entram no rascunho; dá para editar, remover e adicionar antes de criar', async () => {
    http.post.mockResolvedValue(answer({ draft: { ...answer().draft, checklist: [] } }));
    mountDialog();
    await open();
    await type('lavar a louça +guardar pratos +limpar pia');
    await wrapper!.find('.qa-ai').trigger('click');
    await flushPromises();

    const step = (n: number) => wrapper!.find<HTMLInputElement>(`[aria-label="Passo ${n}"]`);
    expect([step(1).element.value, step(2).element.value]).toEqual(['guardar pratos', 'limpar pia']);

    await step(1).setValue('guardar a louça');
    await wrapper!.find('[aria-label="Remover o passo 2"]').trigger('click');
    const add = wrapper!.find('[aria-label="Novo passo"]');
    await add.setValue('passar pano');
    await add.trigger('keydown', { key: 'Enter' });

    await wrapper!.find('form').trigger('submit');
    await flushPromises();
    expect(createTask.mock.calls.at(-1)![0].checklist).toEqual(['guardar a louça', 'passar pano']);
  });
});

describe('QuickAddDialog: modelos de hábito e gerenciar', () => {
  const habitTemplate = {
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
      recurringRule: { frequency: 'weekdays', interval: 1 },
      target: 5,
      category: 'health',
    },
  };
  const picker = () => wrapper!.find<HTMLSelectElement>('[aria-label="Usar modelo"]');

  it('escolher um modelo de hábito avisa que vira hábito e cria pelo createHabit com a regra', async () => {
    http.get.mockResolvedValue([habitTemplate]);
    mountDialog();
    await open();
    (picker().element as HTMLSelectElement).value = 'h1';
    await picker().trigger('change');
    await flushPromises();
    expect(wrapper!.find('.qa-note').text()).toContain('hábito (dias úteis)');

    await wrapper!.find('form').trigger('submit');
    await flushPromises();
    expect(createTask).not.toHaveBeenCalled();
    expect(createHabit.mock.calls[0]![0]).toMatchObject({
      name: 'Alongar ao acordar',
      recurringRule: { frequency: 'weekdays', interval: 1 },
      target: 5,
      category: 'health',
    });
  });

  it('Salvar como modelo de um rascunho de hábito manda kind habit com a regra', async () => {
    http.get.mockResolvedValue([habitTemplate]);
    mountDialog();
    await open();
    (picker().element as HTMLSelectElement).value = 'h1';
    await picker().trigger('change');
    await flushPromises();
    http.post.mockResolvedValueOnce({ ...habitTemplate, _id: 'h2', name: 'Alongar 2' });
    await wrapper!.find('[aria-label="Nome do modelo"]').setValue('Alongar 2');
    await clickButton('Salvar como modelo');
    const [, body] = http.post.mock.calls.at(-1)!;
    expect(body).toMatchObject({
      kind: 'habit',
      fields: { recurringRule: { frequency: 'weekdays', interval: 1 }, target: 5, category: 'health' },
    });
  });

  it('Gerenciar abre a lista: renomear grava o nome novo e apagar pede confirmação', async () => {
    http.get.mockResolvedValue([habitTemplate]);
    http.patch.mockResolvedValue({ ...habitTemplate, name: 'Alongar bem' });
    http.remove.mockResolvedValue({ deleted: true });
    mountDialog();
    await open();
    await clickButton('Gerenciar');
    expect(wrapper!.find('[aria-label="Modelos salvos"]').text()).toContain('Alongar');

    await wrapper!.find('[aria-label="Renomear Alongar"]').trigger('click');
    await wrapper!.find('[aria-label="Novo nome de Alongar"]').setValue('Alongar bem');
    await clickButton('Salvar');
    expect(http.patch).toHaveBeenCalledWith('/templates/default-user/h1', { name: 'Alongar bem' });
    expect(wrapper!.find('[aria-label="Modelos salvos"]').text()).toContain('Alongar bem');

    await wrapper!.find('[aria-label="Apagar Alongar bem"]').trigger('click');
    expect(useConfirmState().question.value?.title).toBe('Apagar o modelo?');
    expect(http.remove).not.toHaveBeenCalled();
    answerConfirm(true);
    await flushPromises();
    expect(http.remove).toHaveBeenCalledWith('/templates/default-user/h1');
    expect(wrapper!.find('[aria-label="Modelos salvos"]').text()).toContain('Nenhum modelo salvo');
  });
});

describe('QuickAddDialog: várias tarefas, repetição e passos por IA', () => {
  it('várias tarefas: mostra "Tarefa 1 de 2", Criar e próxima, e fecha depois da última', async () => {
    mountDialog();
    await open();
    await type('comprar pão; ligar amanhã');
    await submitForm();
    expect(wrapper!.find('.qa-queue').text()).toContain('Tarefa 1 de 2');
    await clickButton('Criar e próxima');
    expect(createTask).toHaveBeenCalledTimes(1);
    expect(wrapper!.find('.qa-queue').text()).toContain('Tarefa 2 de 2');
    await clickButton('Criar tarefa');
    expect(createTask).toHaveBeenCalledTimes(2);
    expect(useQuickAddDialog().isOpen.value).toBe(false);
  });

  it('Pular esta passa para a próxima sem criar', async () => {
    mountDialog();
    await open();
    await type('a; b');
    await submitForm();
    await clickButton('Pular esta');
    expect(createTask).not.toHaveBeenCalled();
    expect((wrapper!.find('[aria-label="Nome"]').element as HTMLInputElement).value).toBe('b');
  });

  it('frase com repetição: o chip mostra a regra e Enter cria como hábito', async () => {
    mountDialog();
    await open();
    await type('academia toda segunda');
    expect(wrapper!.findAll('.qa-chip').map((c) => c.text())).toContain('Repete: toda segunda');
    await submitForm();
    expect(createHabit).toHaveBeenCalledTimes(1);
    expect(createTask).not.toHaveBeenCalled();
  });

  it('Sugerir passos acrescenta o que a IA propôs no checklist do rascunho', async () => {
    mountDialog();
    await open();
    await type('a; b');
    await submitForm();
    http.post.mockResolvedValueOnce(
      answer({ draft: { ...answer().draft, checklist: ['Passo da IA'] } }),
    );
    await clickButton('✨ Sugerir passos');
    expect((wrapper!.find('[aria-label="Passo 1"]').element as HTMLInputElement).value).toBe(
      'Passo da IA',
    );
  });
});
