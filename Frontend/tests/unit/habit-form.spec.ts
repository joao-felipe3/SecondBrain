import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick, reactive } from 'vue';
import { ruleDay, shortRuleLabel, streakUnit } from '~/composables/utils/habitRule';
import HabitPreview from '~/features/tasks/components/board/HabitPreview.vue';
import HabitRuleFields from '~/features/tasks/components/forms/HabitRuleFields.vue';
import HabitSeriesControls from '~/features/tasks/components/forms/HabitSeriesControls.vue';
import { useTaskStore } from '~/stores/task';
import { draftOwner } from '../mocks/taskDraft';

const ui = vi.hoisted(() => ({ notify: vi.fn(), askConfirm: vi.fn() }));
vi.mock('~/composables/ui/useNotice', () => ({ notify: ui.notify }));
vi.mock('~/composables/ui/useConfirm', () => ({ askConfirm: ui.askConfirm }));

const byText = (wrapper: any, text: string) =>
  wrapper.findAll('button').find((b: any) => b.text() === text);

const habit = (extra: Record<string, unknown> = {}) => ({
  _id: 'h1',
  name: 'Alongar',
  microTaskType: 'habit',
  parentRecurringId: 'series-1',
  recurringRule: { frequency: 'weekly', interval: 1, daysOfWeek: [1] } as Record<string, any>,
  ...extra,
});

const withSummary = (state: string, extra = {}) => {
  const store = useTaskStore();
  store.habitsDashboard = {
    habits: [{ id: 'series-1', state, currentStreak: 4, aderencePercent: 80, ...extra }],
  } as any;
  return vi.spyOn(store, 'changeHabitSeries').mockResolvedValue({ success: true, data: {} } as any);
};

beforeEach(() => {
  setActivePinia(createPinia());
  ui.notify.mockReset();
  ui.askConfirm.mockReset();
});

describe('textos da repetição', () => {
  it.each([
    [undefined, 'Diário', 'd'],
    [{ frequency: 'daily', interval: 2 }, 'A cada 2 dias', 'x'],
    [{ frequency: 'weekdays' }, 'Dias úteis', 'x'],
    [{ frequency: 'weekly', daysOfWeek: [0, 5, 1] }, 'seg, sex, dom', 'x'],
    [{ frequency: 'weekly', interval: 2, daysOfWeek: [1] }, 'A cada 2 semanas: seg', 'x'],
    [{ frequency: 'monthly', daysOfWeek: [1] }, 'Mensal', 'x'],
  ])('%j', (rule, label, unit) => {
    expect(shortRuleLabel(rule as any)).toBe(label);
    expect(streakUnit(rule as any)).toBe(unit);
  });

  it('a data não muda de dia pelo fuso', () => {
    expect(ruleDay('2026-12-31T00:00:00.000Z')).toBe('2026-12-31');
    expect(ruleDay({ date: '2026-12-25' })).toBe('2026-12-25');
    expect(ruleDay('lixo')).toBe('');
  });
});

describe('HabitRuleFields', () => {
  const open = (draft: any, isSeries = false) => {
    const { task, provide } = draftOwner(draft);
    return mount(HabitRuleFields as any, { props: { task, isSeries }, global: { provide } });
  };

  it('escreve dias, intervalo, data final, exceções e lembrete na tarefa', async () => {
    const task = reactive(habit());
    const wrapper = open(task);

    await byText(wrapper, 'qua').trigger('click');
    await byText(wrapper, 'seg').trigger('click');
    await wrapper.get('[aria-label="Intervalo da repetição"]').setValue('3');
    await wrapper.get('[aria-label="Intervalo da repetição"]').trigger('change');
    await wrapper.get('[aria-label="Data final da repetição"]').setValue('2027-01-31');
    await wrapper.get('[aria-label="Data final da repetição"]').trigger('change');
    await wrapper.get('[aria-label="Data a pular"]').setValue('2026-12-25');
    await byText(wrapper, 'Adicionar').trigger('click');
    expect(task.recurringRule).toEqual({
      frequency: 'weekly',
      interval: 3,
      daysOfWeek: [3],
      endDate: '2027-01-31',
      exceptions: [{ date: '2026-12-25' }],
    });

    await wrapper.get('[aria-label="Tirar 25/12/2026"]').trigger('click');
    expect(task.recurringRule.exceptions).toEqual([]);

    const reminder = wrapper.get('[aria-label="Lembrete do hábito"]');
    await reminder.setValue('on');
    expect((task as any).habitReminder).toEqual({ enabled: true, hour: 9 });
    await wrapper.get('[aria-label="Hora do lembrete do hábito"]').setValue('07:30');
    expect((task as any).habitReminder).toEqual({ enabled: true, hour: 7, minute: 30 });
    await reminder.setValue('off');
    expect((task as any).habitReminder).toEqual({ enabled: false });
    await reminder.setValue('default');
    expect((task as any).habitReminder).toBeNull();
  });

  it('trocar para uma frequência sem dias não guarda os dias antigos', async () => {
    const task = reactive(habit());
    open(task);
    task.recurringRule = { ...task.recurringRule, frequency: 'daily' };
    await nextTick();
    expect(task.recurringRule.daysOfWeek).toBeUndefined();
  });

  it('numa série, a repetição só abre em "Toda a série"', async () => {
    const wrapper = open(habit(), true);
    expect(wrapper.text()).toContain('Repete: seg');
    expect(wrapper.find('[aria-label="Dias da semana"]').exists()).toBe(false);
    await byText(wrapper, 'Toda a série').trigger('click');
    expect(wrapper.find('[aria-label="Dias da semana"]').exists()).toBe(true);
  });
});

describe('HabitSeriesControls', () => {
  const open = () => mount(HabitSeriesControls as any, { props: { task: habit() } });

  it('pausar muda a série e avisa a folha', async () => {
    const change = withSummary('active');
    const wrapper = open();
    await byText(wrapper, 'Pausar').trigger('click');
    await vi.waitFor(() => expect(wrapper.emitted('changed')).toHaveLength(1));
    expect(change).toHaveBeenCalledWith('h1', 'pause');
  });

  it('encerrar pergunta antes', async () => {
    const change = withSummary('active');
    const wrapper = open();
    ui.askConfirm.mockResolvedValueOnce(false);
    await byText(wrapper, 'Encerrar hábito').trigger('click');
    await nextTick();
    expect(change).not.toHaveBeenCalled();

    ui.askConfirm.mockResolvedValueOnce(true);
    await byText(wrapper, 'Encerrar hábito').trigger('click');
    await vi.waitFor(() => expect(change).toHaveBeenCalledWith('h1', 'end'));
  });

  it('encerrado: só retomar; a falha avisa e a folha continua aberta', async () => {
    withSummary('ended').mockResolvedValue({ success: false, error: 'x' } as any);
    const wrapper = open();
    expect(wrapper.findAll('button').map((b) => b.text())).toEqual(['Retomar']);
    await byText(wrapper, 'Retomar').trigger('click');
    await vi.waitFor(() => expect(ui.notify).toHaveBeenCalledWith(expect.any(String), 'error'));
    expect(wrapper.emitted('changed')).toBeUndefined();
  });

  it('sem o painel ainda, não mostra nada e pede o painel', () => {
    const load = vi.spyOn(useTaskStore(), 'loadHabitsDashboard').mockResolvedValue(undefined as any);
    expect(open().text()).toBe('');
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe('HabitPreview', () => {
  const open = (extra = {}) => mount(HabitPreview as any, { props: { habit: habit(extra) } });

  it('mostra a sequência da série', () => {
    withSummary('active');
    expect(open().text()).toMatch(/🔥 4x/);
  });

  it('pausado: sem atraso e só com "Retomar"', async () => {
    const change = withSummary('paused');
    const wrapper = open({ shelf: 'paused', deadline: '2020-01-01T12:00:00.000Z' });
    expect(wrapper.text()).toContain('Em pausa');
    expect(wrapper.findAll('button').map((b) => b.text())).toEqual(['Retomar']);
    await byText(wrapper, 'Retomar').trigger('click');
    expect(change).toHaveBeenCalledWith('h1', 'resume');
  });

  it('já feito: sem botões', () => {
    expect(open({ status: 'done', isConcluded: true }).findAll('button')).toHaveLength(0);
  });
});
