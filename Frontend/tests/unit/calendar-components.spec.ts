import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commitAll } from '~/composables/ui/useUndo';
import { nextTick } from 'vue';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { useCalendar } from '~/features/calendar/composables/useCalendar';
import { useCalendarDrag } from '~/features/calendar/composables/useCalendarDrag';
import { dayToDeadline } from '~/features/calendar/composables/calendarDays';
import CalendarBoard from '~/features/calendar/components/CalendarBoard.vue';
import CalendarWeek from '~/features/calendar/components/CalendarWeek.vue';
import CalendarAgenda from '~/features/calendar/components/CalendarAgenda.vue';
import CalendarTaskCard from '~/features/calendar/components/CalendarTaskCard.vue';
import CalendarRoom from '~/features/calendar/components/CalendarRoom.vue';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useWeeklyReviewDialog } from '~/composables/ui/useWeeklyReviewDialog';

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
/** preenchido logo abaixo: os mocks de módulo sobem para o topo e só leem isto quando são chamados */
const testData = vi.hoisted(() => ({
  tasks: (() => []) as () => unknown[],
  projects: (() => []) as () => unknown[],
}));
const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('~/composables/api/useApi', () => ({
  useApiResource: () => ({
    list: () => Promise.resolve({ data: testData.projects(), error: null }),
  }),
  useApi: (path: string) => ({
    get: () => api.get(path),
    patch: (body?: unknown) => api.patch(path, body),
  }),
}));
vi.mock('~/composables/api/useTasksApi', () => ({
  useTasksApi: () => ({
    list: () => Promise.resolve({ data: testData.tasks(), error: null }),
    fetchHabitsDashboard: vi.fn().mockResolvedValue({ data: null, error: null }),
  }),
}));
vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    get: vi.fn().mockResolvedValue({}),
    post: vi.fn().mockResolvedValue({}),
    patch: vi.fn(),
  }),
}));
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }), useRouter: () => router }));
vi.mock('~/composables/audio/useGuildAudio', () => ({
  useGuildAudio: () => ({ playPaperFlipSound: vi.fn(), playWaxStampSound: vi.fn() }),
}));

const TODAY = '2026-12-16';

const tasks = () => [
  {
    _id: 't1',
    name: 'Ditado de tons',
    deadline: '2026-12-16T00:00:00.000Z',
    priority: 4,
    project: 'p1',
    status: 'doing',
    pomodorosPlanned: 4,
    pomodorosDid: 1,
  },
  {
    _id: 't2',
    name: 'Revisar cartões',
    deadline: '2026-12-16T00:00:00.000Z',
    priority: 1,
    project: 'p1',
  },
  { _id: 't3', name: 'Beber água', deadline: '2026-12-16T00:00:00.000Z', microTaskType: 'habit' },
  { _id: 't4', name: 'Escrever relatório', deadline: '2026-12-16T00:00:00.000Z', priority: 3 },
  {
    _id: 't5',
    name: 'Instalar o Anki',
    deadline: '2026-12-18T00:00:00.000Z',
    isConcluded: true,
    status: 'done',
  },
];
const projects = () => [
  {
    _id: 'p1',
    name: 'Chinês',
    color: '#c62828',
    deadline: '2026-12-19T00:00:00.000Z',
    status: 'in-progress',
  },
];

testData.tasks = tasks;
testData.projects = projects;

function setup() {
  useTaskStore().tasks = tasks() as never;
  useProjectStore().projects = projects() as never;
  const calendar = useCalendar();
  const drag = useCalendarDrag(() => {});
  return { calendar, drag };
}

beforeEach(() => {
  setActivePinia(createPinia());
  api.get.mockReset().mockResolvedValue({ data: [], error: null });
  api.patch.mockReset();
  router.push.mockReset();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 10, 0));
});

describe('CalendarBoard (mês)', () => {
  it('desenha 42 dias com os dias da semana, hoje e o dia escolhido marcados', () => {
    const { calendar, drag } = setup();
    const wrapper = mount(CalendarBoard, { props: { calendar, drag } });

    expect(wrapper.findAll('.weekday').map((w) => w.text())).toEqual([
      'Dom',
      'Seg',
      'Ter',
      'Qua',
      'Qui',
      'Sex',
      'Sáb',
    ]);
    expect(wrapper.findAll('.day')).toHaveLength(42);
    expect(wrapper.find('.day.is-today').attributes('data-day')).toBe(TODAY);
    expect(wrapper.find('.day.is-selected').attributes('data-day')).toBe(TODAY);
    expect(wrapper.findAll('.day.is-out').length).toBeGreaterThan(0);
  });

  it('mostra até 3 selos por dia, o resto como "+N", e a flâmula do prazo do projeto', () => {
    const { calendar, drag } = setup();
    const wrapper = mount(CalendarBoard, { props: { calendar, drag } });

    const today = wrapper.find(`.day[data-day="${TODAY}"]`);
    expect(today.findAll('.pip')).toHaveLength(3);
    expect(today.find('.more').text()).toBe('+1');
    // duas altas e uma baixa; o hábito, por último, fica no "+1"
    expect(today.findAll('.pip').map((p) => p.classes().find((c) => c.startsWith('is-')))).toEqual([
      'is-high',
      'is-high',
      'is-low',
    ]);

    expect(wrapper.find('.day[data-day="2026-12-18"] .pip.is-done').exists()).toBe(true);
    expect(wrapper.find('.day[data-day="2026-12-19"] .flag').exists()).toBe(true);
  });

  it('clicar num dia o escolhe; clicar num selo abre a missão sem escolher de novo', async () => {
    const { calendar, drag } = setup();
    const wrapper = mount(CalendarBoard, { props: { calendar, drag } });

    await wrapper.find('.day[data-day="2026-12-18"]').trigger('click');
    expect(wrapper.emitted('select')![0]).toEqual(['2026-12-18']);

    await wrapper.find(`.day[data-day="${TODAY}"] .pip`).trigger('click');
    expect(wrapper.emitted('open')).toHaveLength(1);
    expect((wrapper.emitted('open')![0]![0] as { id: string }).id).toBe('t1');
    expect(wrapper.emitted('select')).toHaveLength(1);
  });

  it('o teclado também escolhe o dia', async () => {
    const { calendar, drag } = setup();
    const wrapper = mount(CalendarBoard, { props: { calendar, drag } });

    await wrapper.find('.day[data-day="2026-12-22"]').trigger('keydown.enter');
    expect(wrapper.emitted('select')![0]).toEqual(['2026-12-22']);
  });

  it('o quadrado sob a missão arrastada ganha destaque', async () => {
    const { calendar, drag } = setup();
    const wrapper = mount(CalendarBoard, { props: { calendar, drag } });
    drag.overDay.value = '2026-12-22';
    await nextTick();

    expect(wrapper.find('.day.is-drop').attributes('data-day')).toBe('2026-12-22');
  });
});

describe('CalendarWeek', () => {
  it('uma faixa por dia, com as missões inteiras; prazos de projeto só informam', () => {
    const { calendar, drag } = setup();
    calendar.setView('week');
    const wrapper = mount(CalendarWeek, { props: { calendar, drag } });

    expect(wrapper.findAll('.row')).toHaveLength(7);
    const today = wrapper.find(`.row[data-day="${TODAY}"]`);
    expect(today.classes()).toContain('is-today');
    expect(today.findAll('.chip').map((c) => c.find('.chip-title').text())).toEqual([
      'Ditado de tons',
      'Escrever relatório',
      'Revisar cartões',
      'Beber água',
    ]);
    const deadline = wrapper.find('.row[data-day="2026-12-19"] .chip');
    expect(deadline.attributes('disabled')).toBeDefined();
    expect(wrapper.find('.row[data-day="2026-12-17"] .empty').exists()).toBe(true);
  });

  it('missão concluída e prazo não começam arrasto; missão aberta sim', async () => {
    const { calendar, drag } = setup();
    calendar.setView('week');
    const begin = vi.spyOn(drag, 'begin');
    const wrapper = mount(CalendarWeek, { props: { calendar, drag } });

    await wrapper.find('.row[data-day="2026-12-18"] .chip').trigger('pointerdown');
    await wrapper.find('.row[data-day="2026-12-19"] .chip').trigger('pointerdown');
    expect(begin).not.toHaveBeenCalled();

    await wrapper.find(`.row[data-day="${TODAY}"] .chip`).trigger('pointerdown');
    expect(begin).toHaveBeenCalledWith(expect.anything(), 't1', 'Ditado de tons');
  });
});

describe('CalendarAgenda', () => {
  it('lista o dia escolhido e troca para os próximos dias', async () => {
    const { calendar, drag } = setup();
    const wrapper = mount(CalendarAgenda, { props: { calendar, drag } });

    expect(wrapper.find('.heading').text()).toMatch(/16 de dezembro/);
    expect(wrapper.findAll('.note')).toHaveLength(4);

    await wrapper.findAll('.tab')[1]!.trigger('click');
    expect(calendar.agendaTab.value).toBe('week');
    // hoje, a missão feita de dia 18 e o prazo do projeto de dia 19
    expect(wrapper.findAll('.group')).toHaveLength(3);
  });

  it('a aba Plano mostra o plano do dia escolhido', async () => {
    const { calendar, drag } = setup();
    const wrapper = mount(CalendarAgenda, { props: { calendar, drag } });

    expect(wrapper.findAll('.tab').map((t) => t.text())).toEqual(['Dia', '7 dias', 'Plano']);
    await wrapper.findAll('.tab')[2]!.trigger('click');
    expect(calendar.agendaTab.value).toBe('plan');
    expect(wrapper.find('.plan').exists()).toBe(true);
    expect(wrapper.find('.list .notes').exists()).toBe(false); // as notas do dia saíram
  });

  it('um dia sem nada mostra a frase de vazio e só missões abrem o cartão', async () => {
    const { calendar, drag } = setup();
    const wrapper = mount(CalendarAgenda, { props: { calendar, drag } });

    await wrapper.find('button.note').trigger('click');
    expect(wrapper.emitted('open')).toHaveLength(1);

    calendar.select('2026-12-21');
    await nextTick();
    expect(wrapper.find('.empty').text()).toBe('Nada marcado para este dia.');
  });
});

describe('CalendarTaskCard', () => {
  const item = () =>
    ({
      id: 't1',
      kind: 'task',
      day: '2026-12-16',
      title: 'Ditado de tons',
      projectName: 'Chinês',
      color: '#c62828',
      priority: 'high',
      done: false,
      task: { status: 'doing', pomodorosPlanned: 4, pomodorosDid: 1 },
    }) as never;

  it('mostra os dados da missão', () => {
    const wrapper = mount(CalendarTaskCard, { props: { item: item() } });

    expect(wrapper.find('.title').text()).toBe('Ditado de tons');
    expect(wrapper.text()).toContain('Chinês');
    expect(wrapper.text()).toContain('Em andamento');
    expect(wrapper.text()).toContain('Alta');
    expect(wrapper.text()).toContain('1 de 4');
    expect((wrapper.find('input[type=date]').element as HTMLInputElement).value).toBe('2026-12-16');
  });

  it('concluir, abrir no mural, fechar e Esc avisam quem abriu o cartão', async () => {
    const wrapper = mount(CalendarTaskCard, { props: { item: item() } });

    await wrapper.find('.btn.primary').trigger('click');
    await wrapper.findAll('.btn')[1]!.trigger('click');
    await wrapper.find('.close').trigger('click');
    await wrapper.find('.card').trigger('keydown.esc');

    expect(wrapper.emitted('conclude')).toHaveLength(1);
    expect(wrapper.emitted('open-mural')).toHaveLength(1);
    expect(wrapper.emitted('close')).toHaveLength(2);
  });

  it('só uma data inteira muda o prazo; apagar o campo não faz nada', async () => {
    const wrapper = mount(CalendarTaskCard, { props: { item: item() } });
    const input = wrapper.find('input[type=date]');

    await input.setValue('2026-12-23');
    await input.setValue('');

    expect(wrapper.emitted('reschedule')).toEqual([['2026-12-23']]);
  });

  it('missão concluída não pode ser concluída de novo nem mudar de prazo', () => {
    const wrapper = mount(CalendarTaskCard, {
      props: { item: { ...(item() as object), done: true } as never },
    });

    expect(wrapper.find('.btn.primary').attributes('disabled')).toBeDefined();
    expect(wrapper.find('.btn.primary').text()).toBe('Concluída');
    expect(wrapper.find('input[type=date]').attributes('disabled')).toBeDefined();
  });
});

describe('CalendarRoom', () => {
  const stubs = { NuxtLink: { template: '<a><slot /></a>' } };

  afterEach(() => vi.unstubAllGlobals());

  async function mountRoom(phone = false) {
    resetPhoneLayout();
    vi.stubGlobal('matchMedia', () => ({
      matches: phone,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    useTaskStore().tasks = tasks() as never;
    useProjectStore().projects = projects() as never;
    const wrapper = mount(CalendarRoom, { global: { stubs } });
    await flushPromises();
    return wrapper;
  }

  it('monta a sala pintada com o mês, a agenda e as placas', async () => {
    const wrapper = await mountRoom();

    expect(wrapper.find('.stage').exists()).toBe(true);
    expect(wrapper.find('.sign-title').text()).toBe('Dezembro 2026');
    expect(wrapper.findAll('.day')).toHaveLength(42);
    expect(wrapper.find('.agenda').exists()).toBe(true);
    expect(wrapper.findAll('.plaque').map((p) => p.text())).toEqual([
      'Hoje',
      'Mês',
      'Semana',
      'Revisão',
    ]);
    expect(wrapper.find('.plaque.is-pressed').text()).toBe('Mês');
  });

  it('as setas mudam o mês, "Semana" troca a visão e "Hoje" volta', async () => {
    const wrapper = await mountRoom();

    await wrapper.findAll('.arrow')[1]!.trigger('click');
    expect(wrapper.find('.sign-title').text()).toBe('Janeiro 2027');

    await wrapper.findAll('.plaque')[2]!.trigger('click');
    expect(wrapper.findAll('.row')).toHaveLength(7);
    expect(wrapper.find('.plaque.is-pressed').text()).toBe('Semana');

    await wrapper.findAll('.plaque')[0]!.trigger('click');
    expect(wrapper.find('.sign-title').text()).toMatch(/dezembro 2026/);
  });

  it('a revisão da semana abre da sala, na cena e no celular', async () => {
    const review = useWeeklyReviewDialog();
    review.close();
    const scene = await mountRoom();
    await scene.findAll('.plaque')[3]!.trigger('click');
    expect(review.isOpen.value).toBe(true);

    review.close();
    const mobile = await mountRoom(true);
    await mobile
      .findAll('button')
      .find((b) => b.text() === 'Revisão da semana')!
      .trigger('click');
    expect(review.isOpen.value).toBe(true);
    review.close();
  });

  it('um selo abre o cartão; Esc fecha; "Abrir no mural" vai para a tela de tarefas', async () => {
    const wrapper = await mountRoom();

    await wrapper.find(`.day[data-day="${TODAY}"] .pip`).trigger('click');
    expect(wrapper.find('.card .title').text()).toBe('Ditado de tons');

    await wrapper.findAll('.card .btn')[1]!.trigger('click');
    expect(router.push).toHaveBeenCalledWith({ path: '/tasks', query: { taskId: 't1' } });

    await wrapper.find('.card').trigger('keydown.esc');
    expect(wrapper.find('.card').exists()).toBe(false);
  });

  it('concluir pelo cartão chama o servidor e fecha', async () => {
    api.patch.mockResolvedValue({
      data: { ...tasks()[0], isConcluded: true, status: 'done' },
      error: null,
    });
    const wrapper = await mountRoom();

    await wrapper.find(`.day[data-day="${TODAY}"] .pip`).trigger('click');
    await wrapper.find('.card .btn.primary').trigger('click');
    await flushPromises();

    expect(wrapper.find('.card').exists()).toBe(false);
    // o servidor só fica sabendo quando o prazo do "Desfazer" acaba
    expect(api.patch).not.toHaveBeenCalled();
    await commitAll();
    expect(api.patch).toHaveBeenCalledWith('/tasks/t1/conclude', {});
  });

  it('mudar o prazo no cartão grava o novo dia ao meio-dia', async () => {
    api.patch.mockResolvedValue({
      data: { ...tasks()[0], deadline: dayToDeadline('2026-12-23') },
      error: null,
    });
    const wrapper = await mountRoom();

    await wrapper.find(`.day[data-day="${TODAY}"] .pip`).trigger('click');
    await wrapper.find('.card input[type=date]').setValue('2026-12-23');
    await flushPromises();

    expect(api.patch).toHaveBeenCalledWith('/tasks/t1', { deadline: dayToDeadline('2026-12-23') });
  });

  it('no celular mostra o mês e, logo abaixo, as missões do dia escolhido', async () => {
    const wrapper = await mountRoom(true);

    expect(wrapper.find('.stage').exists()).toBe(false);
    expect(wrapper.find('.phone-title').text()).toBe('Agenda');
    expect(wrapper.find('.month-name').text()).toBe('Dezembro');
    // a última semana da grade é toda de janeiro: não aparece
    expect(wrapper.findAll('.month .day')).toHaveLength(35);
    expect(wrapper.find('.day-title').text()).toBe('Quarta, 16 · 4 missões');
    expect(wrapper.findAll('.ph-card')).toHaveLength(4);

    await wrapper.find('[aria-label^="Próximo mês"]').trigger('click');
    expect(wrapper.find('.month-name').text()).toBe('Janeiro 2027');
    expect(wrapper.find('.day-title').text()).toBe('Quarta, 16 de dezembro · 4 missões');
    await wrapper.find('[aria-label^="Mês anterior"]').trigger('click');

    await wrapper.find('.month .day[data-day="2026-12-01"]').trigger('click');
    expect(wrapper.find('.day-title').text()).toBe('Terça, 1');
    expect(wrapper.text()).toContain('Nada marcado para este dia.');

    await wrapper.find(`.month .day[data-day="${TODAY}"]`).trigger('click');
    await wrapper.find('.ph-card').trigger('click');
    expect(wrapper.find('.card .title').text()).toBe('Ditado de tons');
  });

  it('no celular alterna para a semana: sete dias em lista, escolha do dia e abertura do item', async () => {
    const wrapper = await mountRoom(true);

    await wrapper.find('[data-view="week"]').trigger('click');
    expect(wrapper.findAll('.week-day')).toHaveLength(7);
    expect(wrapper.find('.day-title').exists()).toBe(false);
    expect(wrapper.find('.month-name').text()).toBe('13 a 19 de dezembro');
    expect(wrapper.findAll(`.week-day[data-day="${TODAY}"] .week-item`)).toHaveLength(4);

    await wrapper.find('[aria-label="Próxima semana"]').trigger('click');
    expect(wrapper.find('.month-name').text()).toBe('20 a 26 de dezembro');
    await wrapper.find('[aria-label="Semana anterior"]').trigger('click');

    await wrapper.find('.week-day[data-day="2026-12-14"] .week-head').trigger('click');
    expect(wrapper.find('.week-day.is-selected').attributes('data-day')).toBe('2026-12-14');

    await wrapper.find(`.week-day[data-day="${TODAY}"] button.week-item`).trigger('click');
    expect(wrapper.find('.card .title').text()).toBe('Ditado de tons');

    await wrapper.find('[data-view="month"]').trigger('click');
    expect(wrapper.findAll('.month .day').length).toBeGreaterThan(27);
  });
});
