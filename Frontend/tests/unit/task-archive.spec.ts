// Um dia e lixeira (Fase 17, item 43; Fase 17B, item 20): o que foi guardado para depois e o que foi apagado.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
    remove: () => http.remove(path),
  }),
}));

import TaskArchiveDialog from '~/features/tasks/components/modals/TaskArchiveDialog.vue';
import { ApiError } from '~/composables/api/http';
import { openTaskArchive, useTaskArchive } from '~/composables/useTaskArchive';
import { resetSomeday, useSomeday } from '~/composables/useSomeday';
import { commitAll } from '~/composables/ui/useUndo';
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
const someday = [
  { id: 's', kind: 'thought', name: 'Ideia solta', projectId: null, since: '2026-12-21' },
  { id: 'a', kind: 'task', name: 'Antiga', projectId: 'p1', since: '2026-12-20' },
];
const view = {
  trashed: [
    item('t', 'Apagada', { daysLeft: 12 }),
    item('u', 'Quase', { daysLeft: 1, projectId: 'p2' }),
  ],
};
const notices = () => useNotices().notices.value.map((n) => n.text);

async function open(
  data: { trashed: unknown[]; items?: unknown[] } | null = { ...view, items: someday },
  error: unknown = null,
) {
  http.get.mockImplementation(async (path: string) => ({
    data: data && (path === '/someday' ? { items: data.items ?? [] } : { trashed: data.trashed }),
    error,
  }));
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
  resetSomeday();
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

describe('Um dia e lixeira', () => {
  it('mostra as duas listas, com o projeto e o prazo da lixeira', async () => {
    const wrapper = await open();
    const [stored, trash] = wrapper.findAll('.ta-section').map((s) => s.text());
    expect(stored).toContain('Ideia solta');
    expect(stored).toContain('Da Descarga · desde 21/12/2026');
    expect(stored).toContain('TCC · desde 20/12/2026');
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
    const empty = await open({ trashed: [] });
    expect(empty.text()).toContain('Nada guardado para depois.');
    expect(empty.text()).toContain('A lixeira está vazia.');
    useTaskArchive().isOpen.value = false;
    const down = await open(null, new Error('fora do ar'));
    expect(down.text()).toContain('Não foi possível abrir a lixeira agora.');
    expect(down.text()).not.toContain('A lixeira está vazia.');
  });

  it('a tarefa volta ao mural e o pensamento volta à Entrada da Descarga', async () => {
    const wrapper = await open();
    await wrapper.find('[aria-label="Trazer de volta “Antiga”"]').trigger('click');
    await flushPromises();
    await wrapper.find('[aria-label="Trazer de volta “Ideia solta”"]').trigger('click');
    await flushPromises();
    expect(http.post.mock.calls.map(([path]) => path)).toEqual([
      '/task-archive/a/restore',
      '/someday/thoughts/s/return',
    ]);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(notices()).toEqual([
      '“Antiga” voltou ao mural.',
      '“Ideia solta” voltou para a Entrada da Descarga.',
    ]);
    expect(useSomeday().items.value).toEqual([]);
  });

  it('apagar espera o "Desfazer"; se falhar, o item volta à lista', async () => {
    const remove = vi.spyOn(useTaskStore(), 'deleteTask').mockResolvedValue(true as never);
    const wrapper = await open();
    const drop = () => wrapper.find('[aria-label="Apagar “Antiga”"]').trigger('click');
    await drop();
    expect(wrapper.text()).not.toContain('Antiga');
    useNotices().notices.value.at(-1)!.action!.run();
    await flushPromises();
    expect(wrapper.text()).toContain('Antiga');
    expect(remove).not.toHaveBeenCalled();

    remove.mockResolvedValueOnce(false as never);
    await drop();
    await commitAll();
    await flushPromises();
    expect(wrapper.text()).toContain('Antiga');

    await drop();
    await commitAll();
    await flushPromises();
    expect(remove).toHaveBeenLastCalledWith('a');
    expect(wrapper.text()).not.toContain('Antiga');
  });
});
