import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import { checkConnection, watchConnection } from '~/composables/offline/connection';
import { apiRequest } from '~/composables/api/http';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { commitAll } from '~/composables/ui/useUndo';
import { lastUndone } from '~/stores/task.held';
import { useTaskStore } from '~/stores/task';
import type { Task } from '~/models/Task';

const ID = '507f1f77bcf86cd799439011';
const JOURNAL = 'secondbrain:undo:completions';
const server = vi.fn();

const task = (over: Partial<Task> = {}) =>
  ({ _id: ID, name: 'Ler o capítulo', status: 'doing', isConcluded: false, ...over }) as Task;
const sent = () =>
  server.mock.calls.map(([url, options]) => `${options.method} ${new URL(url).pathname}`);
const undoButton = () => useNotices().notices.value.find((n) => n.action)?.action;
const shown = () => useTaskStore().tasks[0]!;

beforeEach(() => {
  vi.useFakeTimers();
  setActivePinia(createPinia());
  window.localStorage.clear();
  watchConnection(null);
  server.mockReset().mockImplementation(async (url: string, options: { method: string }) => {
    if (url.endsWith('/conclude')) return task({ status: 'done', isConcluded: true });
    if (url.endsWith('/tasks') && options.method === 'GET') return [task()];
    return {};
  });
  vi.stubGlobal('$fetch', server);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  useTaskStore().tasks = [task()];
});

afterEach(async () => {
  await commitAll();
  clearNotices();
  watchConnection(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Concluir com "Desfazer"', () => {
  it('aparece concluída já, e o servidor só sabe quando o prazo acaba', async () => {
    expect(await useTaskStore().concludeTask(ID)).toMatchObject({ isConcluded: true, status: 'done' });
    expect(shown()).toMatchObject({ isConcluded: true, status: 'done' });
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1500);
    expect(sent()).toContain(`PATCH /tasks/${ID}/conclude`);
    expect(undoButton()).toBeUndefined();
    expect(JSON.parse(window.localStorage.getItem(JOURNAL)!)).toEqual([]);
  });

  it('desfeita no prazo, volta como estava e o servidor nunca soube', async () => {
    await useTaskStore().setTaskStatus(ID, 'done');
    undoButton()!.run();
    expect(shown()).toMatchObject({ isConcluded: false, status: 'doing' });
    expect(lastUndone.value).toEqual({ id: ID });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent()).toEqual([]);
    expect(useNotices().notices.value).toEqual([]);
    // e dá para concluir de novo
    await useTaskStore().concludeTask(ID);
    await commitAll();
    expect(sent()).toContain(`PATCH /tasks/${ID}/conclude`);
  });

  it('a lista que chega no meio do prazo não reabre a tarefa, mas o que mudou nela vale ao desfazer', async () => {
    await useTaskStore().concludeTask(ID);
    server.mockResolvedValueOnce([task({ name: 'Ler o capítulo 2' })]);
    await useTaskStore().loadTasks(true);
    expect(shown().isConcluded).toBe(true);
    undoButton()!.run();
    expect(shown()).toMatchObject({ isConcluded: false, name: 'Ler o capítulo 2' });
  });

  it('desmarcar a missão no prazo é desfazer', async () => {
    useTaskStore().tasks = [task({ status: 'todo' })];
    await useTaskStore().setTaskStatus(ID, 'done');
    expect((await useTaskStore().setTaskStatus(ID, 'todo')).success).toBe(true);
    expect(shown().isConcluded).toBe(false);
    expect(sent()).toEqual([]);
  });

  it('se o servidor recusa, a tarefa volta e a pessoa fica sabendo', async () => {
    server.mockRejectedValue(Object.assign(new Error('500'), { statusCode: 500 }));
    await useTaskStore().concludeTask(ID);
    await commitAll();
    expect(shown().isConcluded).toBe(false);
    expect(useNotices().notices.value.at(-1)!.text).toContain('Não foi possível concluir');
  });

  it('com passo aberto no checklist, recusa na hora, diz o motivo e o servidor nem é chamado', async () => {
    const checklist = [{ item: 'Resumo', completed: false, order: 0 }];
    useTaskStore().tasks = [task({ checklist })];
    expect(await useTaskStore().concludeTask(ID)).toBeNull();
    expect((await useTaskStore().setTaskStatus(ID, 'done')).error).toContain(
      'Checklist incompleto: 0/1',
    );
    expect(shown().isConcluded).toBe(false);
    expect(undoButton()).toBeUndefined();
    expect(useNotices().notices.value.at(-1)!.text).toContain('Checklist incompleto: 0/1');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent()).toEqual([]);

    useTaskStore().tasks = [task({ checklist: [{ item: 'Resumo', completed: true, order: 0 }] })];
    expect(await useTaskStore().concludeTask(ID)).toMatchObject({ isConcluded: true });
  });

  it('hábito conclui com o checklist aberto', async () => {
    const checklist = [{ item: 'Alongar', completed: false, order: 0 }];
    useTaskStore().tasks = [task({ checklist, microTaskType: 'habit' })];
    expect(await useTaskStore().concludeTask(ID)).toMatchObject({ isConcluded: true });
  });

  it('se só o servidor sabe do passo aberto, o aviso traz o motivo dele', async () => {
    const message = 'Checklist incompleto: 1/2 (50%).';
    server.mockRejectedValue(Object.assign(new Error('409'), { statusCode: 409, data: { message } }));
    await useTaskStore().concludeTask(ID);
    await commitAll();
    expect(shown().isConcluded).toBe(false);
    expect(useNotices().notices.value.at(-1)!.text).toContain(message);
  });

  it.each([
    ['mexer na mesma tarefa', `/tasks/${ID}/completion-feedback`],
    ['apagar a mesma tarefa', `/tasks/item/${ID}`],
    ['fechar o dia', '/closing/u/close'],
    ['sair da conta', '/auth/logout'],
  ])('%s confirma a conclusão antes', async (_, path) => {
    await useTaskStore().concludeTask(ID);
    await apiRequest(path, { method: 'POST' });
    expect(sent().filter((call) => /conclude|POST/.test(call))).toEqual([
      `PATCH /tasks/${ID}/conclude`,
      `POST ${path}`,
    ]);
  });

  it('mexer em outra tarefa não acaba com o prazo', async () => {
    await useTaskStore().concludeTask(ID);
    await apiRequest('/tasks/507f1f77bcf86cd799439012', { method: 'PATCH', body: {} });
    expect(undoButton()).toBeDefined();
  });

  it('a página que vai para o fundo envia na hora, e o pedido sobrevive ao fechamento', async () => {
    await useTaskStore().concludeTask(ID);
    window.dispatchEvent(new Event('pagehide'));
    await flushPromises();
    const call = server.mock.calls.find(([url]) => url.endsWith('/conclude'))!;
    expect(call[1].keepalive).toBe(true);
  });

  it('sem internet, avisa logo em vez de fingir que concluiu', async () => {
    watchConnection(async () => false);
    await checkConnection();
    server.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await useTaskStore().concludeTask(ID)).toBeNull();
    expect(shown().isConcluded).toBe(false);
  });

  it('o que uma página morta não enviou sai na próxima abertura; sem resposta, continua anotado', async () => {
    const note = [{ id: ID, at: Date.now() - 60_000 }];
    window.localStorage.setItem(JOURNAL, JSON.stringify(note));
    server.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await useTaskStore().sendLeftBehind();
    expect(JSON.parse(window.localStorage.getItem(JOURNAL)!)).toEqual(note);
    await useTaskStore().sendLeftBehind();
    expect(JSON.parse(window.localStorage.getItem(JOURNAL)!)).toEqual([]);
  });

  it('a conclusão ainda no prazo em outra aba não é enviada por esta', async () => {
    window.localStorage.setItem(JOURNAL, JSON.stringify([{ id: ID, at: Date.now() }]));
    await useTaskStore().sendLeftBehind();
    expect(sent()).toEqual([]);
  });
});
