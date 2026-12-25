import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import WeeklyReviewDialog from '~/features/planning/components/WeeklyReviewDialog.vue';
import {
  closeWeeklyReview,
  handleWeeklyReviewShortcut,
  openWeeklyReview,
  useWeeklyReviewDialog,
} from '~/composables/ui/useWeeklyReviewDialog';
import { REVIEW_LOG_KEY, resetRemindersState, useReminders } from '~/composables/useReminders';
import { resetPomodoroState } from '~/composables/usePomodoro';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import { UNDATED_LIMIT, reviewDue, reviewSections } from '~/composables/utils/weeklyReview';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { cyclePlan } from '~/composables/useCyclePlan';
import { resetSomeday } from '~/composables/useSomeday';
import { resetWeekPriorities } from '~/composables/useWeekPriorities';
import { useTaskStore } from '~/stores/task';
import type { TaskLike } from '~/models/Task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
const priorities = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('~/composables/api/http', async (original) => ({
  ...(await original<typeof import('~/composables/api/http')>()),
  apiRequest: priorities.request,
}));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const observerApi = vi.hoisted(() => ({ report: vi.fn() }));
vi.mock('~/composables/api/useObserverApi', () => ({ useObserverApi: () => observerApi }));
const summaryApi = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({ get: () => summaryApi.get(path) }),
  useApiResource: () => ({}),
}));

const TODAY = '2026-12-03'; // quinta-feira
const task = (id: string, day: string | null, extra: Record<string, unknown> = {}): TaskLike => ({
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
    task('guardada', '2026-12-01', { shelf: 'parked' }),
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
const section = (label: string) => wrapper!.find(`section[aria-label="${label}"]`);
/** As listas do passo "Prazos" (com nada, a lista não existe). */
const list = (label: string) => wrapper!.find(`ul[aria-label="${label}"]`);
/** Vai a um passo pela navegação de selos. */
const goTo = async (label: string) => {
  await wrapper!.find(`nav button[aria-label^="${label}"]`).trigger('click');
};
const finishButton = () =>
  wrapper!.findAll('.wr-actions .wr-btn').find((b) => b.text() === 'Concluir revisão');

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
  resetSomeday();
  resetWeekPriorities();
  priorities.request.mockReset().mockResolvedValue({ chosenOn: null, items: [] });
  window.localStorage.clear();
  http.get.mockReset().mockResolvedValue({});
  observerApi.report.mockReset().mockResolvedValue({ findings: [], unavailable: [] });
  summaryApi.get.mockReset().mockResolvedValue({ data: null, error: new Error('sem servidor') });
  http.patch.mockReset().mockImplementation(async (_u: string, body: any) => ({ ...body }));
  clearNotices();
  closeWeeklyReview();
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  closeWeeklyReview();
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

  it('mostra os passos, um de cada vez, e que ainda não houve revisão', async () => {
    await mountReview([task('velha', '2026-12-01'), task('solta', null), task('amanha', '2026-12-04')]);
    expect(wrapper!.find('.wr-note').text()).toBe('Você ainda não fez a revisão da semana.');
    expect(wrapper!.findAll('nav .wr-step')).toHaveLength(7);
    expect(section('Retrospectiva').exists()).toBe(true); // abre no primeiro
    expect(section('Prazos').exists()).toBe(false);

    // o sumário diz onde há o que decidir
    const step = (label: string) => wrapper!.find(`nav button[aria-label^="${label}"]`);
    expect(step('Prazos').attributes('aria-label')).toBe('Prazos, 2 para decidir');
    expect(step('Um dia').find('.wr-step-count').exists()).toBe(false);

    await goTo('Prazos');
    // só fica verde o passo por onde a pessoa passou
    expect(step('Retrospectiva').classes()).toContain('is-done');
    expect(step('Metas e ritmo').classes()).not.toContain('is-done');
    expect(list('Atrasadas').find('.wr-name').text()).toBe('Tarefa velha');
    expect(list('Atrasadas').find('.wr-btn').text()).toBe('Replanejar para 03/12');
    expect(list('Sem prazo').find('.wr-btn').text()).toBe('Datar para 04/12');
    await goTo('Próxima semana');
    expect(section('Próxima semana').find('.wr-chip').text()).toBe('04/12');
  });

  it('Próximo e Anterior andam pelos sete passos; no último vira Concluir revisão', async () => {
    await mountReview([]);
    const label = () => wrapper!.find('section').attributes('aria-label');
    const next = () => wrapper!.findAll('.wr-actions button').find((b) => b.text() === 'Próximo');
    const previous = () => wrapper!.findAll('.wr-actions button').find((b) => b.text() === 'Anterior')!;
    expect(previous().attributes('disabled')).toBeDefined();
    const seen: string[] = [label()!];
    for (let i = 0; i < 6; i++) {
      await next()!.trigger('click');
      seen.push(label()!);
    }
    expect(seen).toEqual([
      'Retrospectiva',
      'Metas e ritmo',
      'Descarga',
      'Prazos',
      'Aguardando',
      'Um dia',
      'Próxima semana',
    ]);
    expect(next()).toBeUndefined();
    expect(finishButton()).toBeDefined();
    await previous().trigger('click');
    expect(label()).toBe('Um dia');
  });

  it('passos vazios dizem que está tudo em ordem', async () => {
    await mountReview([]);
    await goTo('Descarga');
    expect(section('Descarga').text()).toContain('Mente livre');
    await goTo('Prazos');
    expect(
      section('Prazos')
        .findAll('.wr-empty')
        .map((p) => p.text()),
    ).toEqual(['Nada atrasado. Bom trabalho.', 'Tudo tem prazo.']);
    await goTo('Aguardando');
    expect(section('Aguardando').text()).toContain('Você não está esperando nada de ninguém.');
    await goTo('Próxima semana');
    expect(section('Próxima semana').find('.wr-empty').text()).toBe('Nada vence nos próximos 7 dias.');
  });

  it('replanejar e datar gravam o prazo e avisam', async () => {
    await mountReview([task('velha', '2026-12-01'), task('solta', null)]);
    await goTo('Prazos');
    await list('Atrasadas').find('.wr-btn').trigger('click');
    await flushPromises();
    expect(updateTask).toHaveBeenLastCalledWith('velha', { deadline: dayToDeadline('2026-12-03') });
    await list('Sem prazo').find('.wr-btn').trigger('click');
    await flushPromises();
    expect(updateTask).toHaveBeenLastCalledWith('solta', { deadline: dayToDeadline('2026-12-04') });
    expect(notices()).toEqual(['“Tarefa velha” ficou para 03/12.', '“Tarefa solta” ficou para 04/12.']);
  });

  it('se não conseguir mudar o prazo, avisa', async () => {
    updateTask.mockResolvedValue(null);
    await mountReview([task('velha', '2026-12-01')]);
    await goTo('Prazos');
    await list('Atrasadas').find('.wr-btn').trigger('click');
    await flushPromises();
    expect(notices()).toEqual(['Não foi possível mudar o prazo da tarefa.']);
  });

  it('Concluir revisão grava a data na configuração, avisa e fecha; mostra a última revisão depois', async () => {
    await mountReview([]);
    await goTo('Próxima semana');
    await finishButton()!.trigger('click');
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
    await goTo('Prazos');
    expect(list('Atrasadas').exists()).toBe(false);
    closeWeeklyReview();
    await flushPromises();
    vi.setSystemTime(new Date(2026, 11, 4, 9, 0));
    openWeeklyReview();
    await flushPromises();
    expect(section('Retrospectiva').exists()).toBe(true); // reabre no primeiro passo
    await goTo('Prazos');
    expect(list('Atrasadas').find('.wr-name').text()).toBe('Tarefa vence-hoje');
  });

  it('se não conseguir registrar a revisão, avisa e mantém aberto', async () => {
    http.patch.mockRejectedValue(new Error('x'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await mountReview([]);
    await goTo('Próxima semana');
    await finishButton()!.trigger('click');
    await flushPromises();
    expect(notices()).toEqual(['Não foi possível registrar a revisão.']);
    expect(useWeeklyReviewDialog().isOpen.value).toBe(true);
  });

  it('o botão de fechar e o Esc fecham; a tecla R abre de qualquer lugar e deixa de valer ao desmontar', async () => {
    await mountReview([]);
    await wrapper!.find('.scroll-close').trigger('click');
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

describe('WeeklyReviewDialog: retrospectiva e ritmo', () => {
  const retro = {
    from: '2026-11-27',
    to: '2026-12-03',
    days: [
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ].map((day, i) => ({
      day,
      focusMinutes: i === 4 ? 90 : i === 6 ? 45 : 0,
      tasksDone: i === 4 ? 2 : 0,
    })),
    completedCount: 2,
    completed: [
      { id: 'a', name: 'Ler cap. 1', projectId: 'p1', day: '2026-12-01' },
      { id: 'b', name: 'Fazer ditado', projectId: 'p1', day: '2026-12-01' },
    ],
    focusMinutes: 135,
    pomodoros: 4,
    interrupted: 1,
    activeDays: 2,
    bestDay: { day: '2026-12-01', focusMinutes: 90 },
    byProject: [{ projectId: 'p1', name: 'Chinês', color: '#aa0000', focusMinutes: 135, tasksDone: 2 }],
  };
  const rhythm = (extra: Record<string, unknown> = {}) => ({
    projectId: 'p1',
    name: 'Chinês',
    color: '#aa0000',
    status: 'on_track',
    deadline: '2027-06-30T00:00:00.000Z',
    remainingHours: 80,
    weeklyPlanned: 10,
    weeklyActual: 6.5,
    requiredWeekly: 8,
    finishAtActualPace: null,
    slackWeeksActual: 1,
    currentWaveDelayDays: null,
    hoursThisWeek: 2.3,
    goalProgress: 0.23,
    advice: 'No prazo.',
    ...extra,
  });
  const mountWith = async (summary: unknown) => {
    summaryApi.get.mockResolvedValue({ data: summary, error: null });
    useTaskStore().tasks = [] as any;
    wrapper = mount(WeeklyReviewDialog, {
      attachTo: document.body,
      global: { components: { VDialog: Dialog, VCard: Card } },
    });
    openWeeklyReview();
    await flushPromises();
  };

  it('pede o resumo com a data, o fuso e o usuário quando abre', async () => {
    await mountWith({ retrospective: retro, projects: [] });
    const url = String(summaryApi.get.mock.calls[0]![0]);
    expect(url).toContain('/weekly-review?');
    expect(url).toContain('date=2026-12-03');
    expect(url).toContain('tzOffsetMinutes=');
    expect(url).toContain('userId=');
  });

  it('retrospectiva: números da semana, barras por dia, projetos e concluídas', async () => {
    await mountWith({ retrospective: retro, projects: [] });
    const stats = section('Retrospectiva')
      .findAll('.wr-stats li')
      .map((li) => `${li.find('strong').text()} ${li.find('span').text()}`);
    expect(stats).toEqual([
      '2 tarefas feitas',
      '4 pomodoros',
      '2 h 15 min de foco',
      '2/7 dias com foco',
    ]);
    expect(section('Retrospectiva').findAll('.wr-bar')).toHaveLength(7);
    expect(section('Retrospectiva').find('.wr-bars').attributes('aria-label')).toContain(
      'ter 1 h 30 min',
    );
    expect(section('Retrospectiva').text()).toContain(
      'Melhor dia: ter, 01/12 (1 h 30 min). 1 foco foi interrompido.',
    );
    expect(section('Retrospectiva').find('.wr-item').text()).toContain('Chinês');
    expect(section('Retrospectiva').find('.wr-done').text()).toContain('Ler cap. 1');
    expect(wrapper!.find('.scroll-subtitle').text()).toBe('27/11 a 03/12');
  });

  it('semana sem nada: diz que não houve foco e não desenha listas', async () => {
    await mountWith({
      retrospective: {
        ...retro,
        days: retro.days.map((d) => ({ ...d, focusMinutes: 0, tasksDone: 0 })),
        completedCount: 0,
        completed: [],
        focusMinutes: 0,
        pomodoros: 0,
        interrupted: 0,
        activeDays: 0,
        bestDay: null,
        byProject: [],
      },
      projects: [],
    });
    expect(section('Retrospectiva').text()).toContain('Nenhum foco registrado nesta semana.');
    expect(section('Retrospectiva').find('.wr-stats').exists()).toBe(false); // nem uma fileira de zeros
    expect(section('Retrospectiva').find('.wr-list').exists()).toBe(false);
    expect(section('Retrospectiva').text()).toContain('Ver o resumo do mês');
  });

  it('ritmo: no projeto do plano em curso, a meta é a do plano, e uma só', async () => {
    const side = {
      projectId: 'p1',
      name: 'Chinês',
      workType: null,
      goal: 300,
      weekGoal: 300,
      minutes: 90,
    };
    const numbers = { activeDays: 1, minutes: 90, tasks: 0, quality: null };
    const week = { from: '2026-11-30', to: '2026-12-06' };
    const plan = {
      ...week,
      weeks: 4,
      week: 1,
      over: false,
      main: side,
      support: { ...side, projectId: 'p9', name: 'Violão', goal: 60, weekGoal: 60, minutes: 0 },
      habit: null,
      others: 0,
      current: { ...numbers, ...week },
      total: numbers,
      history: [{ ...week, minutes: 90 }],
    };
    summaryApi.get.mockImplementation((path: string) =>
      Promise.resolve({
        data: path === '/mirror/plan' ? { plan } : { retrospective: retro, projects: [rhythm()] },
        error: null,
      }),
    );
    wrapper = mount(WeeklyReviewDialog, {
      attachTo: document.body,
      global: { components: { VDialog: Dialog, VCard: Card } },
    });
    openWeeklyReview();
    await flushPromises();
    await goTo('Metas e ritmo');
    await flushPromises();
    const step = section('Metas e ritmo');
    expect(step.find('.wr-goal-text').text()).toBe('1 h 30 min de 5 h no seu plano');
    expect(step.find('.wr-goal-fill').attributes('style')).toContain('width: 30%');
    const planBox = step.find('[aria-label="Seu plano"]').text();
    expect(planBox).toContain('Seu plano: semana 1 de 4');
    expect(planBox).not.toContain('Chinês'); // já está na lista embaixo
    expect(planBox).toContain('Violão: 0 min de 1 h');
    cyclePlan.value = null;
  });

  it('servidor fora do ar: avisa na retrospectiva e no ritmo, e os outros passos seguem', async () => {
    summaryApi.get.mockResolvedValue({ data: null, error: new Error('fora do ar') });
    useTaskStore().tasks = [task('velha', '2026-12-01')] as any;
    wrapper = mount(WeeklyReviewDialog, {
      attachTo: document.body,
      global: { components: { VDialog: Dialog, VCard: Card } },
    });
    openWeeklyReview();
    await flushPromises();
    expect(section('Retrospectiva').find('.wr-empty').text()).toContain(
      'Não foi possível carregar a retrospectiva',
    );
    await goTo('Metas e ritmo');
    expect(section('Metas e ritmo').find('.wr-empty').text()).toContain(
      'Não foi possível carregar o ritmo',
    );
    await goTo('Prazos');
    expect(list('Atrasadas').find('.wr-name').text()).toBe('Tarefa velha');
  });

  it('ritmo: cada projeto com a barra da meta semanal, a situação, o que falta e o conselho', async () => {
    await mountWith({
      retrospective: retro,
      projects: [
        rhythm(),
        rhythm({
          projectId: 'p2',
          name: 'Inglês',
          status: 'late',
          advice: 'Atrasado: para cumprir o prazo, são 12 h por semana.',
          weeklyPlanned: 0,
          goalProgress: null,
        }),
      ],
    });
    await goTo('Metas e ritmo');
    const cards = section('Metas e ritmo').findAll('.wr-project');
    expect(cards).toHaveLength(2);
    expect(cards[0]!.find('.wr-chip').text()).toBe('No prazo');
    expect(cards[0]!.find('.wr-goal-text').text()).toBe('2,3 h de 10 h da meta semanal');
    expect(cards[0]!.find('.wr-goal-fill').attributes('style')).toContain('width: 23%');
    expect(cards[0]!.find('.wr-project-line').text().replace(/\s+/g, ' ')).toContain(
      'Faltam 80 h · prazo 30/06/2027',
    );
    expect(cards[0]!.find('.wr-project-line').text().replace(/\s+/g, ' ')).toContain(
      'ritmo das últimas semanas: 6,5 h/semana',
    );
    expect(cards[1]!.find('.wr-chip').text()).toBe('Atrasado');
    expect(cards[1]!.find('.wr-goal').exists()).toBe(false); // sem meta semanal, sem barra
    expect(cards[1]!.find('.wr-advice').text()).toContain('12 h por semana');
  });

  it('ritmo: "Revisar plano" abre a revisão do projeto certo, e é opcional', async () => {
    await mountWith({
      retrospective: retro,
      projects: [rhythm(), rhythm({ projectId: 'p2', name: 'Inglês' })],
    });
    await goTo('Metas e ritmo');
    expect(summaryApi.get.mock.calls.map((c) => String(c[0]))).not.toContain('/projects/p2/plan-review');
    const buttons = section('Metas e ritmo').findAll('[data-testid="wr-review-plan"]');
    expect(buttons).toHaveLength(2);
    await buttons[1]!.trigger('click');
    await flushPromises();
    expect(summaryApi.get.mock.calls.map((c) => String(c[0]))).toContain('/projects/p2/plan-review');
  });

  it('ritmo: o observador mostra os achados de cada projeto, sem repetir o conselho', async () => {
    observerApi.report.mockImplementation(async (projectId: string) =>
      projectId === 'p1'
        ? {
            findings: [
              {
                kind: 'pace',
                level: 'warn',
                message: 'Termina depois do prazo.',
                suggestion: 'Reveja o prazo.',
              },
              {
                kind: 'dependency',
                level: 'warn',
                message: 'Onda 1: círculo.',
                suggestion: 'Remova uma ligação.',
              },
            ],
            unavailable: [],
          }
        : { findings: [], unavailable: ['risk'] },
    );
    await mountWith({
      retrospective: retro,
      projects: [rhythm(), rhythm({ projectId: 'p2', name: 'Inglês' })],
    });
    await goTo('Metas e ritmo');
    const cards = section('Metas e ritmo').findAll('.wr-project');
    const first = cards[0]!.find('[data-testid="project-observer"]').text();
    expect(first).toContain('Reveja o prazo.');
    expect(first).not.toContain('Termina depois do prazo.');
    expect(first).toContain('Onda 1: círculo. Remova uma ligação.');
    expect(cards[1]!.find('[data-testid="project-observer"]').exists()).toBe(false);
    expect(cards[1]!.find('[data-testid="observer-failed"]').exists()).toBe(true);
  });

  it('sem projeto com meta, diz isso', async () => {
    await mountWith({ retrospective: retro, projects: [] });
    await goTo('Metas e ritmo');
    expect(section('Metas e ritmo').find('.wr-empty').text()).toBe(
      'Nenhum projeto com meta para medir.',
    );
  });
});

describe('WeeklyReviewDialog: Descarga, Aguardando, Um dia e prioridades', () => {
  const answers: Record<string, unknown> = {};
  const open = async (tasks: any[] = []) => {
    summaryApi.get.mockImplementation(async (path: string) =>
      path in answers
        ? { data: answers[path], error: null }
        : { data: null, error: new Error('sem servidor') },
    );
    useTaskStore().tasks = tasks as any;
    wrapper = mount(WeeklyReviewDialog, {
      attachTo: document.body,
      global: { components: { VDialog: Dialog, VCard: Card } },
    });
    openWeeklyReview();
    await flushPromises();
  };
  const saved = () => priorities.request.mock.calls.filter(([, options]) => options?.method === 'PUT');
  /** O servidor devolve a lista que recebeu. */
  const echo = () =>
    priorities.request.mockImplementation(async (_path: string, options?: any) => ({
      chosenOn: options ? options.body.today : null,
      items: (options?.body.items ?? []).map((item: any, i: number) => ({
        id: `w${i}`,
        taskId: null,
        done: false,
        ...item,
      })),
    }));
  beforeEach(() => {
    for (const key of Object.keys(answers)) delete answers[key];
    echo();
  });

  it('com a Descarga desligada, o passo dela não existe', async () => {
    http.get.mockResolvedValue({ enabledModules: { brainDump: false } });
    useSettings().settings.value = { enabledModules: { brainDump: false } } as any;
    await open();
    const labels = wrapper!.findAll('nav .wr-step').map((b) => b.find('.wr-step-label').text());
    expect(labels).not.toContain('Descarga');
    expect(labels).toHaveLength(6);
  });

  it('Aguardando: em ordem de cobrar, com "Chegou" e a cobrança para daqui a 7 dias', async () => {
    const store = useTaskStore();
    store.endWaiting = vi.fn().mockResolvedValue({}) as any;
    store.startWaiting = vi.fn().mockResolvedValue({}) as any;
    const waiting = (id: string, who: string, followUpOn?: string) =>
      task(id, null, { shelf: 'waiting', waiting: { for: who, since: '2026-11-30', followUpOn } });
    await open([waiting('b', 'Ana'), waiting('a', 'o banco', '2026-12-02')]);
    await goTo('Aguardando');
    const rows = section('Aguardando').findAll('.wr-item');
    expect(rows.map((row) => row.find('.wr-name').text())).toEqual(['Tarefa a', 'Tarefa b']);
    await rows[0]!.find('.wr-link').trigger('click');
    await flushPromises();
    expect(store.startWaiting).toHaveBeenCalledWith('a', { for: 'o banco', followUpOn: '2026-12-10' });
    await rows[1]!.find('.wr-btn').trigger('click');
    await flushPromises();
    expect(store.endWaiting).toHaveBeenCalledWith('b');
  });

  it('Um dia: mostra os 8 mais novos e leva à lista inteira', async () => {
    answers['/someday'] = {
      items: Array.from({ length: 10 }, (_, i) => ({
        id: `s${i}`,
        kind: i ? 'task' : 'thought',
        name: `Guardada ${i}`,
        projectId: null,
        since: '2026-12-01',
      })),
    };
    await open();
    await goTo('Um dia');
    expect(section('Um dia').findAll('li')).toHaveLength(8);
    expect(section('Um dia').find('li').text()).toContain('Da Descarga · desde 01/12/2026');
    expect(section('Um dia').find('.wr-archive').text()).toBe('Ver as 10 e a lixeira');
  });

  it('prioridades: escolhe da semana que vem, liga o nome de uma tarefa e para em três', async () => {
    await open([task('a', '2026-12-05'), task('b', '2026-12-06'), task('solta', null)]);
    await goTo('Próxima semana');
    const type = async (text: string) => {
      await wrapper!.find('input[aria-label="Nova prioridade"]').setValue(text);
      await wrapper!.find('form').trigger('submit');
      await flushPromises();
    };
    await wrapper!.find('[aria-label="Priorizar “Tarefa a”"]').trigger('click');
    await flushPromises();
    await type('Tarefa solta');
    await type('  Descansar no sábado ');
    expect(saved().at(-1)![1].body).toEqual({
      today: TODAY,
      items: [
        { name: 'Tarefa a', taskId: 'a' },
        { name: 'Tarefa solta', taskId: 'solta' },
        { name: 'Descansar no sábado' },
      ],
    });
    // com três, não há como escolher a quarta
    expect(wrapper!.find('input[aria-label="Nova prioridade"]').exists()).toBe(false);
    expect(wrapper!.find('[aria-label="Priorizar “Tarefa b”"]').attributes('disabled')).toBeDefined();
    await wrapper!.find('[aria-label="Tirar “Tarefa solta” das prioridades"]').trigger('click');
    await flushPromises();
    expect(saved().at(-1)![1].body.items).toHaveLength(2);
  });

  it('concluir a revisão renova o que continuou na lista; o que já foi feito sai', async () => {
    priorities.request.mockImplementation(async () => ({
      chosenOn: '2026-11-26',
      items: [
        { id: 'x', name: 'Continua', taskId: null, done: false },
        { id: 'y', name: 'Já feita', taskId: null, done: true },
      ],
    }));
    await open();
    await goTo('Próxima semana');
    await finishButton()!.trigger('click');
    await flushPromises();
    expect(saved()[0]![1].body).toEqual({ today: TODAY, items: [{ name: 'Continua' }] });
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

describe('lembrete da revisão semanal', () => {
  const NOW = new Date(2026, 11, 3, 10, 0);
  const setReview = (last: string | null, extra: Record<string, unknown> = {}) => {
    useSettings().settings.value = { lastWeeklyReviewAt: last, ...extra } as any;
  };

  it('depois de 7 dias (ou nunca), lembra uma vez por dia, e não de novo no mesmo dia', () => {
    setReview(null);
    expect(useReminders().checkWeeklyReview(NOW)).toBe(true);
    expect(notices()).toEqual([
      'Revisão semanal: Já faz mais de uma semana. Abra a Revisão da semana na Sala de Campanhas (tecla R).',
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
