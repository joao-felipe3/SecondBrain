import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import QuickAddDialog from '~/components/shared/QuickAddDialog.vue';
import {
  closeQuickAdd,
  openQuickAdd,
  setQuickAddDefaultProject,
  useQuickAddDialog,
} from '~/composables/ui/useQuickAddDialog';
import { clearNotices } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), post: vi.fn() }));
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
  useTaskStore().createTask = createTask as any;
  projects = useProjectStore();
  projects.loadProjects = vi.fn().mockResolvedValue(undefined) as any;
  projects.projects = [{ _id: 'p1', name: 'Chinês HSK 4' }] as any;
  http.post.mockReset();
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
    expect(wrapper!.find('.qa-steps').text()).toContain('Separar documentos');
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
