import { Types } from 'mongoose';
import { AbsentDays } from '@src/shared/absence/absence.util';
import { habitMetrics } from '@src/tasks/services/monitoring/utils/habit-metrics.utils';
import { TasksRecurringService } from '@src/tasks/services/workflow/recurring.service';
import type { TasksWriteService } from '@src/tasks/services/workflow/write.service';
import type { TaskDraft, TaskPatch, TaskRecord } from '@src/tasks/domain/task.types';
import { toDateKey } from '@src/tasks/services/workflow/utils/recurring-dates.utils';
import { normalizeRecurringRule } from '@src/tasks/services/workflow/utils/recurring.utils';
import { dueHabitReminder } from '@src/reminders/reminder.util';
import { sanitizeTemplateFields } from '@src/templates/templates.service';
import { InMemoryTaskRepository } from '../../../helpers/repositories';

// 04/01/2027 é uma segunda-feira
const on = (day: number, hour = 12) =>
  jest.setSystemTime(new Date(`2027-01-${String(day).padStart(2, '0')}T${hour}:00:00`));
const dayOf = (date?: Date | null) => (date ? toDateKey(date) : null);
const goal = (timesPerWeek: number) => ({ frequency: 'weekly-goal', interval: 1, timesPerWeek });

describe('Hábito com meta semanal (Fase 17B, item 10)', () => {
  let tasks: InMemoryTaskRepository;
  let service: TasksRecurringService;
  let seriesId: string;

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    tasks = new InMemoryTaskRepository();
    const write = {
      createTaskCore: (draft: TaskDraft) => tasks.create(draft),
      createMicroTask: (draft: TaskDraft) => tasks.create({ ...draft, microTaskType: 'habit' }),
      update: (id: string, patch: TaskPatch) => tasks.update(id, patch),
      remove: (id: string) => tasks.delete(id),
    };
    service = new TasksRecurringService(tasks, undefined, write as unknown as TasksWriteService);
  });
  afterEach(() => jest.useRealTimers());

  const all = () => tasks.all().filter((t) => t.isRecurringInstance);
  const open = (): TaskRecord => {
    const list = all().filter((t) => !t.isConcluded);
    expect(list).toHaveLength(1);
    return list[0];
  };
  const today = () => {
    const now = new Date();
    return `${now.getFullYear()}-01-${String(now.getDate()).padStart(2, '0')}`;
  };
  const metrics = (away?: AbsentDays) => habitMetrics(tasks.all(), today(), away);
  async function start(day: number, times = 3, extra: Record<string, unknown> = {}) {
    on(day);
    const first = await service.createRecurringMicroTask({
      name: 'Correr',
      deadline: new Date(`2027-01-${String(day).padStart(2, '0')}T00:00:00Z`),
      recurringRule: { ...goal(times), ...extra },
    });
    seriesId = String(first.parentRecurringId);
  }
  async function finish(state: 'completed' | 'skipped' = 'completed') {
    const task = open();
    await tasks.update(task.id, { isConcluded: true, status: 'done', recurringState: state });
    await service.generateNextOccurrence(task.id);
  }

  it('vale até o domingo, e cada vez feita abre a próxima para amanhã até bater a meta', async () => {
    await start(4);
    expect(dayOf(open().deadline)).toBe('2027-01-10');
    expect(open().goalLeft).toBe(3);

    on(5);
    await finish();
    expect(dayOf(open().recurringDate)).toBe('2027-01-06');
    expect(dayOf(open().deadline)).toBe('2027-01-10');
    expect(metrics().week).toEqual({ done: 1, goal: 3 });

    on(7);
    await finish();
    on(9);
    await finish();
    expect(dayOf(open().recurringDate)).toBe('2027-01-11');
    expect(dayOf(open().deadline)).toBe('2027-01-17');
    expect(metrics()).toMatchObject({ currentStreak: 1, missedCount: 0, aderencePercent: 100 });
  });

  it('dias livres não são falha: na segunda seguinte, a sequência segue inteira', async () => {
    await start(4, 1);
    await finish();
    on(12);
    expect(metrics()).toMatchObject({ currentStreak: 1, missedCount: 0, week: { done: 0, goal: 1 } });
    on(17);
    expect(metrics()).toMatchObject({ currentStreak: 1, missedCount: 0 });
  });

  it('a semana que fecha abaixo da meta conta uma falha só, e a aberta passa para a semana nova', async () => {
    await start(4);
    await finish();
    on(11);
    // antes e depois de levar: o número é o mesmo
    expect(metrics()).toMatchObject({ currentStreak: 0, missedCount: 1 });
    expect(await service.carryWeeklyGoals()).toBe(1);
    expect(await service.carryWeeklyGoals()).toBe(0);
    expect(dayOf(open().deadline)).toBe('2027-01-17');
    expect(open().goalLeft).toBe(3);
    expect(metrics()).toMatchObject({ currentStreak: 0, missedCount: 1 });
  });

  it('concluir atrasado conta na semana em que foi feito', async () => {
    await start(4, 2);
    on(20);
    await finish();
    expect(dayOf(open().deadline)).toBe('2027-01-24');
    expect(metrics()).toMatchObject({ missedCount: 2, week: { done: 1, goal: 2 } });
    await finish();
    expect(metrics()).toMatchObject({ currentStreak: 1, missedCount: 2, completedCount: 2 });
  });

  it('a semana em que começou pela metade não falha', async () => {
    await start(8);
    on(12);
    expect(metrics().missedCount).toBe(0);
    await service.carryWeeklyGoals();
    expect(metrics().missedCount).toBe(0);
    on(18);
    await service.carryWeeklyGoals();
    expect(metrics().missedCount).toBe(1);
  });

  it('pular gasta uma vez da semana, sem somar nem quebrar a sequência', async () => {
    await start(4, 2);
    await finish('skipped');
    await finish();
    expect(dayOf(open().recurringDate)).toBe('2027-01-11');
    on(11);
    expect(metrics()).toMatchObject({ currentStreak: 0, missedCount: 0, skippedCount: 1 });
  });

  it('uma semana com dia de ausência não falha', async () => {
    await start(4);
    on(11);
    await service.carryWeeklyGoals();
    const away = new AbsentDays([{ from: '2027-01-06', to: '2027-01-07' }]);
    expect(metrics(away).missedCount).toBe(0);
  });

  it('adiar não cria outra ocorrência', async () => {
    await start(4);
    await service.generateNextOccurrence(open().id);
    expect(all()).toHaveLength(1);
  });

  it('pausar e retomar: o intervalo não falha, e a semana da volta também não', async () => {
    await start(4, 1);
    await finish();
    on(12);
    await service.pauseSeries(open().id);
    on(27);
    expect(await service.carryWeeklyGoals()).toBe(0);
    await service.resumeSeries(open().id);
    expect(open().shelf).toBeFalsy();
    expect(dayOf(open().deadline)).toBe('2027-01-31');
    expect(metrics()).toMatchObject({ currentStreak: 1, missedCount: 0 });
  });

  it('baixar a meta para o que já foi feito manda a aberta para a semana que vem', async () => {
    await start(4);
    await finish();
    on(5);
    await finish();
    const task = open();
    await service.updateSeries(task.id, {
      name: 'Correr leve',
      deadline: task.deadline,
      recurringRule: goal(2),
    });
    expect(dayOf(open().deadline)).toBe('2027-01-17');
    expect(open()).toMatchObject({ name: 'Correr leve', goalLeft: 2 });
  });

  it('um hábito diário vira meta semanal e volta a ser diário', async () => {
    await start(4, 1, { frequency: 'daily' });
    expect(dayOf(open().deadline)).toBe('2027-01-04');
    on(6);
    await finish();
    const task = open();
    await service.updateSeries(task.id, { deadline: task.deadline, recurringRule: goal(3) });
    expect(dayOf(open().deadline)).toBe('2027-01-10');
    // o que já foi feito na semana conta para a meta, e as falhas do diário ficam para trás
    expect(metrics()).toMatchObject({ missedCount: 0, week: { done: 1, goal: 3 } });

    const weekly = open();
    await service.updateSeries(weekly.id, {
      deadline: weekly.deadline,
      recurringRule: { frequency: 'daily', interval: 1 },
    });
    expect(dayOf(open().deadline)).toBe('2027-01-06');
    const template = await tasks.findById(seriesId);
    expect(template?.recurringRule?.timesPerWeek).toBeUndefined();
  });

  it('com data final, para nela', async () => {
    await start(4, 7, { endDate: new Date('2027-01-05T00:00:00Z') });
    expect(dayOf(open().deadline)).toBe('2027-01-05');
    await finish();
    on(5);
    await finish();
    expect(all().every((t) => t.isConcluded)).toBe(true);
  });

  it('o lembrete próprio só toca quando não sobra mais dia livre', () => {
    const task = {
      id: new Types.ObjectId().toString(),
      isRecurringInstance: true,
      parentRecurringId: 'x',
      recurringRule: goal(3),
      goalLeft: 2,
      deadline: new Date('2027-01-10T00:00:00Z'),
      habitReminder: { enabled: true, hour: 9 },
    } as unknown as TaskRecord;
    const at = (day: string) => dueHabitReminder(task, new Date(`2027-01-${day}T09:01:00Z`), 0);
    expect(at('08')).toBeNull();
    expect(at('09')).toEqual(new Date('2027-01-09T09:00:00Z'));
    expect(at('10')).toEqual(new Date('2027-01-10T09:00:00Z'));
  });

  it('a regra e o modelo aceitam de 1 a 7 vezes e largam o que não usam', () => {
    expect(() => normalizeRecurringRule(goal(8))).toThrow('timesPerWeek');
    expect(normalizeRecurringRule({ ...goal(2), interval: 3, daysOfWeek: [1] })).toMatchObject({
      interval: 1,
      timesPerWeek: 2,
      daysOfWeek: undefined,
    });
    expect(normalizeRecurringRule({ ...goal(2), frequency: 'daily' }).timesPerWeek).toBeUndefined();
    expect(sanitizeTemplateFields({ name: 'Correr', recurringRule: goal(4) })).toMatchObject({
      recurringRule: { frequency: 'weekly-goal', timesPerWeek: 4 },
    });
  });
});
