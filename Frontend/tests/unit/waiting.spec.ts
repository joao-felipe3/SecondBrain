// Fase 17B, item 24: a tarefa que aguarda alguém ou algo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { matchesTaskFilters } from '~/composables/utils/taskFilters';
import { followUpReminders } from '~/composables/utils/reminders';
import { followUpDue, followUpText, isOutOfPlay } from '~/composables/utils/waiting';
import { taskItems } from '~/features/calendar/composables/calendarDays';
import { isTaskLate } from '~/features/tasks/composables/cardAccents';
import { countDoing, withoutArchivedOpenTasks } from '~/features/tasks/composables/kanbanRules';
import { stateText } from '~/features/tasks/composables/taskRow';
import TaskWaitingBox from '~/features/tasks/components/panels/TaskWaitingBox.vue';
import TaskPreview from '~/features/tasks/components/board/TaskPreview.vue';
import { useTaskStore } from '~/stores/task';
import { draftOwner } from '../mocks/taskDraft';
import type { TaskLike } from '~/models/Task';

const http = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: http.apiRequest,
}));

const TODAY = '2026-12-16';
const waiting = (followUpOn?: string, over: Record<string, unknown> = {}): TaskLike => ({
  _id: 't1',
  name: 'Assinar o contrato',
  status: 'doing' as const,
  deadline: '2026-12-10T12:00:00.000Z',
  shelf: 'waiting',
  waiting: { for: 'o cartório', since: '2026-12-09', ...(followUpOn ? { followUpOn } : {}) },
  ...over,
});
let wrapper: VueWrapper | null = null;

beforeEach(() => {
  setActivePinia(createPinia());
  http.apiRequest.mockReset().mockResolvedValue([]);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 10, 0));
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.useRealTimers();
});

describe('enquanto espera', () => {
  it('não está atrasada, não conta como em andamento e sai das listas de fazer, mas fica no mural', () => {
    const task = waiting(undefined, { late: true });
    expect(isTaskLate(task)).toBe(false);
    expect(countDoing([task])).toBe(0);
    expect(isOutOfPlay(task)).toBe(true);
    expect(withoutArchivedOpenTasks([task], new Set())).toEqual([task]);
    expect(isOutOfPlay({ ...task, isConcluded: true })).toBe(false);
  });

  it('o filtro "Aguardando" a acha, e o de atrasadas não', () => {
    const match = (filters: object) => matchesTaskFilters(waiting(), filters, TODAY);
    expect(match({ statusFilter: 'waiting' })).toBe(true);
    expect(match({ statusFilter: 'doing' })).toBe(true);
    expect(match({ statusFilter: 'todo' })).toBe(false);
    expect(match({ dueFilter: 'overdue' })).toBe(false);
    expect(matchesTaskFilters({ status: 'doing' }, { statusFilter: 'waiting' }, TODAY)).toBe(false);
  });

  it.each([
    [undefined, ''],
    [TODAY, 'Cobrar hoje'],
    ['2026-12-17', 'Cobrar amanhã'],
    ['2026-12-30', 'Cobrar 30/12'],
    ['2026-12-14', 'Cobrar desde 14/12'],
  ])('dia de cobrar %s: "%s"', (day, text) => {
    expect(followUpText(waiting(day), TODAY)).toBe(text);
    expect(followUpDue(waiting(day), TODAY)).toBe(!!day && day <= TODAY);
  });

  it('na linha do celular, diz de quem depende no lugar do prazo', () => {
    expect(stateText(waiting(TODAY))).toBe('Aguardando o cartório · cobrar hoje');
  });

  it('no calendário aparece no dia de cobrar, e não no do prazo', () => {
    expect(taskItems([waiting('2026-12-30')], [])).toMatchObject([
      { day: '2026-12-30', title: 'Cobrar o cartório: Assinar o contrato' },
    ]);
    expect(taskItems([waiting()], [])).toEqual([]);
  });

  it('o aviso sai só no dia de cobrar, a partir da hora', () => {
    const tasks = [waiting(TODAY), waiting('2026-12-15'), waiting(), { _id: 'x', deadline: TODAY }];
    expect(followUpReminders(tasks, TODAY, 8, 9)).toEqual([]);
    expect(followUpReminders(tasks, TODAY, 9, 9)).toEqual([tasks[0]]);
  });
});

describe('TaskWaitingBox', () => {
  const press = async (text: string) => {
    await wrapper!
      .findAll('button')
      .find((button) => button.text().includes(text))!
      .trigger('click');
    await flushPromises();
  };
  const open = (task: any) => {
    useTaskStore().tasks = [{ ...task }];
    const { task: shown, provide } = draftOwner(task);
    return (wrapper = mount(TaskWaitingBox, { props: { task: shown }, global: { provide } }));
  };

  it('põe em espera, e o rascunho da folha acompanha', async () => {
    const task: any = { _id: 't1', name: 'Assinar', deadline: 'escolhido e não salvo' };
    open(task);
    await press('Depende de alguém');
    await wrapper!.get('form').trigger('submit');
    expect(wrapper!.get('[role="alert"]').text()).toContain('de quem');

    http.apiRequest.mockResolvedValue(waiting('2026-12-30'));
    await wrapper!.get('input[type="text"]').setValue('o cartório');
    await wrapper!.get('input[type="date"]').setValue('2026-12-30');
    await wrapper!.get('form').trigger('submit');
    await flushPromises();
    expect(http.apiRequest).toHaveBeenCalledWith('/task-waiting/t1', {
      method: 'PUT',
      body: { for: 'o cartório', followUpOn: '2026-12-30', today: TODAY },
    });
    expect(task).toMatchObject({ shelf: 'waiting', deadline: 'escolhido e não salvo' });
    expect(useTaskStore().tasks[0]!.shelf).toBe('waiting');
  });

  it('"Chegou" traz de volta, com o prazo novo também no rascunho', async () => {
    const task: any = waiting('2026-12-30');
    open(task);
    expect(wrapper!.text()).toContain('Aguardando o cartório desde 09/12. Cobrar 30/12.');
    http.apiRequest.mockResolvedValue({ _id: 't1', deadline: '2026-12-16T15:00:00.000Z' });
    await press('Chegou');
    expect(task).toMatchObject({ shelf: undefined, deadline: '2026-12-16T15:00:00.000Z' });
    expect(wrapper!.text()).toContain('Depende de alguém');
  });

  it('hábito, concluída e tarefa nova não têm a caixa', () => {
    for (const task of [
      { _id: 'a', microTaskType: 'habit' },
      { _id: 'a', isConcluded: true },
      { name: 'nova' },
    ]) {
      expect(open(task).find('section').exists()).toBe(false);
    }
  });
});

describe('cartão do mural', () => {
  it('mostra quem falta e quando cobrar, sem ameaça, e tem o "Chegou"', async () => {
    useTaskStore().tasks = [waiting(TODAY)] as any;
    wrapper = mount(TaskPreview, {
      props: { task: waiting(TODAY) },
      global: { stubs: { TaskThreatBadge: true, SvgEffortButton: true, VImg: true, CrestIcon: true } },
    });
    expect(wrapper.text()).toContain('Aguardando o cartório');
    expect(wrapper.text()).toContain('Cobrar hoje');
    expect(wrapper.text()).not.toContain('Atrasada');
    expect(wrapper.find('task-threat-badge-stub').exists()).toBe(false);
    http.apiRequest.mockResolvedValue({ _id: 't1', name: 'Assinar o contrato' });
    await wrapper.get('.start-help').trigger('click');
    await flushPromises();
    expect(useTaskStore().tasks[0]!.shelf).toBeUndefined();
  });
});
