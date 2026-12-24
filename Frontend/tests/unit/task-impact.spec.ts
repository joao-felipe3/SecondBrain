import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { announcePostponed, confirmTaskDeletion } from '~/composables/useTaskImpact';
import { answerConfirm, useConfirmState } from '~/composables/ui/useConfirm';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => api.get(path),
    patch: (body: unknown) => api.patch(path, body),
  }),
}));

const dependent = (id: string, name: string, deadline: string | null = null) => ({
  id,
  name,
  deadline,
  direct: true,
});
const impact = (dependents: unknown[] = [], subtasks: unknown[] = []) => ({
  data: { taskId: 'a', dependents, subtasks },
  error: null,
});
const notices = () => useNotices().notices.value.map((n) => n.text);

beforeEach(() => {
  vi.useFakeTimers();
  setActivePinia(createPinia());
  clearNotices();
  api.get.mockReset().mockResolvedValue(impact());
  api.patch.mockReset();
});

describe('Excluir: pergunta com o impacto', () => {
  const ask = async () => {
    const answer = confirmTaskDeletion('a', 'Ler o edital');
    await vi.advanceTimersByTimeAsync(0);
    return { answer, message: useConfirmState().question.value!.message };
  };

  it('lista quem depende da tarefa e as subtarefas', async () => {
    api.get.mockResolvedValue(
      impact([dependent('b', 'Resumo'), dependent('c', 'Simulado')], [{ id: 's', name: 'Parte 1' }]),
    );
    const { answer, message } = await ask();
    expect(api.get).toHaveBeenCalledWith('/tasks/a/impact');
    expect(message).toContain(
      '2 missões dependem dela, direta ou indiretamente: “Resumo” e “Simulado”.',
    );
    expect(message).toContain('1 subtarefa fica sem a missão principal: “Parte 1”.');
    answerConfirm(true);
    await expect(answer).resolves.toBe(true);
  });

  it('sem impacto, só confirma; cancelar devolve não', async () => {
    const { answer, message } = await ask();
    expect(message).toBe('“Ler o edital” vai para a lixeira. Dá para restaurar por 30 dias.');
    answerConfirm(false);
    await expect(answer).resolves.toBe(false);
  });

  it('se a consulta falha, diz que não verificou em vez de dizer que está tudo bem', async () => {
    api.get.mockResolvedValue({ data: null, error: new Error('fora do ar') });
    const { message } = await ask();
    expect(message).toContain('Não foi possível verificar');
    answerConfirm(false);
  });
});

describe('Adiar: aviso que não bloqueia', () => {
  const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString();

  it('avisa quem espera e destaca quem vence antes', async () => {
    api.get.mockResolvedValue(
      impact([dependent('c', 'Simulado'), dependent('b', 'Resumo', noon('2026-12-23'))]),
    );
    announcePostponed({ id: 'a', name: 'Ler', deadline: noon('2026-12-26') });
    await vi.advanceTimersByTimeAsync(400);
    expect(notices()).toEqual([
      '“Ler” foi adiada e 2 missões esperam por ela: “Resumo” (vence antes, 23/12), “Simulado”.',
    ]);
  });

  it('em lote rende um aviso só, sem citar as que foram adiadas juntas', async () => {
    api.get.mockImplementation(async (path: string) =>
      path.includes('/a/') ? impact([dependent('b', 'B'), dependent('c', 'C')]) : impact(),
    );
    announcePostponed({ id: 'a', name: 'A', deadline: noon('2026-12-26') });
    announcePostponed({ id: 'b', name: 'B', deadline: noon('2026-12-26') });
    await vi.advanceTimersByTimeAsync(400);
    expect(notices()).toEqual(['2 missões foram adiadas e 1 missão espera por elas: “C”.']);
  });

  it('ninguém depende: nenhum aviso', async () => {
    announcePostponed({ id: 'a', name: 'A', deadline: noon('2026-12-26') });
    await vi.advanceTimersByTimeAsync(400);
    expect(notices()).toEqual([]);
  });

  it('a store avisa só quando o servidor contou o adiamento', async () => {
    const store = useTaskStore();
    store.tasks = [{ _id: 'a', name: 'A', postponeCount: 1 }] as any;
    const deadline = noon('2026-12-26');

    api.patch.mockResolvedValue({
      data: { id: 'a', name: 'A', postponeCount: 1, deadline },
      error: null,
    });
    await store.updateTask('a', { deadline });
    await vi.advanceTimersByTimeAsync(400);
    expect(api.get).not.toHaveBeenCalled();

    api.patch.mockResolvedValue({
      data: { id: 'a', name: 'A', postponeCount: 2, deadline },
      error: null,
    });
    await store.updateTask('a', { deadline });
    await vi.advanceTimersByTimeAsync(400);
    expect(api.get).toHaveBeenCalledWith('/tasks/a/impact');
  });
});
