// Arquivadas e lixeira (Fase 17, item 43): lista o que saiu do mural e traz de volta.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
  }),
}));

import TaskArchiveDialog from '~/features/tasks/components/modals/TaskArchiveDialog.vue';
import { ApiError } from '~/composables/api/http';
import { openTaskArchive, useTaskArchive } from '~/composables/useTaskArchive';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

const item = (id: string, name: string, extra: object = {}) => ({
  id,
  name,
  kind: 'quest',
  projectId: null,
  ...extra,
});
const view = {
  archived: [item('a', 'Antiga', { since: '2026-12-20', projectId: 'p1' })],
  trashed: [
    item('t', 'Apagada', { daysLeft: 12 }),
    item('u', 'Quase', { daysLeft: 1, projectId: 'p2' }),
  ],
};
const notices = () => useNotices().notices.value.map((n) => n.text);

async function open(data: unknown = view, error: unknown = null) {
  http.get.mockResolvedValue({ data, error });
  openTaskArchive();
  const wrapper = mount(TaskArchiveDialog, {
    global: { stubs: { VDialog: { template: '<div><slot /></div>' } } },
  });
  await flushPromises();
  return wrapper;
}
let reload: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  setActivePinia(createPinia());
  clearNotices();
  useTaskArchive().isOpen.value = false;
  http.get.mockReset();
  http.post.mockReset().mockResolvedValue({ data: {}, error: null });
  reload = vi.spyOn(useTaskStore(), 'loadTasks').mockResolvedValue(undefined);
  const projects = useProjectStore();
  vi.spyOn(projects, 'loadProjects').mockResolvedValue(undefined as never);
  projects.projects = [
    { _id: 'p1', name: 'TCC' },
    { _id: 'p2', name: 'Velho', status: 'archived' },
  ] as any;
});

describe('Arquivadas e lixeira', () => {
  it('mostra as duas listas, com o projeto e o prazo da lixeira', async () => {
    const wrapper = await open();
    const [archived, trash] = wrapper.findAll('.ta-section').map((s) => s.text());
    expect(archived).toContain('Antiga');
    expect(archived).toContain('TCC');
    expect(archived).toContain('desde 20/12/2026');
    expect(trash).toContain('some em 12 dias');
    expect(trash).toContain('some em 1 dia');
  });

  it('restaurar tira da lista, recarrega o mural e avisa', async () => {
    const wrapper = await open();
    await wrapper.find('[aria-label="Restaurar “Apagada”"]').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/task-archive/t/restore', {});
    expect(wrapper.text()).not.toContain('Apagada');
    expect(reload).toHaveBeenCalledWith(true);
    expect(notices()).toEqual(['“Apagada” voltou.']);
  });

  it('com o projeto arquivado, explica por que ela não aparece no mural', async () => {
    const wrapper = await open();
    await wrapper.find('[aria-label="Restaurar “Quase”"]').trigger('click');
    await flushPromises();
    expect(notices()[0]).toContain('o projeto dela está arquivado');
  });

  it('quando o servidor recusa, mostra o motivo e a tarefa continua na lista', async () => {
    const message = 'Este hábito já tem uma ocorrência aberta no mural.';
    http.post.mockResolvedValue({
      data: null,
      error: new ApiError(message, 409, { message }, false, message),
    });
    const wrapper = await open();
    await wrapper.find('[aria-label="Restaurar “Apagada”"]').trigger('click');
    await flushPromises();
    expect(notices()).toEqual([message]);
    expect(wrapper.text()).toContain('Apagada');
    expect(reload).not.toHaveBeenCalled();
  });

  it('vazia e fora do ar são coisas diferentes', async () => {
    const empty = await open({ archived: [], trashed: [] });
    expect(empty.text()).toContain('A lixeira está vazia.');
    useTaskArchive().isOpen.value = false;
    const down = await open(null, new Error('fora do ar'));
    expect(down.text()).toContain('Não foi possível abrir a lista agora.');
    expect(down.text()).not.toContain('A lixeira está vazia.');
  });
});
