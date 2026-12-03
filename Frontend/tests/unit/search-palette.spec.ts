import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import SearchPalette from '~/components/shared/SearchPalette.vue';
import { closeSearch, openSearch, useSearchPalette } from '~/composables/ui/useSearchPalette';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => router }));

// v-dialog: mostra o conteúdo quando aberto e deixa o teste fechar (como o Esc faz)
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
let tasks: ReturnType<typeof useTaskStore>;
let projects: ReturnType<typeof useProjectStore>;

const mountPalette = () => {
  wrapper = mount(SearchPalette, {
    attachTo: document.body,
    global: { components: { VDialog: Dialog, VCard: Card } },
  });
  return wrapper;
};
const open = async () => {
  openSearch();
  await flushPromises();
};
const input = () => wrapper!.find<HTMLInputElement>('.search-input');
const type = async (text: string) => {
  await input().setValue(text);
  await flushPromises();
};
const titles = () => wrapper!.findAll('.hit-title').map((t) => t.text());
const activeTitle = () => wrapper!.find('.search-hit.is-active .hit-title').text();
const press = (key: string, init: KeyboardEventInit = {}) =>
  input().trigger('keydown', { key, ...init });

beforeEach(() => {
  setActivePinia(createPinia());
  tasks = useTaskStore();
  projects = useProjectStore();
  tasks.loadTasks = vi.fn().mockResolvedValue(undefined) as any;
  projects.loadProjects = vi.fn().mockResolvedValue(undefined) as any;
  tasks.tasks = [
    { _id: 't1', name: 'Lição de chinês', project: 'p1', status: 'doing' },
    { _id: 't2', name: 'Revisar chinês', description: 'tons', project: 'p1' },
    { _id: 't3', name: 'Comprar pão' },
  ] as any;
  projects.projects = [{ _id: 'p1', name: 'Chinês HSK 4' }] as any;
  router.push.mockReset();
  closeSearch();
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  closeSearch();
  document.body.innerHTML = '';
});

describe('SearchPalette', () => {
  it('fechada, não mostra nada', () => {
    mountPalette();
    expect(wrapper!.find('.dialog').exists()).toBe(false);
  });

  it('ao abrir, garante os dados, mostra a dica e põe o cursor no campo', async () => {
    mountPalette();
    await open();
    expect(tasks.loadTasks).toHaveBeenCalledTimes(1);
    expect(projects.loadProjects).toHaveBeenCalledTimes(1);
    expect(wrapper!.find('.search-note').text()).toContain('Digite para buscar');
    expect(document.activeElement).toBe(input().element);
  });

  it('mostra os resultados com título e segunda linha, projetos antes das tarefas', async () => {
    mountPalette();
    await open();
    await type('chines');
    // "Revisar chinês" e "Lição de chinês" empatam; o nome mais curto vem antes
    expect(titles()).toEqual(['Chinês HSK 4', 'Revisar chinês', 'Lição de chinês']);
    expect(wrapper!.findAll('.hit-sub').map((s) => s.text())).toEqual([
      'Projeto',
      'Chinês HSK 4 · A fazer',
      'Chinês HSK 4 · Em andamento',
    ]);
    expect(wrapper!.findAll('.hit-icon').map((i) => i.text())).toEqual(['📚', '📜', '📜']);
  });

  it('sem resultado, avisa com o texto digitado', async () => {
    mountPalette();
    await open();
    await type('  zzz ');
    expect(wrapper!.find('.search-note').text()).toBe('Nada encontrado para “zzz”.');
    expect(wrapper!.find('.search-results').exists()).toBe(false);
  });

  it('as setas percorrem os resultados e dão a volta', async () => {
    mountPalette();
    await open();
    await type('chines');
    expect(activeTitle()).toBe('Chinês HSK 4');
    await press('ArrowDown');
    expect(activeTitle()).toBe('Revisar chinês');
    await press('ArrowDown');
    await press('ArrowDown'); // volta ao primeiro
    expect(activeTitle()).toBe('Chinês HSK 4');
    await press('ArrowUp'); // do primeiro para o último
    expect(activeTitle()).toBe('Lição de chinês');
    expect(wrapper!.find('.search-hit.is-active').attributes('aria-selected')).toBe('true');
  });

  it('o mouse muda o item ativo e escrever de novo volta ao primeiro', async () => {
    mountPalette();
    await open();
    await type('chines');
    await wrapper!.findAll('.search-hit')[2]!.trigger('mousemove');
    expect(activeTitle()).toBe('Lição de chinês');
    await type('chines ');
    expect(activeTitle()).toBe('Chinês HSK 4');
  });

  it('Enter abre a tarefa pelo endereço com taskId, fecha e limpa a busca', async () => {
    mountPalette();
    await open();
    await type('licao');
    await press('Enter');
    expect(router.push).toHaveBeenCalledWith({ path: '/tasks', query: { taskId: 't1' } });
    expect(useSearchPalette().isOpen.value).toBe(false);
    expect(useSearchPalette().query.value).toBe('');
  });

  it('Enter no projeto abre pelo endereço com projectId', async () => {
    mountPalette();
    await open();
    await type('hsk');
    await press('Enter');
    expect(router.push).toHaveBeenCalledWith({ path: '/projects', query: { projectId: 'p1' } });
  });

  it('clicar num resultado abre esse item', async () => {
    mountPalette();
    await open();
    await type('chines');
    await wrapper!.findAll('.search-hit')[2]!.trigger('click');
    expect(router.push).toHaveBeenCalledWith({ path: '/tasks', query: { taskId: 't1' } });
  });

  it('Enter ou setas sem resultados não fazem nada', async () => {
    mountPalette();
    await open();
    await press('Enter');
    await type('zzz');
    await press('Enter');
    await press('ArrowDown');
    expect(router.push).not.toHaveBeenCalled();
    expect(useSearchPalette().isOpen.value).toBe(true);
  });

  it('Enter durante a composição de texto (IME) não abre nada', async () => {
    mountPalette();
    await open();
    await type('chines');
    await press('Enter', { isComposing: true });
    expect(router.push).not.toHaveBeenCalled();
  });

  it('fechar o diálogo (Esc ou clique fora) fecha e limpa a consulta', async () => {
    mountPalette();
    await open();
    await type('chines');
    await wrapper!.find('.dialog-esc').trigger('click');
    expect(useSearchPalette().isOpen.value).toBe(false);
    expect(useSearchPalette().query.value).toBe('');
  });

  it('os atalhos "/" e Ctrl+K abrem a busca de qualquer lugar; depois de desmontar, não mais', async () => {
    mountPalette();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', cancelable: true }));
    await flushPromises();
    expect(useSearchPalette().isOpen.value).toBe(true);
    closeSearch();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true }));
    expect(useSearchPalette().isOpen.value).toBe(true);

    closeSearch();
    wrapper!.unmount();
    wrapper = null;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', cancelable: true }));
    expect(useSearchPalette().isOpen.value).toBe(false);
  });
});
