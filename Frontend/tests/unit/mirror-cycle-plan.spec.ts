// Plano de 4 a 8 semanas (Fase 15B, itens 23 e 28).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
    remove: () => http.remove(path),
  }),
}));
vi.mock('~/composables/useSuggestions', () => ({
  useSuggestions: () => ({ isOn: () => true }),
  openWhy: vi.fn(),
}));
const openRecovery = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useRecovery', () => ({
  useRecovery: () => ({ open: openRecovery }),
}));

import { cyclePlan, cyclePlanVersion, type CyclePlanView } from '~/composables/useCyclePlan';
import CyclePlanLine from '~/features/mirror/components/CyclePlanLine.vue';
import CyclePlanPanel from '~/features/mirror/components/CyclePlanPanel.vue';
import CyclePlanReview from '~/features/mirror/components/CyclePlanReview.vue';
import RecoveryDayLine from '~/features/mirror/components/RecoveryDayLine.vue';
import {
  basisText,
  makerRhythmNote,
  planLine,
  planProblem,
  startingGoal,
  waveWeekKinds,
  weekGoalNote,
  type PlanOptions,
} from '~/features/mirror/utils/cyclePlan';

const ok = (data: unknown) => Promise.resolve({ data, error: null });
const fail = () => Promise.resolve({ data: null, error: { status: 500 } });
const numbers = { activeDays: 3, minutes: 180, tasks: 2, quality: null };
const week = { from: '2026-12-30', to: '2027-01-05' };
const plan = (extra: Partial<CyclePlanView> = {}): CyclePlanView => ({
  from: '2026-12-23',
  to: '2027-02-02',
  weeks: 6,
  week: 2,
  over: false,
  main: {
    projectId: 'tcc',
    name: 'TCC',
    workType: 'writing',
    goal: 300,
    weekGoal: 300,
    minutes: 180,
  },
  support: null,
  habit: null,
  others: 0,
  current: { ...numbers, ...week },
  total: { ...numbers, minutes: 1440 },
  history: [
    { from: '2026-12-23', to: '2026-12-29', minutes: 270 },
    { ...week, minutes: 180 },
  ],
  ...extra,
});
const options: PlanOptions = {
  projects: [
    { id: 'tcc', name: 'TCC', workType: 'writing', usual: 240, planned: 600 },
    { id: 'ingles', name: 'Inglês', workType: null, usual: null, planned: null },
  ],
  habits: [{ id: 'h1', name: 'Meditar' }],
  recordedDays: 20,
  basisDays: 28,
};

let current: CyclePlanView | null = null;
beforeEach(() => {
  setActivePinia(createPinia());
  for (const mock of Object.values(http)) mock.mockReset();
  openRecovery.mockReset();
  current = null;
  cyclePlan.value = null;
  http.get.mockImplementation((path: string) =>
    ok(path.endsWith('/options') ? options : path.endsWith('/portrait') ? {} : { plan: current }),
  );
});

const open = async (value: CyclePlanView | null = null) => {
  current = value;
  const wrapper = mount(CyclePlanPanel);
  await flushPromises();
  return wrapper;
};
const press = async (wrapper: VueWrapper<any>, text: string) => {
  await wrapper
    .findAll('button')
    .find((b) => b.text() === text)!
    .trigger('click');
  await flushPromises();
};

describe('textos', () => {
  it('a linha diz a semana e quanto falta, sem cobrar', () => {
    expect(planLine(plan())).toBe('Semana 2 de 6 · TCC: 3 h de 5 h');
    expect(planLine(plan({ currentIntensity: 'heavy' }))).toBe(
      'Semana 2 de 6 · TCC: 3 h de 5 h · Pesada',
    );
    expect(planLine(plan({ recoveryToday: true }))).toBe(
      'Semana 2 de 6 · TCC: 3 h de 5 h · Dia de recuperação',
    );
    expect(planLine(plan({ over: true }))).toBe('Seu plano de 6 semanas terminou');
    expect(weekGoalNote(plan({ main: { ...plan().main, weekGoal: 360 } }))).toContain('Semana pesada');
    expect(
      weekGoalNote(plan({ currentIntensity: 'light', main: { ...plan().main, weekGoal: 210 } })),
    ).toContain('deload');
    expect(makerRhythmNote('heavy', false, 120)).toContain('120 min');
    expect(makerRhythmNote('medium', true, 60)).toContain('recuperação');
  });

  it('a meta sugerida vem do costume, depois da meta do projeto, e diz de onde veio', () => {
    const [tcc, english] = options.projects;
    expect(startingGoal(tcc)).toBe(240);
    expect(startingGoal({ ...tcc!, usual: null })).toBe(600);
    expect(startingGoal(english)).toBe(120);
    expect(basisText(tcc!, options)).toBe(
      'Você faz cerca de 4 h por semana nele. É um palpite: só há 20 dias de registro.',
    );
    expect(basisText(tcc!, { ...options, recordedDays: 28 })).not.toContain('palpite');
    expect(basisText(english!, options)).toContain('Ainda não há registro');
  });

  it('explica o que falta antes de guardar', () => {
    const input = {
      weeks: 6 as const,
      mainId: 'tcc',
      mainGoal: 300,
      supportId: null,
      supportGoal: null,
      habitId: null,
    };
    expect(planProblem(input)).toBe('');
    expect(planProblem({ ...input, mainId: '' })).toContain('principal');
    expect(planProblem({ ...input, mainGoal: 0 })).toContain('meia hora');
    expect(planProblem({ ...input, supportId: 'ingles', supportGoal: 300 })).toContain('menor');
  });
});

describe('CyclePlanPanel', () => {
  it('sem plano, só oferece montar; o apoio sugerido fica abaixo do principal', async () => {
    const wrapper = await open();
    expect(wrapper.find('form').exists()).toBe(false);
    await press(wrapper, 'Montar um plano');
    await wrapper.find('form').trigger('submit');
    expect(wrapper.text()).toContain('Escolha o projeto principal.');
    expect(http.post).not.toHaveBeenCalled();

    await wrapper.find('[name="main"]').setValue('ingles');
    await wrapper.find('[name="support"]').setValue('tcc');
    await press(wrapper, '4 semanas');
    const before = cyclePlanVersion.value;
    http.post.mockImplementation(() => ok({ plan: plan() }));
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/mirror/plan', {
      weeks: 4,
      mainId: 'ingles',
      mainGoal: 120,
      supportId: 'tcc',
      supportGoal: 90,
      habitId: null,
    });
    // o Plano do dia pede a ordem de novo
    expect(cyclePlanVersion.value).toBe(before + 1);
    expect(wrapper.text()).toContain('Semana 2 de 6');
  });

  it('muda as horas em meia hora, avisa que trocar o principal recomeça e guarda o texto no erro', async () => {
    const wrapper = await open(plan());
    await press(wrapper, 'Mudar');
    await wrapper.find('[name="main-hours"]').setValue('2.5');
    http.post.mockImplementation(fail);
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(http.post.mock.calls[0]![1]).toMatchObject({ mainId: 'tcc', mainGoal: 150, weeks: 6 });
    expect(wrapper.text()).toContain('Não foi possível guardar agora.');
    expect((wrapper.find('[name="main-hours"]').element as HTMLInputElement).value).toBe('2.5');
    await wrapper.find('[name="main"]').setValue('ingles');
    expect(wrapper.text()).toContain('recomeça as semanas');
  });

  it('um projeto que fechou precisa ser escolhido de novo', async () => {
    const wrapper = await open(plan({ main: { ...plan().main, projectId: 'antigo', name: null } }));
    expect(wrapper.text()).toContain('Projeto apagado');
    await press(wrapper, 'Mudar');
    await wrapper.find('form').trigger('submit');
    expect(wrapper.text()).toContain('Escolha o projeto principal.');
  });

  it('diz por que a meta está menor: a semana leve ou o ajuste aceito', async () => {
    const main = { ...plan().main, weekGoal: 210 };
    expect((await open(plan({ main }))).text()).toContain('por causa da semana leve');
    const eased = await open(plan({ main: { ...main, eased: true } }));
    expect(eased.text()).toContain('por um ajuste que você aceitou');
  });

  it('parar pede confirmação', async () => {
    const wrapper = await open(plan());
    await press(wrapper, 'Parar');
    expect(http.remove).not.toHaveBeenCalled();
    http.remove.mockImplementation(() => ok({ plan: null }));
    await press(wrapper, 'Parar');
    expect(http.remove).toHaveBeenCalledWith('/mirror/plan');
    expect(wrapper.text()).toContain('Montar um plano');
  });

  it('no fim, mostra o resumo e repete com as mesmas escolhas', async () => {
    const wrapper = await open(plan({ over: true, week: 6 }));
    expect(wrapper.text()).toContain('O plano terminou');
    expect(wrapper.text()).toContain('4 h por semana em média');
    http.post.mockImplementation(() => ok({ plan: plan({ week: 1 }) }));
    await press(wrapper, 'Repetir');
    expect(http.post.mock.calls[0]![1]).toMatchObject({ mainId: 'tcc', mainGoal: 300, weeks: 6 });
    expect(wrapper.text()).toContain('Semana 1 de 6');
  });
});

describe('fora da gaveta', () => {
  it('o Gabinete não mostra nada sem plano', async () => {
    const wrapper = mount(CyclePlanLine);
    await flushPromises();
    expect(wrapper.find('button').exists()).toBe(false);
    cyclePlan.value = plan();
    await flushPromises();
    await wrapper.find('button').trigger('click');
    expect(wrapper.emitted('open')).toHaveLength(1);
  });

  it('a revisão semanal segue sem o bloco quando o servidor não responde', async () => {
    http.get.mockImplementation(fail);
    const offline = mount(CyclePlanReview);
    await flushPromises();
    expect(offline.text()).toBe('');
    http.get.mockImplementation(() => ok({ plan: plan() }));
    const wrapper = mount(CyclePlanReview);
    await flushPromises();
    expect(wrapper.text()).toContain('Semana anterior do plano: 4 h 30 min.');
    expect(wrapper.text()).toContain('sem nota');
  });

  it('monta ondas com deload e dias de recuperação, e aciona Quest de Recuperação no dia leve', async () => {
    const wrapper = await open();
    await press(wrapper, 'Montar um plano');
    await wrapper.find('[name="main"]').setValue('tcc');
    await press(wrapper, '4 semanas');
    await press(wrapper, 'Ondas com deload');
    await press(wrapper, 'Dom');
    http.post.mockImplementation(() =>
      ok({
        plan: plan({
          weeks: 4,
          week: 3,
          weekKinds: waveWeekKinds(4),
          currentIntensity: 'heavy',
          makerMinutes: 120,
          makerBlocks: 2,
          recoveryWeekdays: [0],
          recoveryToday: false,
          main: { ...plan().main, goal: 240, weekGoal: 290 },
        }),
      }),
    );
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/mirror/plan', {
      weeks: 4,
      mainId: 'tcc',
      mainGoal: 240,
      supportId: null,
      supportGoal: null,
      habitId: null,
      weekKinds: ['medium', 'medium', 'heavy', 'light'],
      recoveryWeekdays: [0],
    });
    expect(wrapper.text()).toContain('Semana pesada');
    expect(wrapper.text()).toContain('Blocos Maker nesta semana: 2');
    expect(wrapper.text()).toContain('Dias fixos de recuperação: Dom.');

    // marcar hoje como recuperação e abrir Quest de Recuperação
    http.post.mockImplementation(() =>
      ok({
        plan: plan({
          weeks: 4,
          week: 3,
          weekKinds: waveWeekKinds(4),
          currentIntensity: 'heavy',
          makerMinutes: 60,
          makerBlocks: 2,
          recoveryWeekdays: [0],
          recoveryToday: true,
        }),
      }),
    );
    await press(wrapper, 'Marcar hoje como recuperação');
    expect(http.post).toHaveBeenLastCalledWith('/mirror/plan/recovery-day', { active: true });
    expect(wrapper.text()).toContain('Hoje é dia de recuperação deliberada');
    await press(wrapper, 'Fazer Quest de Recuperação');
    expect(openRecovery).toHaveBeenCalledTimes(1);

    // linha dedicada no Gabinete / Agenda
    const line = mount(RecoveryDayLine, {
      props: {
        cycleDay: {
          week: 3,
          weeks: 4,
          intensity: 'heavy',
          recoveryDay: true,
          capacityFactor: 0.5,
          makerMinutes: 60,
          workType: 'writing',
          weekFrom: '2026-12-30',
          weekTo: '2027-01-05',
        },
        light: { reason: 'recovery', heldBack: 2, heldIds: ['a', 'b'] },
      },
    });
    expect(line.text()).toContain('Dia de recuperação: 2 pesadas fora das sugestões.');
    await line.find('button').trigger('click');
    expect(openRecovery).toHaveBeenCalledTimes(2);
  });
});
