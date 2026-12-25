// Fase 17B, itens 22 e 23: modo ausência e a volta depois de sumir.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/composables/api/http', async (original) => ({
  ...(await original<typeof import('~/composables/api/http')>()),
  apiRequest: request,
}));

import { ApiError } from '~/composables/api/http';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { resetRemindersState, useReminders } from '~/composables/useReminders';
import { absences, dueAfterAbsence } from '~/composables/utils/absence';
import { suggestDay } from '~/composables/utils/dayPlan';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import { dueReminders } from '~/composables/utils/reminders';
import { daysUntilDue, dueMoment, isOverdue } from '~/composables/utils/taskDates';
import AbsenceRibbon from '~/features/absence/components/AbsenceRibbon.vue';
import AbsenceSettings from '~/features/absence/components/AbsenceSettings.vue';
import ComebackDialog from '~/features/absence/components/ComebackDialog.vue';
import {
  defaultFate,
  dueWithin,
  fatesFor,
  focusOptions,
  nextMonday,
  overdueOnReturn,
  settle,
} from '~/features/absence/composables/comebackPlan';
import {
  absencesKnown,
  resetAbsence,
  restoredText,
  startAbsence,
  useAbsence,
} from '~/features/absence/composables/useAbsence';
import { dueText } from '~/features/tasks/composables/taskRow';
import { useTaskStore } from '~/stores/task';

/** quinta-feira */
const TODAY = '2026-12-24';
const PERIOD = { id: 'p1', from: '2026-12-20', to: '2026-12-27' };
const task = (name: string, day: string | null, extra: object = {}): any => ({
  _id: name,
  name,
  status: 'todo',
  deadline: day && dayToDeadline(day),
  ...extra,
});
const view = (extra: object = {}) => ({ periods: [], comeback: null, ...extra });
const notices = () => useNotices().notices.value.map((n) => n.text);
const sent = (path: string) =>
  request.mock.calls.filter(([called]) => called === path).map(([, options]) => options);
const button = (within: VueWrapper, text: string) =>
  within.findAll('button').find((b) => b.text() === text)!;

let wrapper: VueWrapper | null = null;
let stop: (() => void) | null = null;
let reload: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  setActivePinia(createPinia());
  resetAbsence();
  clearNotices();
  localStorage.clear();
  request.mockReset().mockResolvedValue(view());
  const store = useTaskStore();
  reload = vi.spyOn(store, 'loadTasks').mockResolvedValue(undefined);
  vi.spyOn(store, 'loadHabitsDashboard').mockResolvedValue(undefined as never);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 24, 10, 0));
  resetAbsence();
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  stop?.();
  stop = null;
  resetAbsence();
  vi.useRealTimers();
});

describe('prazo dentro de uma ausência', () => {
  beforeEach(() => {
    absences.value = [PERIOD];
  });

  it('vale no primeiro dia de volta, e o prazo gravado continua o mesmo', () => {
    const inside = task('Relatório', '2026-12-22');
    expect(dueAfterAbsence('2026-12-22')).toBe('2026-12-28');
    expect(dueAfterAbsence('2026-12-19')).toBe('2026-12-19');
    expect(isOverdue(inside, TODAY)).toBe(false);
    expect(daysUntilDue(inside, '2026-12-28')).toBe(0);
    expect(isOverdue(inside, '2026-12-29')).toBe(true);
    expect(dueMoment(inside)!.getDate()).toBe(28);
    // "Terça" seria a que já passou
    expect(dueText(inside, new Date())).toBe('22/12');
  });

  it('o aviso de prazo sai na volta, e nenhum dia de ausência é sugerido', () => {
    const inside = task('Relatório', '2026-12-22');
    expect(dueReminders([inside], '2026-12-22', 12, 9, 0)).toEqual([]);
    expect(dueReminders([inside], '2026-12-28', 12, 9, 0)).toHaveLength(1);
    expect(suggestDay(inside, [], TODAY, 240)).toBe('2026-12-28');
  });

  it('os avisos do app param nesses dias', () => {
    const { tick } = useReminders();
    vi.setSystemTime(new Date(2026, 11, 24, 23, 0));
    resetRemindersState(0);
    tick();
    expect(notices()).toEqual([]);
    absences.value = [];
    tick();
    expect(notices().length).toBeGreaterThan(0);
  });
});

describe('contas da volta', () => {
  const tasks = [
    task('Nova', '2026-12-23'),
    task('Antiga', '2026-12-10'),
    task('Feita', '2026-12-10', { isConcluded: true }),
    task('Guardada', '2026-12-10', { shelf: 'parked' }),
    task('Espera', '2026-12-10', { shelf: 'waiting', waiting: { for: 'Ana' } }),
    task('Molde', '2026-12-10', { recurringRule: 'daily', isRecurringInstance: false }),
    task('Correr', '2026-12-22', { parentRecurringId: 's', isRecurringInstance: true }),
    task('Livre', null),
  ];
  const names = (list: any[]) => list.map((t) => t.name);

  it('lista o que venceu e o que venceria, da mais antiga para a mais nova', () => {
    expect(names(overdueOnReturn(tasks, TODAY))).toEqual(['Antiga', 'Correr', 'Nova']);
    expect(names(dueWithin(tasks, { from: '2026-12-22', to: '2026-12-23' }))).toEqual([
      'Correr',
      'Nova',
    ]);
  });

  it('o hábito não é foco, não perde a data nem é arquivado', () => {
    expect(names(focusOptions(tasks, TODAY))).toEqual(['Antiga', 'Nova', 'Livre']);
    const habit = tasks[6];
    expect(fatesFor(habit)).toEqual(['today', 'monday', 'keep']);
    expect(defaultFate(habit, 'archive')).toBe('today');
    expect(defaultFate(tasks[0], 'archive')).toBe('archive');
  });

  it('a próxima segunda nunca é hoje', () => {
    expect(nextMonday(TODAY)).toBe('2026-12-28');
    expect(nextMonday('2026-12-27')).toBe('2026-12-28');
    expect(nextMonday('2026-12-28')).toBe('2027-01-04');
  });

  it('separa as escolhas no formato do servidor', () => {
    const fates = ['today', 'monday', 'undated', 'archive', 'keep'] as const;
    expect(
      settle(
        fates.map((fate) => ({ task: { _id: fate }, fate })),
        TODAY,
      ),
    ).toEqual({
      moves: [
        { taskId: 'today', to: TODAY },
        { taskId: 'monday', to: '2026-12-28' },
        { taskId: 'undated', to: null },
      ],
      archiveTaskIds: ['archive'],
    });
  });

  it('diz o que voltou, e nada quando nada voltou', () => {
    expect(restoredText({ hp: 40, streak: 12 })).toBe('40 de vida e a sequência de 12 dias');
    expect(restoredText({ hp: 0, streak: 1 })).toBe('a sequência de 1 dia');
    expect(restoredText({ hp: 0, streak: null })).toBe('');
    expect(restoredText(undefined)).toBe('');
  });
});

describe('visita do dia', () => {
  const use = async () => {
    window.dispatchEvent(new Event('pointerdown'));
    await flushPromises();
  };

  it('avisa uma vez por dia, e de novo quando o dia vira com o app aberto', async () => {
    stop = startAbsence();
    await flushPromises();
    await use();
    expect(sent('/absences/visit')).toHaveLength(1);
    expect(sent('/absences/visit')[0].body).toEqual({
      tzOffsetMinutes: new Date().getTimezoneOffset(),
    });
    vi.setSystemTime(new Date(2026, 11, 25, 8, 0));
    await use();
    expect(sent('/absences/visit')).toHaveLength(2);
    expect(useAbsence().today.value).toBe('2026-12-25');
  });

  it('os avisos esperam os períodos, ou a falta deles', async () => {
    let known = false;
    void absencesKnown().then(() => (known = true));
    await flushPromises();
    expect(known).toBe(false);
    request.mockRejectedValue(new ApiError('sem rede', 0));
    stop = startAbsence();
    await flushPromises();
    expect(known).toBe(true);
  });

  it('sem servidor, tenta de novo depois, sem insistir a cada toque', async () => {
    request.mockRejectedValue(new ApiError('sem rede', 0));
    stop = startAbsence();
    await flushPromises();
    await use();
    expect(sent('/absences/visit')).toHaveLength(1);
    vi.setSystemTime(new Date(2026, 11, 24, 10, 2));
    request.mockResolvedValue(view({ periods: [PERIOD] }));
    await use();
    expect(sent('/absences/visit')).toHaveLength(2);
    expect(absences.value).toEqual([PERIOD]);
  });
});

describe('ComebackDialog', () => {
  const GAP = { from: '2026-12-19', to: '2026-12-23', reason: 'unused' };
  const open = async (comeback: object = GAP, tasks?: any[]) => {
    useTaskStore().tasks = tasks ?? [
      task('Relatório', '2026-12-20'),
      task('Conta', '2026-12-21'),
      task('Correr', '2026-12-22', { parentRecurringId: 's' }),
      task('Ler', null),
      task('Limpar', null),
    ];
    request.mockResolvedValueOnce(view({ comeback }));
    await useAbsence().load();
    wrapper = mount(ComebackDialog, {
      global: { stubs: { VDialog: { template: '<div><slot /></div>' } } },
    });
    await flushPromises();
    return wrapper;
  };
  const pick = (name: string) =>
    wrapper!
      .findAll('.cb-list label')
      .find((label) => label.text().startsWith(name))!
      .find('input');

  it('conta os dias, limita a 3 focos e manda tudo de uma vez', async () => {
    const dialog = await open();
    expect(dialog.text()).toContain('5 dias sem abrir o app');
    const start = button(dialog, 'Recomeçar');
    expect(start.attributes('disabled')).toBeDefined();
    await pick('Relatório').setValue(true);
    await pick('Ler').setValue(true);
    // o foco que venceu vai para hoje e sai da lista
    expect(dialog.find('.cb-bulk').text()).toContain('1 tarefa');
    expect(dialog.text()).toContain('O hábito passa para hoje.');
    await pick('Limpar').setValue(true);
    expect(pick('Conta').attributes('disabled')).toBeDefined();
    await dialog.find('.cb-bulk select').setValue('archive');

    request.mockResolvedValueOnce(view({ restored: { hp: 0, streak: 12 } }));
    await start.trigger('click');
    await flushPromises();
    expect(sent('/absences/comeback')[0].body).toEqual({
      wasAway: true,
      focusTaskIds: ['Relatório', 'Ler', 'Limpar'],
      moves: [{ taskId: 'Correr', to: TODAY }],
      archiveTaskIds: ['Conta'],
      tzOffsetMinutes: new Date().getTimezoneOffset(),
    });
    expect(dialog.text()).toBe('');
    expect(reload).toHaveBeenCalledWith(true);
    expect(notices()).toEqual([
      'Pronto, o dia está arrumado. De volta: a sequência de 12 dias.',
      '1 tarefa foi para “Um dia”.',
    ]);
  });

  it('a escolha de uma tarefa vence a de todas', async () => {
    const dialog = await open();
    await pick('Ler').setValue(true);
    await dialog.find('select[aria-label="O que fazer com “Conta”"]').setValue('keep');
    await button(dialog, 'Recomeçar').trigger('click');
    expect(sent('/absences/comeback')[0].body.moves).toEqual([
      { taskId: 'Relatório', to: '2026-12-28' },
      { taskId: 'Correr', to: TODAY },
    ]);
  });

  it('no fim de uma ausência marcada não pergunta se contam como ausência', async () => {
    const dialog = await open({ ...GAP, reason: 'away' });
    expect(dialog.text()).toContain('Sua ausência foi de 19/12 a 23/12');
    expect(dialog.find('.cb-away').exists()).toBe(false);
    await pick('Ler').setValue(true);
    await button(dialog, 'Recomeçar').trigger('click');
    expect(sent('/absences/comeback')[0].body.wasAway).toBe(false);
  });

  it('sem tarefa aberta, dá para recomeçar assim mesmo', async () => {
    const dialog = await open(GAP, []);
    expect(dialog.text()).toContain('Nenhuma tarefa aberta');
    expect(button(dialog, 'Recomeçar').attributes('disabled')).toBeUndefined();
  });

  it('a recusa do servidor aparece na tela, que continua aberta', async () => {
    const dialog = await open();
    await pick('Ler').setValue(true);
    const reason = 'Escolha um dia de hoje em diante.';
    request.mockRejectedValueOnce(new ApiError(reason, 400, null, false, reason));
    await button(dialog, 'Recomeçar').trigger('click');
    await flushPromises();
    expect(dialog.find('[role="alert"]').text()).toBe(reason);
  });

  it('"Agora não" fecha e avisa o servidor', async () => {
    const dialog = await open();
    await button(dialog, 'Agora não').trigger('click');
    expect(dialog.text()).toBe('');
    expect(sent('/absences/comeback/dismiss')).toHaveLength(1);
  });
});

describe('AbsenceSettings e AbsenceRibbon', () => {
  const settings = async (periods: object[] = []) => {
    request.mockResolvedValue(view({ periods }));
    wrapper = mount(AbsenceSettings, { props: { active: true } });
    await flushPromises();
    return wrapper;
  };

  it('mostra o que venceria antes de marcar e diz o que voltou', async () => {
    useTaskStore().tasks = [task('Relatório', '2026-12-22'), task('Longe', '2027-02-01')];
    const panel = await settings();
    const [from, to] = panel.findAll('input');
    await from!.setValue('2026-12-20');
    expect((to!.element as HTMLInputElement).value).toBe('2026-12-20');
    await to!.setValue('2026-12-23');
    expect(panel.text()).toContain('1 tarefa venceria nesses dias');
    expect(panel.text()).not.toContain('Longe');

    request.mockResolvedValueOnce(view({ periods: [PERIOD], restored: { hp: 15, streak: null } }));
    await panel.find('form').trigger('submit');
    await flushPromises();
    expect(sent('/absences').at(-1).body).toMatchObject({ from: '2026-12-20', to: '2026-12-23' });
    expect(notices()).toEqual(['Ausência marcada. De volta: 15 de vida.']);
    expect((from!.element as HTMLInputElement).value).toBe('');
    expect(panel.text()).toContain('20/12/2026 a 27/12/2026');
  });

  it('o motivo da recusa fica no formulário', async () => {
    const panel = await settings();
    const [from, to] = panel.findAll('input');
    await from!.setValue('2026-12-20');
    await to!.setValue('2026-12-10');
    const reason = 'O último dia vem antes do primeiro.';
    request.mockRejectedValueOnce(new ApiError(reason, 400, null, false, reason));
    await panel.find('form').trigger('submit');
    await flushPromises();
    expect(panel.find('[role="alert"]').text()).toBe(reason);
  });

  it('apagar oferece desfazer, que marca de novo os mesmos dias', async () => {
    const past = { id: 'p0', from: '2026-11-01', to: '2026-11-03' };
    const panel = await settings([past]);
    expect(panel.text()).not.toContain('Voltei antes');
    request.mockResolvedValueOnce(view());
    await button(panel, 'Apagar').trigger('click');
    await flushPromises();
    expect(sent('/absences/p0')[0].method).toBe('DELETE');
    useNotices().notices.value[0]!.action!.run();
    await flushPromises();
    expect(sent('/absences').at(-1).body).toMatchObject({ from: '2026-11-01', to: '2026-11-03' });
  });

  it('a faixa só aparece na ausência e "Voltei antes" a encerra', async () => {
    wrapper = mount(AbsenceRibbon);
    expect(wrapper.text()).toBe('');
    absences.value = [PERIOD];
    await flushPromises();
    expect(wrapper.text()).toContain('Ausência até 27/12');
    request.mockResolvedValueOnce(view({ periods: [{ ...PERIOD, to: '2026-12-23' }] }));
    await wrapper.find('button').trigger('click');
    await flushPromises();
    expect(sent('/absences/p1/end')).toHaveLength(1);
    expect(wrapper.text()).toBe('');
    expect(notices()).toEqual(['Ausência encerrada. Hoje já conta.']);
  });
});
