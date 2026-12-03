import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import WeeklyReviewDialog from '~/components/shared/WeeklyReviewDialog.vue';
import DayPlanDialog from '~/components/shared/DayPlanDialog.vue';
import {
  closeWeeklyReview,
  handleWeeklyReviewShortcut,
  openWeeklyReview,
  useWeeklyReviewDialog,
} from '~/composables/ui/useWeeklyReviewDialog';
import { closeDayPlan, openDayPlan } from '~/composables/ui/useDayPlanDialog';
import { REVIEW_LOG_KEY, resetRemindersState, useReminders } from '~/composables/useReminders';
import { resetPomodoroState } from '~/composables/usePomodoro';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import { UNDATED_LIMIT, reviewDue, reviewSections } from '~/composables/utils/weeklyReview';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const TODAY = '2026-12-03'; // quinta-feira
const task = (id: string, day: string | null, extra: Record<string, unknown> = {}) => ({
  _id: id,
  name: `Tarefa ${id}`,
  status: 'todo',
  pomodorosPlanned: 2,
  ...(day ? { deadline: dayToDeadline(day) } : {}),
  ...extra,
});
const ids = (list: Array<{ task: any }>) => list.map((i) => i.task._id);

describe('reviewDue', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');
  it('nunca revisou, data inválida ou 7 dias ou mais: está na hora', () => {
    expect(reviewDue(null, now)).toBe(true);
    expect(reviewDue(undefined, now)).toBe(true);
    expect(reviewDue('lixo', now)).toBe(true);
    expect(reviewDue('2026-12-03T12:00:00.000Z', now)).toBe(true); // exatamente 7 dias
    expect(reviewDue('2026-11-01T12:00:00.000Z', now)).toBe(true);
  });
  it('há menos de 7 dias, não', () => {
    expect(reviewDue('2026-12-03T12:00:01.000Z', now)).toBe(false);
    expect(reviewDue('2026-12-10T11:00:00.000Z', now)).toBe(false);
  });
});

describe('reviewSections', () => {
  const tasks = [
    task('velha', '2026-12-01'),
    task('hoje', TODAY),
    task('amanha', '2026-12-04'),
    task('em7', '2026-12-10'),
    task('em8', '2026-12-11'),
    task('solta', null),
    task('feita', '2026-12-01', { isConcluded: true }),
    task('modelo', null, { recurringRule: { frequency: 'daily' }, isRecurringInstance: false }),
  ];

  it('separa atrasadas, sem prazo e a próxima semana (de amanhã a 7 dias)', () => {
    const s = reviewSections(tasks, TODAY, 240);
    expect(ids(s.overdue)).toEqual(['velha']);
    expect(ids(s.undated)).toEqual(['solta']);
    expect(s.nextWeek.map((i) => i.task._id)).toEqual(['amanha', 'em7']);
    expect(s.undatedHidden).toBe(0);
  });

  it('a próxima semana vai em ordem de dia', () => {
    const s = reviewSections([task('b', '2026-12-08'), task('a', '2026-12-05')], TODAY, 240);
    expect(s.nextWeek.map((i) => [i.task._id, i.day])).toEqual([
      ['a', '2026-12-05'],
      ['b', '2026-12-08'],
    ]);
  });

  it('as sem prazo recebem um dia sugerido a partir de amanhã e a lista tem limite', () => {
    const s = reviewSections(tasks, TODAY, 240);
    expect(s.undated[0]!.suggestedDay).toBe('2026-12-04');
    const many = Array.from({ length: UNDATED_LIMIT + 4 }, (_, i) => task(`s${i}`, null));
    const r = reviewSections(many, TODAY, 240);
    expect(r.undated).toHaveLength(UNDATED_LIMIT);
    expect(r.undatedHidden).toBe(4);
  });

  it('só as atrasadas entram no primeiro passo (não as que vencem hoje)', () => {
    expect(ids(reviewSections([task('hoje', TODAY)], TODAY, 240).overdue)).toEqual([]);
  });

  it('sem tarefas, tudo vazio', () => {
    expect(reviewSections(undefined as any, TODAY, 240)).toEqual({
      overdue: [],
      undated: [],
      undatedHidden: 0,
      nextWeek: [],
    });
  });
});

const Dialog = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup:
    (props, { slots, emit }) =>
    () =>
      props.modelValue
        ? h('div', { class: 'dialog' }, [
            h('button', { class: 'dialog-esc', onClick: () => emit('update:modelValue', false) }),
            slots.default?.(),
          ])
        : null,
});
const Card = defineComponent({
  setup:
    (_p, { slots }) =>
    () =>
      h('div', { class: 'card' }, slots.default?.()),
});

let wrapper: VueWrapper | null = null;
let updateTask: ReturnType<typeof vi.fn>;
const notices = () => useNotices().notices.value.map((n) => n.text);
const section = (label: string) => wrapper!.find(`[aria-label="${label}"]`);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 3, 10, 0));
  setActivePinia(createPinia());
  const store = useTaskStore();
  updateTask = vi.fn().mockResolvedValue({ _id: 'x' });
  store.updateTask = updateTask as any;
  store.loadTasks = vi.fn().mockResolvedValue(undefined) as any;
  store.incrementPomodoro = vi.fn().mockResolvedValue({}) as any;
  resetSettingsState();
  resetPomodoroState();
  resetRemindersState();
  window.localStorage.clear();
  http.get.mockReset().mockResolvedValue({});
  http.patch.mockReset().mockImplementation(async (_u: string, body: any) => ({ ...body }));
  clearNotices();
  closeWeeklyReview();
  closeDayPlan();
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  closeWeeklyReview();
  closeDayPlan();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('WeeklyReviewDialog', () => {
  const mountReview = async (tasks: any[]) => {
    useTaskStore().tasks = tasks as any;
    wrapper = mount(WeeklyReviewDialog, {
      attachTo: document.body,
      global: { components: { VDialog: Dialog, VCard: Card } },
    });
    openWeeklyReview();
    await flushPromises();
  };

  it('mostra os três passos e que ainda não houve revisão', async () => {
    await mountReview([task('velha', '2026-12-01'), task('solta', null), task('amanha', '2026-12-04')]);
    expect(wrapper!.find('.wr-note').text()).toBe('Você ainda não fez a revisão da semana.');
    expect(section('Atrasadas').find('.wr-name').text()).toBe('Tarefa velha');
    expect(section('Atrasadas').find('.wr-btn').text()).toBe('Replanejar para 03/12');
    expect(section('Sem prazo').find('.wr-btn').text()).toBe('Datar para 04/12');
    expect(section('Próxima semana').find('.wr-chip').text()).toBe('04/12');
  });

  it('passos vazios dizem que está tudo em ordem', async () => {
    await mountReview([]);
    expect(section('Atrasadas').find('.wr-empty').text()).toBe('Nada atrasado. Bom trabalho.');
    expect(section('Sem prazo').find('.wr-empty').text()).toBe('Tudo tem prazo.');
    expect(section('Próxima semana').find('.wr-empty').text()).toBe('Nada vence nos próximos 7 dias.');
  });

  it('replanejar e datar gravam o prazo e avisam', async () => {
    await mountReview([task('velha', '2026-12-01'), task('solta', null)]);
    await section('Atrasadas').find('.wr-btn').trigger('click');
    await flushPromises();
    expect(updateTask).toHaveBeenLastCalledWith('velha', { deadline: dayToDeadline('2026-12-03') });
    await section('Sem prazo').find('.wr-btn').trigger('click');
    await flushPromises();
    expect(updateTask).toHaveBeenLastCalledWith('solta', { deadline: dayToDeadline('2026-12-04') });
    expect(notices()).toEqual(['“Tarefa velha” ficou para 03/12.', '“Tarefa solta” ficou para 04/12.']);
  });

  it('se não conseguir mudar o prazo, avisa', async () => {
    updateTask.mockResolvedValue(null);
    await mountReview([task('velha', '2026-12-01')]);
    await section('Atrasadas').find('.wr-btn').trigger('click');
    await flushPromises();
    expect(notices()).toEqual(['Não foi possível mudar o prazo da tarefa.']);
  });

  it('Concluir revisão grava a data na configuração, avisa e fecha; mostra a última revisão depois', async () => {
    await mountReview([]);
    const buttons = wrapper!.findAll('.wr-actions .wr-btn');
    await buttons[1]!.trigger('click');
    await flushPromises();
    expect(http.patch).toHaveBeenCalledWith('/settings/default-user', {
      lastWeeklyReviewAt: new Date(2026, 11, 3, 10, 0).toISOString(),
    });
    expect(notices()).toEqual(['Revisão da semana feita.']);
    expect(useWeeklyReviewDialog().isOpen.value).toBe(false);
    openWeeklyReview();
    await flushPromises();
    expect(wrapper!.find('.wr-note').text()).toBe('Última revisão: 03/12.');
  });

  it('ao reabrir no dia seguinte, a revisão usa o dia novo', async () => {
    await mountReview([task('vence-hoje', TODAY)]);
    expect(section('Atrasadas').find('.wr-empty').exists()).toBe(true);
    closeWeeklyReview();
    await flushPromises();
    vi.setSystemTime(new Date(2026, 11, 4, 9, 0));
    openWeeklyReview();
    await flushPromises();
    expect(section('Atrasadas').find('.wr-name').text()).toBe('Tarefa vence-hoje');
  });

  it('se não conseguir registrar a revisão, avisa e mantém aberto', async () => {
    http.patch.mockRejectedValue(new Error('x'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await mountReview([]);
    await wrapper!.findAll('.wr-actions .wr-btn')[1]!.trigger('click');
    await flushPromises();
    expect(notices()).toEqual(['Não foi possível registrar a revisão.']);
    expect(useWeeklyReviewDialog().isOpen.value).toBe(true);
  });

  it('o botão de fechar e o Esc fecham; a tecla R abre de qualquer lugar e deixa de valer ao desmontar', async () => {
    await mountReview([]);
    await wrapper!.find('.wr-close').trigger('click');
    expect(useWeeklyReviewDialog().isOpen.value).toBe(false);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', cancelable: true }));
    await flushPromises();
    expect(useWeeklyReviewDialog().isOpen.value).toBe(true);
    await wrapper!.find('.dialog-esc').trigger('click');
    expect(useWeeklyReviewDialog().isOpen.value).toBe(false);
    wrapper!.unmount();
    wrapper = null;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', cancelable: true }));
    expect(useWeeklyReviewDialog().isOpen.value).toBe(false);
  });
});

describe('atalho R', () => {
  const key = (init: KeyboardEventInit, target?: Element) => {
    const event = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, ...init });
    if (target) Object.defineProperty(event, 'target', { value: target });
    return event;
  };

  it('abre com "r"/"R"; não com Ctrl/Cmd/Alt, outra tecla, digitando, já tratada ou já aberto', () => {
    expect(handleWeeklyReviewShortcut(key({ key: 'r', ctrlKey: true }))).toBe(false); // recarregar a página
    expect(handleWeeklyReviewShortcut(key({ key: 'r', metaKey: true }))).toBe(false);
    expect(handleWeeklyReviewShortcut(key({ key: 'r', altKey: true }))).toBe(false);
    expect(handleWeeklyReviewShortcut(key({ key: 't' }))).toBe(false);
    expect(handleWeeklyReviewShortcut(key({ key: 'r' }, document.createElement('textarea')))).toBe(
      false,
    );
    const handled = key({ key: 'r' });
    handled.preventDefault();
    expect(handleWeeklyReviewShortcut(handled)).toBe(false);
    const event = key({ key: 'R' });
    expect(handleWeeklyReviewShortcut(event)).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(handleWeeklyReviewShortcut(key({ key: 'r' }))).toBe(false);
  });
});

describe('Plano do dia → revisão semanal', () => {
  it('o botão do plano do dia fecha o plano e abre a revisão', async () => {
    wrapper = mount(DayPlanDialog, {
      attachTo: document.body,
      global: { components: { VDialog: Dialog, VCard: Card } },
    });
    openDayPlan();
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Revisão semanal')!
      .trigger('click');
    expect(useWeeklyReviewDialog().isOpen.value).toBe(true);
    expect(wrapper.find('.dialog').exists()).toBe(false);
  });
});

describe('lembrete da revisão semanal', () => {
  const NOW = new Date(2026, 11, 3, 10, 0);
  const setReview = (last: string | null, extra: Record<string, unknown> = {}) => {
    useSettings().settings.value = { lastWeeklyReviewAt: last, ...extra } as any;
  };

  it('depois de 7 dias (ou nunca), lembra uma vez por dia, e não de novo no mesmo dia', () => {
    setReview(null);
    expect(useReminders().checkWeeklyReview(NOW)).toBe(true);
    expect(notices()).toEqual([
      'Revisão semanal: Já faz mais de uma semana. Aperte R para revisar as tarefas.',
    ]);
    expect(useReminders().checkWeeklyReview(NOW)).toBe(false);
    expect(JSON.parse(window.localStorage.getItem(REVIEW_LOG_KEY)!).ids).toEqual(['due']);
    // no dia seguinte, lembra de novo (se ainda não revisou)
    expect(useReminders().checkWeeklyReview(new Date(2026, 11, 4, 10))).toBe(true);
  });

  it('com a revisão em dia, silenciado, ou revisada há menos de 7 dias, não lembra', () => {
    setReview(new Date(2026, 11, 1).toISOString());
    expect(useReminders().checkWeeklyReview(NOW)).toBe(false);
    setReview(null, { silenceNotifications: true });
    expect(useReminders().checkWeeklyReview(NOW)).toBe(false);
    expect(notices()).toEqual([]);
  });
});
