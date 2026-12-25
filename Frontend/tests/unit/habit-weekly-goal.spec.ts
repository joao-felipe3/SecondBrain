import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick, reactive } from 'vue';
import { goalStatus, shortRuleLabel, streakUnit } from '~/composables/utils/habitRule';
import {
  habitRuleLabel,
  taskToTemplateFields,
  templateToTaskPatch,
} from '~/composables/utils/templateFields';
import HabitPreview from '~/features/tasks/components/board/HabitPreview.vue';
import HabitRuleFields from '~/features/tasks/components/forms/HabitRuleFields.vue';
import HabitStatsTab from '~/features/tasks/components/tabs/HabitStatsTab.vue';
import HabitTimelineTab from '~/features/tasks/components/tabs/HabitTimelineTab.vue';
import { useTaskStore } from '~/stores/task';
import { draftOwner } from '../mocks/taskDraft';

// Quinta-feira, 07/01/2027
const TODAY = '2027-01-07';
const rule = { frequency: 'weekly-goal', interval: 1, timesPerWeek: 3 };
const occurrence = (extra: Record<string, unknown> = {}) => ({
  _id: 'o1',
  name: 'Correr',
  parentRecurringId: 'series-1',
  isRecurringInstance: true,
  recurringRule: rule,
  recurringDate: '2027-01-06T00:00:00.000Z',
  deadline: '2027-01-10T00:00:00.000Z',
  goalLeft: 2,
  ...extra,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 7, 10) });
  setActivePinia(createPinia());
  useTaskStore().habitsDashboard = {
    habits: [
      {
        id: 'series-1',
        state: 'active',
        currentStreak: 2,
        longestStreak: 4,
        aderencePercent: 80,
        completedCount: 9,
        skippedCount: 0,
      },
    ],
  } as any;
});
afterEach(() => vi.useRealTimers());

describe('hábito com meta semanal', () => {
  it('diz como vai a semana no lugar do prazo', () => {
    expect(shortRuleLabel(rule)).toBe('3x por semana');
    expect(streakUnit(rule)).toBe(' sem');
    expect(goalStatus(occurrence(), TODAY)).toBe('Faltam 2 até domingo');
    expect(goalStatus(occurrence({ goalLeft: 1 }), '2027-01-10')).toBe('Falta 1 até hoje');
    const next = { recurringDate: '2027-01-11T00:00:00Z', deadline: '2027-01-17T00:00:00Z' };
    expect(goalStatus(occurrence(next), TODAY)).toBe('A partir de segunda');
    const later = { recurringDate: '2027-01-20T00:00:00Z', deadline: '2027-01-24T00:00:00Z' };
    expect(goalStatus(occurrence(later), TODAY)).toBe('A partir de 20/01');
    // os outros hábitos seguem mostrando o prazo
    expect(goalStatus({ ...occurrence(), recurringRule: { frequency: 'daily' } }, TODAY)).toBeNull();
  });

  it('o cartão mostra o que falta e a sequência em semanas', () => {
    const text = mount(HabitPreview as any, { props: { habit: occurrence() } })
      .text()
      .replace(/\s+/g, ' ');
    expect(text).toContain('Faltam 2 até domingo');
    expect(text).toContain('3x por semana');
    expect(text).toContain('🔥 2 sem');
  });

  it('o formulário pede só quantas vezes, e trocar de frequência não deixa resto', async () => {
    const task = reactive<any>({
      name: 'Correr',
      recurringRule: { frequency: 'weekly', interval: 2, daysOfWeek: [1], exceptions: [{ date: 'x' }] },
    });
    const owner = draftOwner(task);
    const wrapper = mount(HabitRuleFields as any, {
      props: { task: owner.task, isSeries: false },
      global: { provide: owner.provide },
    });
    task.recurringRule = { ...task.recurringRule, frequency: 'weekly-goal' };
    await nextTick();
    expect(task.recurringRule).toMatchObject({ interval: 1, timesPerWeek: 3 });
    expect(task.recurringRule.daysOfWeek).toBeUndefined();
    expect(task.recurringRule.exceptions).toBeUndefined();
    await nextTick();
    expect(wrapper.find('[aria-label="Data a pular"]').exists()).toBe(false);
    await wrapper.get('[aria-label="5 vezes por semana"]').trigger('click');
    expect(task.recurringRule.timesPerWeek).toBe(5);

    task.recurringRule = { ...task.recurringRule, frequency: 'daily' };
    await nextTick();
    expect(task.recurringRule.timesPerWeek).toBeUndefined();
  });

  it('o modelo guarda e devolve a meta', () => {
    const { fields } = taskToTemplateFields(occurrence())!;
    expect(fields.recurringRule).toEqual(rule);
    expect(templateToTaskPatch({ kind: 'habit', fields } as any).recurringRule).toEqual(rule);
    expect(habitRuleLabel(rule)).toBe('3 vezes por semana');
  });

  it('na linha do tempo, a feita cai no dia em que foi feita e nenhum dia livre vira falha', () => {
    const tasks = [
      occurrence({ _id: 'd1', isConcluded: true, recurringDate: '2027-01-05T00:00:00Z' }),
      // uma aberta que passou do domingo, antes de o servidor levá-la para a semana nova
      occurrence({ _id: 'd2', deadline: '2027-01-03T00:00:00Z', recurringDate: '2026-12-28T00:00:00Z' }),
    ];
    const timeline = mount(HabitTimelineTab as any, { props: { task: occurrence(), tasks } });
    const cells = timeline.findAll('.day-cell');
    expect(cells).toHaveLength(28);
    expect(timeline.findAll('.day-cell.missed')).toHaveLength(0);
    const done = timeline.findAll('.day-cell.completed');
    expect(done.map((cell) => cell.attributes('title'))).toEqual(['05/01/2027 — Completado']);
    // semanas inteiras, de segunda a domingo
    expect(cells.at(-1)!.attributes('title')).toContain('10/01/2027');
    expect(timeline.findAll('.week-completion').at(-1)!.text()).toBe('1/3');

    const stats = mount(HabitStatsTab as any, { props: { task: occurrence(), tasks } }).text();
    expect(stats).toContain('semanas na meta');
    expect(stats).toContain('Você está com 2 semanas na meta (recorde: 4)');
  });
});
