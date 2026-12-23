// Tela Evolução (Fase 17, item 3): contas dos gráficos e os três painéis da visão de tempo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';

const get = vi.hoisted(() => vi.fn());
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({ get: () => get(path) }),
}));

import EvolutionRoom from '~/features/evolution/components/EvolutionRoom.vue';
import {
  clock,
  projectRows,
  timeFinding,
  timePoints,
  timeTicks,
  whereFinding,
  type EvolutionTimeView,
  type EvolutionWeek,
} from '~/features/evolution/utils/evolution';

const day = (n: number) => new Date(Date.UTC(2026, 0, 5 + n)).toISOString().slice(0, 10);
const weeks = (n: number, quest = 120, upkeep = 60): EvolutionWeek[] =>
  Array.from({ length: n }, (_, i) => ({ from: day(i * 7), to: day(i * 7 + 6), quest, upkeep }));

const time = (extra: Partial<EvolutionTimeView> = {}): EvolutionTimeView => ({
  period: 12,
  weeks: weeks(12),
  until: '2026-12-20',
  usual: 200,
  now: { minutes: 2160, tasks: 31, activeDays: 4.5 },
  before: { minutes: 1800, tasks: 20, activeDays: 4 },
  byProject: [
    { id: 'p1', name: 'Monografia', minutes: 1500 },
    { id: null, name: null, minutes: 660 },
  ],
  byType: [
    { type: null, minutes: 1500 },
    { type: 'maintenance', minutes: 660 },
  ],
  ...extra,
});
const forecast = {
  totalHours: 100,
  doneHours: 62,
  remainingHours: 38,
  weeklyPlanned: 5,
  weeklyActual: 4,
  deadline: '2027-03-05T00:00:00.000Z',
  finishAtPlannedPace: null,
  finishAtActualPace: '2027-03-14T12:00:00.000Z',
  slackWeeksPlanned: null,
  slackWeeksActual: -1.3,
  requiredWeekly: null,
  status: 'late',
  currentWave: null,
};
const project = (n: number, extra: object = {}) => ({
  id: `p${n}`,
  name: `Projeto ${n}`,
  done: 62,
  planned: 68,
  forecast,
  ...extra,
});

describe('contas da Evolução', () => {
  it('mostra horas curtas', () => {
    expect([0, 48, 60, 304, 1500].map(clock)).toEqual(['0 min', '48 min', '1h', '5h04', '25h']);
  });

  it('uma coluna por semana, ou médias de quatro quando o período é longo', () => {
    expect(timePoints(weeks(12))).toHaveLength(12);
    const year = weeks(52).map((week, i) => ({ ...week, quest: i < 48 ? 0 : (i - 47) * 60 }));
    const points = timePoints(year);
    expect(points).toHaveLength(13);
    expect(points.at(-1)).toMatchObject({ quest: 150, upkeep: 60 });
    // sobra fica no bloco mais antigo, com a média só das semanas que tem
    expect(timePoints(weeks(18))[0]).toMatchObject({ quest: 120, upkeep: 60 });
    expect(timePoints(weeks(18))).toHaveLength(5);
  });

  it('o eixo tem marcas redondas e cobre o maior valor', () => {
    expect(timeTicks(1)).toEqual([0, 15]);
    expect(timeTicks(620)).toEqual([0, 180, 360, 540, 720]);
    for (const max of [59, 61, 700, 3000, 10_000]) {
      const ticks = timeTicks(max);
      expect(ticks.at(-1)).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThanOrEqual(5);
    }
  });

  it('só compara quando há com o que comparar', () => {
    expect(timeFinding(time())).toBe(
      'Média de 3h por semana nas últimas 12 semanas. Eram 2h30 nas 12 anteriores.',
    );
    const short = { before: null, weeks: weeks(1), now: { minutes: 180, tasks: 1, activeDays: 2 } };
    expect(timeFinding(time({ ...short, usual: null }))).toBe(
      'Média de 3h por semana em 1 semana. O seu normal aparece depois de 4 semanas.',
    );
    expect(timeFinding(time({ before: null }))).toContain('Ainda não há um período anterior completo');
  });

  it('junta o resto em "Outros" e soma 100%', () => {
    const byProject = Array.from({ length: 9 }, (_, i) => ({
      id: `p${i}`,
      name: `P${i}`,
      minutes: 100,
    }));
    const rows = projectRows(time({ byProject }));
    expect(rows.map((row) => row.name)).toEqual(['P0', 'P1', 'P2', 'P3', 'P4', 'Outros 4']);
    expect(rows.reduce((sum, row) => sum + row.value, 0)).toBe(900);
    expect(whereFinding(rows)).toBe('P0 ficou com 11% das suas horas.');
    expect(whereFinding([])).toBe('');
  });
});

describe('EvolutionRoom', () => {
  let wrapper: VueWrapper;
  let answers: { time: unknown; projects: unknown };
  const open = async () => {
    wrapper = mount(EvolutionRoom, { attachTo: document.body });
    await flushPromises();
    return wrapper;
  };
  const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!;

  beforeEach(() => {
    answers = {
      time: { data: time(), error: null },
      projects: { data: { projects: [project(1)], unmeasured: [] }, error: null },
    };
    get.mockReset();
    get.mockImplementation((path: string) =>
      Promise.resolve(path.startsWith('/evolution/time') ? answers.time : answers.projects),
    );
  });
  afterEach(() => wrapper.unmount());

  it('responde as três perguntas, com o período anterior ao lado', async () => {
    const text = (await open()).text();
    expect(text).toContain('Média de 3h por semana nas últimas 12 semanas');
    expect(text).toContain('antes: 30h');
    expect(text).toContain('Monografia ficou com 69% das suas horas.');
    expect(text).toContain('62% feito');
    expect(text).toContain('1,3 semanas de atraso');
    expect(text).toContain('até 20 de dezembro');
    expect(wrapper.findAll('.mark')).toHaveLength(12);
    expect(wrapper.findAll('.plan')).toHaveLength(1);
  });

  it('trocar o período relê só o tempo, e a resposta atrasada do período antigo é ignorada', async () => {
    await open();
    let late!: (value: unknown) => void;
    get.mockImplementationOnce(() => new Promise((resolve) => (late = resolve)));
    await button('4 semanas').trigger('click');
    await button('1 ano').trigger('click');
    await flushPromises();
    expect(get.mock.calls.map(([path]) => path)).toEqual([
      '/evolution/time?weeks=12',
      '/evolution/projects',
      '/evolution/time?weeks=4',
      '/evolution/time?weeks=52',
    ]);
    late({ data: time({ weeks: weeks(4) }), error: null });
    await flushPromises();
    expect(wrapper.findAll('.mark')).toHaveLength(12);
  });

  it('agrupa por tipo e diz como diminuir o "Sem tipo"', async () => {
    await open();
    expect(wrapper.text()).not.toContain('escolha o tipo');
    await button('Por tipo').trigger('click');
    expect(wrapper.text()).toContain('O maior pedaço está em “Sem tipo”: 69% das suas horas.');
    expect(wrapper.text()).toContain('escolha o tipo na edição do projeto ou da tarefa');
  });

  it('sem dados, admite que não sabe e não desenha gráfico', async () => {
    const none = { minutes: 0, tasks: 0, activeDays: 0 };
    const empty = { weeks: [], usual: null, now: none, before: null, byProject: [], byType: [] };
    answers.time = { data: time(empty), error: null };
    answers.projects = { data: { projects: [], unmeasured: [{ id: 'x', name: 'Ideia' }] }, error: null };
    await open();
    expect(wrapper.findAll('.evo-unknown')).toHaveLength(3);
    expect(wrapper.find('.mark').exists()).toBe(false);
    expect(wrapper.text()).toContain('horas previstas ainda: Ideia.');
  });

  it('uma leitura que falha não derruba as outras e dá para tentar de novo', async () => {
    answers.projects = { data: null, error: new Error('fora do ar') };
    await open();
    expect(wrapper.findAll('.mark')).toHaveLength(12);
    answers.projects = { data: { projects: [project(1)], unmeasured: [] }, error: null };
    await button('Tentar de novo').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('62% feito');
  });

  it('mostra três frascos e abre o resto; sem plano não há seta', async () => {
    const many = [1, 2, 3, 4, 5].map((n) => project(n, { planned: null }));
    answers.projects = { data: { projects: many, unmeasured: [] }, error: null };
    await open();
    expect(wrapper.findAll('.flasks li')).toHaveLength(3);
    expect(wrapper.find('.plan').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('seta dourada');
    await button('Ver os 5 projetos').trigger('click');
    expect(wrapper.findAll('.flasks li')).toHaveLength(5);
  });

  it('a dica abre no foco e fecha com Esc', async () => {
    await open();
    await wrapper.find('.mark').trigger('focus');
    expect(wrapper.find('.chart-tip').text()).toContain('Missões: 2h');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();
    expect(wrapper.find('.chart-tip').exists()).toBe(false);
  });
});
