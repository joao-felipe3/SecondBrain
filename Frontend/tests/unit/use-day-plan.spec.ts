import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, h, ref, type Ref } from 'vue';
import AgendaPlan from '~/features/calendar/components/AgendaPlan.vue';
import { resetDayPlanState, useDayPlan } from '~/composables/useDayPlan';
import { useRiskAlerts } from '~/composables/useRiskAlerts';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { resetPomodoroState } from '~/composables/usePomodoro';
import { currentLightWeek, withLightWeek } from '~/composables/useLightWeek';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { exitFocusMode } from '~/composables/ui/useFocusMode';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { dayToDeadline, todayKey } from '~/composables/utils/dayKeys';
import { useTaskStore } from '~/stores/task';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), alertsLoad: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => api.get(path),
    post: (body: unknown) => api.post(path, body),
    patch: vi.fn(),
  }),
  useApiResource: () => ({}),
}));
const http = vi.hoisted(() => ({
  get: vi.fn().mockResolvedValue({}),
  post: vi.fn().mockResolvedValue({}),
  patch: vi.fn(),
}));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('~/stores/alerts', () => ({ useAlertsStore: () => ({ loadAlerts: api.alertsLoad }) }));

const TODAY = todayKey();
const serverPlan = (extra: Record<string, unknown> = {}) => ({
  date: TODAY,
  capacityMinutes: 240,
  top: [{ task: { id: 's1', name: 'Do servidor' }, score: 120, reasons: ['Libera 2 tarefas'] }],
  blocks: [{ task: { id: 's1', name: 'Do servidor' }, pomodoros: 2, reasons: [] }],
  risks: [
    {
      task: { id: 's2', name: 'Velha' },
      kind: 'overdue',
      reason: 'Atrasada há 2 dias',
      suggestedDay: '2099-01-05',
    },
  ],
  today: { shown: [{ task: { id: 's1', name: 'Do servidor' }, score: 1, reasons: [] }], hidden: [] },
  ...extra,
});

let wrapper: VueWrapper | null = null;
let day: Ref<string>;

const Host = defineComponent({
  setup() {
    const result = useDayPlan(day);
    return () => h('div', { class: 'host' }, result.plan.value.source);
  },
});

beforeEach(() => {
  vi.useFakeTimers();
  setActivePinia(createPinia());
  api.get.mockReset();
  api.post.mockReset().mockResolvedValue({ data: { created: 0 }, error: null });
  api.alertsLoad.mockReset();
  resetDayPlanState();
  resetPomodoroState();
  resetSettingsState();
  exitFocusMode();
  clearNotices();
  window.localStorage.clear();
  day = ref(TODAY);
  useTaskStore().tasks = [
    {
      _id: 'l1',
      name: 'Local',
      status: 'todo',
      priority: 1,
      pomodorosPlanned: 4,
      deadline: dayToDeadline(TODAY),
    },
  ] as any;
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.useRealTimers();
});

const mountHost = async () => {
  wrapper = mount(Host);
  await flushPromises();
  return wrapper;
};

describe('useDayPlan', () => {
  it('sem servidor, mostra o plano local', async () => {
    api.get.mockResolvedValue({ data: null, error: new Error('fora do ar') });
    const w = await mountHost();
    expect(w.text()).toBe('local');
  });

  it('com rotina, o plano do servidor vale mesmo com capacidade diferente da das configurações', async () => {
    api.get.mockResolvedValue({
      data: serverPlan({ capacityMinutes: 150, capacitySource: 'routine' }),
      error: null,
    });
    let view: any;
    wrapper = mount(
      defineComponent({
        setup() {
          view = useDayPlan(day);
          return () => h('div', view.plan.value.source);
        },
      }),
    );
    await flushPromises();
    expect(view.plan.value.source).toBe('server');
    expect(view.plan.value.capacityMinutes).toBe(150);
    expect(view.plan.value.capacitySource).toBe('routine');
  });

  it('sem rotina, plano do servidor com outra capacidade continua sendo recusado (vale o local)', async () => {
    api.get.mockResolvedValue({
      data: serverPlan({ capacityMinutes: 150, capacitySource: 'query' }),
      error: null,
    });
    let view: any;
    wrapper = mount(
      defineComponent({
        setup() {
          view = useDayPlan(day);
          return () => h('div', view.plan.value.source);
        },
      }),
    );
    await flushPromises();
    expect(view.plan.value.source).toBe('local');
  });

  it('o modo do dia encolhe o plano local, aceita o do servidor e pede de novo quando muda', async () => {
    const character = useCharacter().snapshot;
    character.value = { dayEnergy: { day: TODAY, factor: 0.6 } } as any;
    api.get.mockResolvedValue({ data: null, error: new Error('x') });
    let view: any;
    wrapper = mount(
      defineComponent({
        setup() {
          view = useDayPlan(day);
          return () => h('div', view.plan.value.source);
        },
      }),
    );
    await flushPromises();
    expect(view.plan.value).toMatchObject({ source: 'local', capacityMinutes: 144 });
    // o servidor recebe a capacidade cheia e aplica o modo sozinho
    expect(String(api.get.mock.calls[0]![0])).toContain('capacityMinutes=240');

    api.get.mockResolvedValue({
      data: serverPlan({ capacityMinutes: 288, baseCapacityMinutes: 240 }),
      error: null,
    });
    character.value = { dayEnergy: { day: TODAY, factor: 1.2 } } as any;
    await vi.advanceTimersByTimeAsync(600);
    await flushPromises();
    expect(view.plan.value).toMatchObject({ source: 'server', capacityMinutes: 288 });
    resetCharacterState();
  });

  it('a semana leve chega com o plano, vale para os dias dela e, ao mudar, pede o plano de novo', async () => {
    const week = { from: TODAY, to: '2099-01-01', factor: 0.7 };
    api.get.mockResolvedValue({ data: serverPlan({ lightWeek: week }), error: null });
    let view: any;
    wrapper = mount(
      defineComponent({
        setup() {
          view = useDayPlan(day);
          return () => h('div', view.plan.value.source);
        },
      }),
    );
    await flushPromises();
    expect(view.dayFactor.value).toBe(0.7);
    await vi.advanceTimersByTimeAsync(2000);
    const calls = api.get.mock.calls.length;
    api.get.mockResolvedValue({ data: serverPlan({ lightWeek: null }), error: null });
    currentLightWeek.value = null;
    await vi.advanceTimersByTimeAsync(2000);
    expect(view.dayFactor.value).toBe(1);
    expect(api.get.mock.calls.length).toBe(calls + 1);

    currentLightWeek.value = { from: '2026-03-31', to: '2026-04-06', factor: 0.7 };
    const days = ['2026-03-30', '2026-03-31', '2026-04-06', '2026-04-07'];
    expect(days.map((date) => withLightWeek(1, date))).toEqual([1, 0.7, 0.7, 1]);
    expect(withLightWeek(0.6, '2026-04-01')).toBe(0.6);
    expect(withLightWeek(1.2, '2026-04-01')).toBeCloseTo(0.84);
    currentLightWeek.value = null;
  });

  it('com o plano do servidor, troca o local e normaliza `id` em `_id`', async () => {
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    const sources: string[] = [];
    let view: any;
    wrapper = mount(
      defineComponent({
        setup() {
          view = useDayPlan(day);
          return () => h('div', view.plan.value.source);
        },
      }),
    );
    sources.push(wrapper.text()); // antes do servidor responder: local
    await flushPromises();
    sources.push(wrapper.text());
    expect(sources).toEqual(['local', 'server']);
    expect(view.plan.value.top[0].task).toMatchObject({ _id: 's1', id: 's1', name: 'Do servidor' });
    expect(view.plan.value.risks[0].task._id).toBe('s2');
  });

  it('pede com a data, a capacidade, o fuso e o usuário', async () => {
    api.get.mockResolvedValue({ data: null, error: new Error('x') });
    await mountHost();
    const url = String(api.get.mock.calls[0]![0]);
    expect(url).toContain('/day-plan?');
    expect(url).toContain(`date=${TODAY}`);
    expect(url).toContain('capacityMinutes=240');
    expect(url).toContain('tzOffsetMinutes=');
    expect(url).toContain('userId=');
  });

  it('trocar a data pede de novo (com uma pausa para juntar mudanças) e o plano de outra data não é usado', async () => {
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    const w = await mountHost();
    expect(w.text()).toBe('server');
    day.value = '2099-01-05';
    await flushPromises();
    expect(w.text()).toBe('local'); // o do servidor era de outro dia
    expect(api.get).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(600);
    await flushPromises();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(String(api.get.mock.calls[1]![0])).toContain('date=2099-01-05');
  });

  it('mudança nas tarefas também pede de novo', async () => {
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    await mountHost();
    useTaskStore().tasks = [...(useTaskStore().tasks as any[]), { _id: 'n', name: 'Nova' }] as any;
    await vi.advanceTimersByTimeAsync(600);
    await flushPromises();
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('para hoje com tarefas em risco, pede os alertas uma vez e recarrega o painel quando criou', async () => {
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    api.post.mockResolvedValue({ data: { created: 1, risks: 1 }, error: null });
    await mountHost();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(String(api.post.mock.calls[0]![0])).toContain('/day-plan/alerts?');
    expect(api.alertsLoad).toHaveBeenCalledTimes(1);

    useTaskStore().tasks = [...(useTaskStore().tasks as any[])] as any;
    await vi.advanceTimersByTimeAsync(600);
    await flushPromises();
    expect(api.post).toHaveBeenCalledTimes(1); // no mesmo dia, não pede de novo
  });

  it('o app pede os alertas de qualquer sala e lê o plano de novo quando o dia vira', async () => {
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    api.post.mockResolvedValue({ data: { created: 1, risks: 1 }, error: null });
    const App = defineComponent({
      setup() {
        useRiskAlerts();
        return () => null;
      },
    });
    wrapper = mount(App);
    await flushPromises();
    expect(String(api.post.mock.calls[0]![0])).toContain('/day-plan/alerts?');

    api.get.mockClear();
    vi.setSystemTime(Date.now() + 24 * 60 * 60_000);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(600);
    await flushPromises();
    const asked = api.get.mock.calls.map(([path]) => String(path));
    expect(asked.some((path) => path.includes(`date=${todayKey()}`))).toBe(true);
  });

  it('não pede alertas para outro dia nem sem risco', async () => {
    api.get.mockResolvedValue({ data: serverPlan({ risks: [] }), error: null });
    await mountHost();
    expect(api.post).not.toHaveBeenCalled();
    resetDayPlanState();
    api.get.mockResolvedValue({ data: serverPlan({ date: '2099-01-05' }), error: null });
    day.value = '2099-01-05';
    await vi.advanceTimersByTimeAsync(600);
    await flushPromises();
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe('useDayPlan: pesos e Hoje curto das configurações', () => {
  it('manda os pesos e o tamanho do Hoje (7 por padrão) na consulta', async () => {
    api.get.mockResolvedValue({ data: null, error: new Error('x') });
    await mountHost();
    const url = String(api.get.mock.calls[0]![0]);
    expect(url).toContain('todayMax=7');
    for (const key of ['weightDeadline', 'weightPriority', 'weightWave', 'weightDependencies']) {
      expect(url).toContain(`${key}=100`);
    }
  });

  it('pesos mudados nas configurações vão na consulta e pedem o plano de novo', async () => {
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    await mountHost();
    useSettings().settings.value = { planWeightPriority: 0, planWeightWave: 150 } as any;
    await vi.advanceTimersByTimeAsync(600);
    await flushPromises();
    expect(api.get).toHaveBeenCalledTimes(2);
    const url = String(api.get.mock.calls[1]![0]);
    expect(url).toContain('weightPriority=0');
    expect(url).toContain('weightWave=150');
  });

  it('com o Hoje curto desligado, pede a lista inteira e mostra todas já no cálculo local', async () => {
    useTaskStore().tasks = Array.from({ length: 9 }, (_, i) => ({
      _id: `t${i}`,
      name: `T${i}`,
      status: 'todo',
      deadline: dayToDeadline(TODAY),
      pomodorosPlanned: 4,
    })) as any;
    api.get.mockResolvedValue({ data: null, error: new Error('x') });
    let view: any;
    wrapper = mount(
      defineComponent({
        setup() {
          view = useDayPlan(day);
          return () => h('div');
        },
      }),
    );
    await flushPromises();
    expect(view.plan.value.today.shown).toHaveLength(7);
    expect(view.plan.value.today.hidden).toHaveLength(2);

    useSettings().settings.value = { minimalToday: false } as any;
    await flushPromises();
    expect(view.plan.value.today.shown).toHaveLength(9);
    await vi.advanceTimersByTimeAsync(600);
    expect(String(api.get.mock.calls.at(-1)![0])).toContain('todayMax=500');
  });

  it('o plano do servidor pedido com outro tamanho de Hoje não vale até o novo chegar', async () => {
    api.get.mockResolvedValueOnce({ data: serverPlan(), error: null });
    let view: any;
    wrapper = mount(
      defineComponent({
        setup() {
          view = useDayPlan(day);
          return () => h('div');
        },
      }),
    );
    await flushPromises();
    expect(view.plan.value.source).toBe('server');
    api.get.mockResolvedValueOnce({
      data: serverPlan({ today: { shown: [], hidden: [] } }),
      error: null,
    });
    useSettings().settings.value = { minimalToday: false } as any;
    await flushPromises();
    expect(view.plan.value.source).toBe('local'); // até a resposta com a lista inteira
    await vi.advanceTimersByTimeAsync(600);
    await flushPromises();
    expect(view.plan.value.source).toBe('server');
  });
});

describe('useDayPlan: explicar com IA', () => {
  const explained = (extra: Record<string, unknown> = {}) => ({
    available: true,
    cached: false,
    summary: 'Comece pelo que vence hoje.',
    items: [{ id: 's1', why: 'Libera outras duas tarefas.' }],
    ...extra,
  });
  const mountView = async () => {
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    let view: any;
    wrapper = mount(
      defineComponent({
        setup() {
          view = useDayPlan(day);
          return () => h('div');
        },
      }),
    );
    await flushPromises();
    return view;
  };
  const explainCall = () =>
    api.post.mock.calls.find(([path]) => String(path).startsWith('/day-plan/explain'));

  it('pede a explicação com os mesmos parâmetros do plano e guarda o resumo e a frase de cada tarefa', async () => {
    const view = await mountView();
    api.post.mockResolvedValue({ data: explained(), error: null });
    await view.explain();
    const [url] = explainCall()!;
    expect(String(url)).toContain(`date=${TODAY}`);
    expect(String(url)).toContain('weightPriority=100');
    expect(view.explanation.value).toEqual({
      summary: 'Comece pelo que vence hoje.',
      whyById: { s1: 'Libera outras duas tarefas.' },
    });
    expect(view.explainNote.value).toBe('');
  });

  it('IA indisponível: guarda o motivo em português e não deixa explicação', async () => {
    const view = await mountView();
    api.post.mockResolvedValue({ data: { available: false, reason: 'credits' }, error: null });
    await view.explain();
    expect(view.explanation.value).toBeNull();
    expect(view.explainNote.value).toContain('sem crédito');

    api.post.mockResolvedValue({ data: { available: false, reason: 'daily-limit' }, error: null });
    await view.explain();
    expect(view.explainNote.value).toContain('limite de explicações');
  });

  it('erro de rede cai na mensagem de erro; clique repetido durante o pedido não pede duas vezes', async () => {
    const view = await mountView();
    let release!: (value: unknown) => void;
    api.post.mockReturnValue(new Promise((resolve) => (release = resolve)));
    const first = view.explain();
    await view.explain(); // ignorado: já está pedindo
    release({ data: null, error: new Error('rede') });
    await first;
    expect(api.post.mock.calls.filter(([p]) => String(p).startsWith('/day-plan/explain'))).toHaveLength(
      1,
    );
    expect(view.explainNote.value).toContain('não respondeu');
  });

  it('trocar o dia apaga a explicação (ela era do plano anterior)', async () => {
    const view = await mountView();
    api.post.mockResolvedValue({ data: explained(), error: null });
    await view.explain();
    expect(view.explanation.value).not.toBeNull();
    day.value = '2099-01-05';
    await flushPromises();
    expect(view.explanation.value).toBeNull();
  });

  it('sem tarefas no plano, nem chama a IA', async () => {
    api.get.mockResolvedValue({ data: null, error: new Error('x') });
    useTaskStore().tasks = [] as any;
    let view: any;
    wrapper = mount(
      defineComponent({
        setup() {
          view = useDayPlan(day);
          return () => h('div');
        },
      }),
    );
    await flushPromises();
    await view.explain();
    expect(explainCall()).toBeUndefined();
  });

  it('a aba Plano mostra o botão, o resumo e a frase de cada tarefa', async () => {
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    api.post.mockResolvedValue({ data: explained(), error: null });
    wrapper = mount(AgendaPlan, { props: { day: TODAY } });
    await flushPromises();
    await wrapper.find('[aria-label="Para o dia"] .more').trigger('click');
    await flushPromises();
    const top = wrapper.find('[aria-label="Para o dia"]');
    expect(top.find('.note').text()).toContain('Comece pelo que vence hoje.');
    expect(top.find('.why').text()).toBe('Libera outras duas tarefas.');
  });

  it('com a IA do plano desligada nas configurações, o botão some e o plano continua', async () => {
    useSettings().settings.value = { dayPlanAiEnabled: false } as any;
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    wrapper = mount(AgendaPlan, { props: { day: TODAY } });
    await flushPromises();
    const top = wrapper.find('[aria-label="Para o dia"]');
    expect(top.find('.card').exists()).toBe(true);
    expect(top.find('.more').exists()).toBe(false);
  });
});

describe('AgendaPlan (aba Plano do calendário)', () => {
  const mountPlan = async () => {
    wrapper = mount(AgendaPlan, { props: { day: TODAY } });
    await flushPromises();
    return wrapper;
  };

  it('é só um resumo (o que fazer primeiro e o que está em risco) e leva ao dia', async () => {
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    const w = await mountPlan();
    const section = (label: string) => w.find(`[aria-label="${label}"]`);
    expect(section('Para o dia').text()).toContain('Libera 2 tarefas');
    expect(section('Em risco').text()).toContain('Atrasada há 2 dias');
    // blocos e lista do dia moraram aqui até a Fase 9; agora estão na tela /day
    expect(section('Blocos sugeridos').exists()).toBe(false);
    expect(section('A fazer no dia').exists()).toBe(false);
    expect(w.find('.open-day').text()).toContain('Abrir o dia');
  });

  it('Replanejar grava o novo prazo da tarefa e avisa', async () => {
    api.get.mockResolvedValue({ data: serverPlan(), error: null });
    const updateTask = vi.fn().mockResolvedValue({ _id: 's2' });
    useTaskStore().updateTask = updateTask as any;
    const w = await mountPlan();
    await w.find('[aria-label="Em risco"] .action').trigger('click');
    await flushPromises();
    expect(updateTask).toHaveBeenCalledWith('s2', { deadline: dayToDeadline('2099-01-05') });
    expect(useNotices().notices.value.map((n) => n.text)).toEqual(['“Velha” foi para 05/01.']);
  });

  it('sem tarefa que peça pressa, diz que o dia está livre', async () => {
    api.get.mockResolvedValue({ data: null, error: new Error('x') });
    useTaskStore().tasks = [] as any;
    const w = await mountPlan();
    expect(w.find('.empty').text()).toContain('Nada pede pressa');
  });
});
