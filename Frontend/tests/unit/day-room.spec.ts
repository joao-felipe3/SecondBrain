import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { computed } from 'vue';
import DayRoom from '~/features/day/components/DayRoom.vue';
import { handleLiveMessage } from '~/composables/live/useLiveUpdates';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { addDays, todayKey } from '~/composables/utils/dayKeys';

const TODAY = todayKey();
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => api.get(path),
    post: (body: unknown) => api.post(path, body),
  }),
}));
const push = vi.hoisted(() => vi.fn());
const freshStart = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => ({ get: freshStart }) }));
vi.mock('vue-router', () => ({
  useRouter: () => ({ push }),
  useRoute: () => ({ path: '/day' }),
}));

const task = (id: string, name: string, pomodoros = 1) => ({
  _id: id,
  id,
  name,
  pomodorosPlanned: pomodoros,
  pomodorosDid: 0,
});
vi.mock('~/composables/useDayPlan', () => ({
  useDayPlan: () => ({
    dayFactor: computed(() => 1),
    plan: computed(() => ({
      date: TODAY,
      capacityMinutes: 180,
      top: [{ task: task('a', 'Estudar redes', 3), score: 1, reasons: [] }],
      blocks: [],
      risks: [],
      today: { shown: [{ task: task('b', 'Responder e-mails'), score: 1, reasons: [] }], hidden: [] },
      source: 'local',
    })),
  }),
}));

const budget = (over: Record<string, unknown> = {}) => ({
  date: TODAY,
  wakeMinute: 420,
  bedMinute: 1380,
  awakeMinutes: 960,
  routineMinutes: 480,
  freeMinutes: 480,
  reserveMinutes: 96,
  plannableMinutes: 384,
  longestWindowMinutes: 180,
  windows: [
    { start: 540, end: 720, minutes: 180, fit: 'maker' },
    { start: 780, end: 800, minutes: 20, fit: 'manager' },
  ],
  fixed: [{ blockId: 'lunch', name: 'Almoço', kind: 'meal', isAnchor: true, start: 720, end: 780 }],
  hasRoutine: true,
  ...over,
});
const anchors = () => ({
  day: TODAY,
  anchors: [
    {
      blockId: 'lunch',
      name: 'Almoço',
      kind: 'meal',
      start: 720,
      end: 780,
      status: 'due',
      completedAt: null,
      stack: [],
      substitute: null,
    },
  ],
});

let wrapper: VueWrapper | null = null;
const mountRoom = async () => {
  wrapper = mount(DayRoom, { attachTo: document.body });
  await flushPromises();
  return wrapper;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T06:00:00`));
  setActivePinia(createPinia());
  window.localStorage.clear();
  window.localStorage.setItem('day-view', 'day'); // a linha do tempo; o padrão é o "agora"
  api.get.mockReset();
  api.post.mockReset();
  freshStart.mockReset();
  freshStart.mockResolvedValue({ detected: false });
  api.get.mockImplementation((path: string) =>
    Promise.resolve({ data: path.startsWith('/anchors') ? anchors() : budget(), error: null }),
  );
  api.post.mockResolvedValue({ data: {}, error: null });
});
afterEach(() => {
  vi.useRealTimers();
  wrapper?.unmount();
  wrapper = null;
});

describe('Gabinete do Dia (/day)', () => {
  it('mostra o custo da missão selecionada e guarda "mais pesada"', async () => {
    api.post.mockImplementation((path: string) =>
      Promise.resolve({
        data: path.endsWith('/day')
          ? {
              energy: { level: 60, estimated: false },
              routineCost: 0,
              tasks: { b: { rpe: [5, 5, 5, 5], cost: [5, 5, 5, 5] } },
            }
          : {},
        error: null,
      }),
    );
    const w = await mountRoom();
    expect(w.text()).toContain('Energia0 de 60');
    await w.find('[data-chip="b"]').trigger('click');
    const hint = w.find('.forecast');
    expect(hint.text()).toContain('Deve gastar 5 de Energia');
    await hint.findAll('button')[1]!.trigger('click');
    await flushPromises();
    expect(api.post).toHaveBeenCalledWith(expect.stringMatching(/\/nudge$/), {
      taskId: 'b',
      direction: 'heavier',
      minutes: 30,
      atMinute: 360,
    });
  });

  it('olhar para trás é na Evolução; o recomeço só tem placa num marco', async () => {
    push.mockReset();
    const plaque = (w: VueWrapper, text: string) =>
      w.findAll('.bench .plaque').find((b) => b.text().includes(text));
    const w = await mountRoom();
    await plaque(w, 'Evolução')!.trigger('click');
    expect(push).toHaveBeenCalledWith('/evolution');
    expect(plaque(w, 'Recomeço')).toBeUndefined();
    w.unmount();

    freshStart.mockResolvedValue({ detected: true, milestoneLabel: 'Nova semana' });
    expect(plaque(await mountRoom(), 'Recomeço')).toBeDefined();
  });

  it('no celular, tocar na missão e depois na janela coloca uma na outra', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    resetPhoneLayout();
    try {
      const w = await mountRoom();
      expect(w.find('.stage').exists()).toBe(false);
      expect(w.find('.budget-head').text()).toContain('Nada de 8h livres · folgado');
      expect(w.findAll('.quest')).toHaveLength(2);
      expect(w.find('.window-head').attributes('disabled')).toBeDefined();

      await w.find('.quest[data-chip="b"]').trigger('click');
      expect(w.find('.tray').text()).toContain('Agora toque na janela');
      await w.find('.window-head').trigger('click');
      expect(w.find('.placed').attributes('data-chip')).toBe('b');
      expect(w.findAll('.quest')).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
      resetPhoneLayout();
    }
  });

  it('pede o orçamento e as âncoras do dia e mostra as janelas e as fichas', async () => {
    const w = await mountRoom();
    const paths = api.get.mock.calls.map((c) => c[0] as string);
    expect(paths.some((p) => p.includes(`/budget?date=${TODAY}`))).toBe(true);
    expect(paths.some((p) => p.includes(`/day?date=${TODAY}`))).toBe(true);
    expect(w.findAll('.window')).toHaveLength(2);
    expect(w.findAll('.tray .chip').map((c) => c.find('.chip-name').text())).toEqual([
      'Estudar redes',
      'Responder e-mails',
    ]);
    expect(w.find('.sign-title').text().length).toBeGreaterThan(5);
  });

  it('toque na ficha e depois na janela coloca a missão, e o orçamento acompanha', async () => {
    const w = await mountRoom();
    await w.findAll('.tray .chip')[0]!.trigger('click');
    await w.findAll('.window')[0]!.trigger('click');
    expect(w.findAll('.tray .chip')).toHaveLength(1);
    expect(w.find('.window .placed').text()).toContain('Estudar redes');
    expect(w.find('.sheet .state').text()).toBe('Folgado'); // 90 de 480 min
  });

  it('missão longa não entra em janela curta e o aviso aparece', async () => {
    const w = await mountRoom();
    await w.findAll('.tray .chip')[0]!.trigger('click'); // 90 min
    await w.findAll('.window')[1]!.trigger('click'); // janela de 20 min, curta
    expect(w.find('.notice').text()).toContain('não cabe');
    expect(w.findAll('.tray .chip')).toHaveLength(2);
  });

  it('"Distribuir dia" aloca pelas regras e fica salvo para o dia', async () => {
    const w = await mountRoom();
    await w.findAll('.bench .plaque')[0]!.trigger('click');
    expect(w.findAll('.tray .chip')).toHaveLength(0);
    expect(w.findAll('.window .placed')).toHaveLength(2);
    expect(JSON.parse(window.localStorage.getItem(`day-allocation:${TODAY}`)!)).toEqual({ a: 0, b: 0 });
  });

  it('a distribuição salva em outro aparelho entra no lugar da que estava aqui', async () => {
    window.localStorage.setItem(`day-allocation:${TODAY}`, JSON.stringify({ a: 0, b: 0 }));
    let saved = { placements: [{ taskId: 'a', window: 0 }], resumeAt: null, savedAt: 'ontem' };
    api.get.mockImplementation((path: string) => {
      const data = path.startsWith('/day-layout')
        ? saved
        : path.startsWith('/anchors')
          ? anchors()
          : budget();
      return Promise.resolve({ data, error: null });
    });
    const w = await mountRoom();
    expect(w.findAll('.window .placed').map((el) => el.text())).toEqual([
      expect.stringContaining('Estudar redes'),
    ]);

    saved = { ...saved, placements: [] };
    handleLiveMessage(JSON.stringify({ type: 'view.updated', view: 'day-layout' }));
    await flushPromises();
    expect(w.findAll('.window .placed')).toHaveLength(0);
  });

  it('o orçamento mostra "Estourou" sem bloquear quando o plano passa do tempo livre', async () => {
    api.get.mockImplementation((path: string) =>
      Promise.resolve({
        data: path.startsWith('/anchors') ? anchors() : budget({ freeMinutes: 60 }),
        error: null,
      }),
    );
    const w = await mountRoom();
    await w.findAll('.bench .plaque')[0]!.trigger('click');
    expect(w.find('.sheet .state').text()).toBe('Estourou');
  });

  it('tocar na âncora registra o evento e recarrega o dia', async () => {
    const w = await mountRoom();
    await w.find('.anchor').trigger('click');
    await flushPromises();
    expect(api.post).toHaveBeenCalledWith(expect.stringContaining('/anchors/'), {
      blockId: 'lunch',
      day: TODAY,
    });
    expect(api.get.mock.calls.filter((c) => String(c[0]).startsWith('/anchors')).length).toBeGreaterThan(
      1,
    );
  });

  it('as setas trocam o dia e pedem os dados do novo dia', async () => {
    const w = await mountRoom();
    await w.find('[aria-label="Dia seguinte"]').trigger('click');
    await flushPromises();
    const next = addDays(TODAY, 1);
    expect(api.get.mock.calls.some((c) => String(c[0]).includes(`date=${next}`))).toBe(true);
  });

  it('sem rotina avisa que vale o padrão', async () => {
    api.get.mockImplementation((path: string) =>
      Promise.resolve({
        data: path.startsWith('/anchors') ? { anchors: [] } : budget({ hasRoutine: false }),
        error: null,
      }),
    );
    const w = await mountRoom();
    expect(w.find('.hint').text()).toContain('Sem rotina: o dia vai das 7h às 23h');
  });

  it('"Atrasei, reorganizar" faz a fila começar na hora de agora', async () => {
    const w = await mountRoom();
    await w.findAll('.bench .plaque')[0]!.trigger('click');
    expect(w.find('.window .placed .when').text()).toBe('09:00');
    w.unmount();

    vi.setSystemTime(new Date(`${TODAY}T09:43:00`));
    const late = await mountRoom();
    await late.find('.cap-left .expand:last-child').trigger('click');
    expect(late.find('.window .placed .when').text()).toBe('09:45');
    expect(late.find('.notice').text()).toContain('a partir das 09:45'.slice(1));
  });

  it('abre no "agora", vai para o dia inteiro e volta, lembrando a escolha', async () => {
    window.localStorage.removeItem('day-view');
    const w = await mountRoom();
    expect(w.find('.now').exists()).toBe(true);
    expect(w.find('.tray').exists()).toBe(false);
    expect(w.find('[aria-label="Dia seguinte"]').exists()).toBe(false);

    await w.find('.now .all').trigger('click');
    expect(w.findAll('.window')).toHaveLength(2);
    expect(window.localStorage.getItem('day-view')).toBe('day');

    await w.find('.cap-left .expand').trigger('click');
    expect(w.find('.now').exists()).toBe(true);
    expect(window.localStorage.getItem('day-view')).toBe('now');
  });
});
