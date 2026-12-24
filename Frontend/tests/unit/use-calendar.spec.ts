import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { commitAll } from '~/composables/ui/useUndo';
import { createPinia, setActivePinia } from 'pinia';
import { STAMP_MS, useCalendar } from '~/features/calendar/composables/useCalendar';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { useNotices, clearNotices } from '~/composables/ui/useNotice';
import { dayToDeadline } from '~/features/calendar/composables/calendarDays';

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));

vi.mock('~/composables/api/useApi', () => ({
  useApiResource: () => ({ list: vi.fn().mockResolvedValue({ data: [], error: null }) }),
  useApi: (path: string) => ({
    get: () => api.get(path),
    patch: (body?: unknown) => api.patch(path, body),
  }),
}));

describe('useCalendar', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    api.get.mockReset().mockResolvedValue({ data: [], error: null });
    api.patch.mockReset();
    clearNotices();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 10, 0)); // 16/12/2026, quarta
  });

  function setup(tasks: any[] = [], projects: any[] = []) {
    useTaskStore().tasks = tasks;
    useProjectStore().projects = projects;
    return useCalendar();
  }

  it('começa no mês e no dia de hoje', () => {
    const calendar = setup();
    expect(calendar.todayKey.value).toBe('2026-12-16');
    expect(calendar.selected.value).toBe('2026-12-16');
    expect(calendar.title.value).toBe('Dezembro 2026');
    expect(calendar.cells.value).toHaveLength(42);
  });

  it('navega por mês e por semana, e volta para hoje', () => {
    const calendar = setup();
    calendar.next();
    expect(calendar.title.value).toBe('Janeiro 2027');
    calendar.previous();
    calendar.previous();
    expect(calendar.title.value).toBe('Novembro 2026');

    calendar.goToday();
    calendar.setView('week');
    expect(calendar.cells.value).toHaveLength(7);
    expect(calendar.title.value).toBe('13 a 19 de dezembro 2026');
    calendar.next();
    expect(calendar.title.value).toBe('20 a 26 de dezembro 2026');
  });

  it('escolher um dia vizinho do mês leva a grade para o mês dele', () => {
    const calendar = setup();
    calendar.select('2027-01-03');
    expect(calendar.selected.value).toBe('2027-01-03');
    expect(calendar.title.value).toBe('Janeiro 2027');
  });

  it('a semana mostrada é a do dia escolhido', () => {
    const calendar = setup();
    calendar.select('2026-12-24');
    calendar.setView('week');
    expect(calendar.title.value).toBe('20 a 26 de dezembro 2026');
  });

  it('junta tarefas, prazos de projetos e ondas por dia', async () => {
    api.get.mockResolvedValue({
      data: [
        {
          projectId: 'p1',
          projectName: 'Chinês',
          color: '#c62828',
          waveNumber: 2,
          startDate: '2026-12-16T00:00:00.000Z',
          endDate: '2027-01-20T00:00:00.000Z',
          status: 'active',
        },
      ],
      error: null,
    });
    const calendar = setup(
      [{ _id: 't1', name: 'Ditado', deadline: '2026-12-16T00:00:00.000Z', priority: 4, project: 'p1' }],
      [{ _id: 'p1', name: 'Chinês', color: '#c62828', deadline: '2026-12-16T00:00:00.000Z' }],
    );
    await calendar.loadWaves();

    expect(api.get).toHaveBeenCalledWith('/calendar/waves?from=2026-11-29&to=2027-01-09');
    expect(calendar.selectedItems.value.map((i) => i.kind)).toEqual(['deadline', 'wave-start', 'task']);
    expect(calendar.upcoming.value.map((g) => g.day)).toEqual(['2026-12-16']);
  });

  it('uma resposta atrasada de outro mês não sobrescreve a atual', async () => {
    let answerDecember!: (value: unknown) => void;
    const january = {
      projectId: 'p1',
      projectName: 'Atual',
      color: '#000',
      waveNumber: 1,
      startDate: '2027-01-05T00:00:00.000Z',
      endDate: '2027-01-30T00:00:00.000Z',
      status: 'planned',
    };
    // dezembro demora; janeiro responde na hora
    api.get.mockImplementation((path: string) =>
      path.includes('from=2026-11-29')
        ? new Promise((resolve) => (answerDecember = resolve))
        : Promise.resolve({ data: [january], error: null }),
    );
    const calendar = setup();
    const december = calendar.loadWaves();
    calendar.next();
    await nextTick(); // o próprio calendário pede as ondas do mês novo
    await vi.advanceTimersByTimeAsync(0);
    expect(calendar.waves.value).toHaveLength(1);

    answerDecember({ data: [], error: null });
    await december;

    expect(calendar.waves.value).toHaveLength(1);
    expect(calendar.waves.value[0]!.projectName).toBe('Atual');
  });

  it('se as ondas falharem, a tela segue só com o resto', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    api.get.mockResolvedValue({ data: null, error: new Error('fora do ar') });
    const calendar = setup([{ _id: 't1', name: 'Ditado', deadline: '2026-12-16T00:00:00.000Z' }]);
    await calendar.loadWaves();

    expect(calendar.waves.value).toEqual([]);
    expect(calendar.selectedItems.value).toHaveLength(1);
    error.mockRestore();
  });

  describe('reagendar', () => {
    const task = () => ({
      _id: 't1',
      name: 'Ditado',
      deadline: '2026-12-16T00:00:00.000Z',
      priority: 3,
    });

    it('grava o novo prazo ao meio-dia e avisa', async () => {
      api.patch.mockResolvedValue({
        data: { ...task(), deadline: dayToDeadline('2026-12-22') },
        error: null,
      });
      const calendar = setup([task()]);

      expect(await calendar.reschedule('t1', '2026-12-22')).toBe(true);

      expect(api.patch).toHaveBeenCalledWith('/tasks/t1', { deadline: dayToDeadline('2026-12-22') });
      expect(calendar.itemsOf('2026-12-22').map((i) => i.id)).toEqual(['t1']);
      expect(calendar.itemsOf('2026-12-16')).toEqual([]);
      expect(useNotices().notices.value.at(-1)!.type).toBe('success');
    });

    it('o selo fica carimbado por um instante depois de mover ou concluir, e só quando deu certo', async () => {
      api.patch.mockResolvedValue({
        data: { ...task(), deadline: dayToDeadline('2026-12-22') },
        error: null,
      });
      const calendar = setup([task()]);

      await calendar.reschedule('t1', '2026-12-22');
      expect(calendar.stamped.value).toEqual(['t1']);
      vi.advanceTimersByTime(STAMP_MS);
      expect(calendar.stamped.value).toEqual([]);

      api.patch.mockResolvedValue({ data: null, error: new Error('500') });
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      await calendar.reschedule('t1', '2026-12-25');
      expect(calendar.stamped.value).toEqual([]);
      error.mockRestore();
    });

    it('com o selo desligado, concluir não carimba e mudar o prazo carimba', async () => {
      useSettings().settings.value = { microCelebrationEnabled: false };
      api.patch.mockResolvedValue({ data: task(), error: null });
      const calendar = setup([task()]);
      await calendar.conclude('t1');
      expect(calendar.stamped.value).toEqual([]);
      await commitAll();
      await calendar.reschedule('t1', '2026-12-22');
      expect(calendar.stamped.value).toEqual(['t1']);
      resetSettingsState();
    });

    it('volta ao prazo antigo e avisa do erro quando o servidor recusa', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      api.patch.mockResolvedValue({ data: null, error: new Error('500') });
      const calendar = setup([task()]);

      expect(await calendar.reschedule('t1', '2026-12-22')).toBe(false);

      expect(calendar.itemsOf('2026-12-16').map((i) => i.id)).toEqual(['t1']);
      expect(calendar.itemsOf('2026-12-22')).toEqual([]);
      expect(useNotices().notices.value.at(-1)!.type).toBe('error');
      error.mockRestore();
    });

    it('não mexe em missão concluída nem chama o servidor à toa', async () => {
      const calendar = setup([
        { ...task(), isConcluded: true },
        { ...task(), _id: 't2', deadline: '2026-12-22T00:00:00.000Z' },
      ]);

      expect(await calendar.reschedule('t1', '2026-12-22')).toBe(false);
      expect(await calendar.reschedule('t2', '2026-12-22')).toBe(false); // já é esse dia
      expect(await calendar.reschedule('nao-existe', '2026-12-22')).toBe(false);

      expect(api.patch).not.toHaveBeenCalled();
    });
  });
});
