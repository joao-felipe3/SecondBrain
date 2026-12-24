import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commitAll } from '~/composables/ui/useUndo';
import { useNotices } from '~/composables/ui/useNotice';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { computed } from 'vue';
import DayRoom from '~/features/day/components/DayRoom.vue';
import { useShelf } from '~/composables/useShelf';
import { useDayClosing } from '~/features/day/composables/useDayClosing';
import {
  CLOSING_PROMPT,
  closedFlagKey,
  isHomeAnchor,
  isMorning,
  markClosedHere,
  shutdownDue,
  stepsFromText,
  wasClosedHere,
} from '~/composables/utils/dayClosing';
import { addDays, todayKey } from '~/composables/utils/dayKeys';

const TODAY = todayKey();
const YESTERDAY = addDays(TODAY, -1);
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => api.get(path),
    post: (body: unknown) => api.post(path, body),
  }),
}));
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ path: '/day' }),
}));
vi.mock('~/composables/useDayPlan', () => ({
  useDayPlan: () => ({
    dayFactor: computed(() => 1),
    plan: computed(() => ({
      date: TODAY,
      capacityMinutes: 180,
      top: [],
      blocks: [],
      risks: [],
      today: { shown: [], hidden: [] },
      source: 'local',
    })),
  }),
}));

describe('regras do ritual (sem tela)', () => {
  it('o aviso de horário vale da hora configurada até o fim do dia', () => {
    expect(shutdownDue(new Date(2026, 11, 9, 21, 59), 22)).toBe(false);
    expect(shutdownDue(new Date(2026, 11, 9, 22, 0), 22)).toBe(true);
    expect(shutdownDue(new Date(2026, 11, 9, 23, 50), 22)).toBe(true);
  });

  it('a versão rápida só é oferecida de manhã', () => {
    expect(isMorning(new Date(2026, 11, 10, 8))).toBe(true);
    expect(isMorning(new Date(2026, 11, 10, 14))).toBe(false);
  });

  it('reconhece a âncora "Chegar em casa", com ou sem acento e caixa', () => {
    expect(isHomeAnchor({ name: 'Chegar em casa' })).toBe(true);
    expect(isHomeAnchor({ name: 'CHEGAR EM CASA' })).toBe(true);
    expect(isHomeAnchor({ name: 'Almoço' })).toBe(false);
    expect(isHomeAnchor(null)).toBe(false);
  });

  it('lê os micro-passos: um por linha ou por ponto e vírgula, sem vazios nem repetidos, até 8', () => {
    expect(stepsFromText('abrir o arquivo\n\n Ler a seção 1 ; abrir o arquivo')).toEqual([
      'abrir o arquivo',
      'Ler a seção 1',
    ]);
    expect(stepsFromText(Array.from({ length: 20 }, (_, i) => `p${i}`).join('\n'))).toHaveLength(8);
  });

  it('lembra que o dia foi fechado neste aparelho', () => {
    window.localStorage.clear();
    expect(wasClosedHere(TODAY)).toBe(false);
    markClosedHere(TODAY);
    expect(window.localStorage.getItem(closedFlagKey(TODAY))).toBe('1');
    expect(wasClosedHere(TODAY)).toBe(true);
  });
});

const view = (over: Record<string, unknown> = {}) => ({
  day: TODAY,
  closed: null,
  pending: [
    { id: 'p1', name: 'Relatório', kind: 'quest', minutes: 60 },
    { id: 'p2', name: 'Revisar e-mails', kind: 'quest', minutes: 30 },
  ],
  suggestions: [
    { id: 's1', name: 'Estudar redes', kind: 'quest', minutes: 90 },
    { id: 's2', name: 'Ler capítulo', kind: 'quest', minutes: 30 },
  ],
  tomorrow: {
    day: addDays(TODAY, 1),
    anchor: { blockId: 'lunch', name: 'Almoço', start: 720 },
    slots: 3,
  },
  parkedCount: 0,
  ...over,
});
const budget = () => ({
  date: TODAY,
  wakeMinute: 420,
  bedMinute: 1380,
  awakeMinutes: 960,
  routineMinutes: 0,
  freeMinutes: 960,
  reserveMinutes: 192,
  plannableMinutes: 768,
  longestWindowMinutes: 960,
  windows: [{ start: 420, end: 1380, minutes: 960, fit: 'maker' }],
  fixed: [],
  hasRoutine: false,
});
const homeAnchor = () => ({
  day: TODAY,
  anchors: [
    {
      blockId: 'home',
      name: 'Chegar em casa',
      kind: 'commute',
      start: 1080,
      end: 1110,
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
const press = async (label: string) => {
  // o painel é o último elemento do corpo: com dois botões de mesmo nome (a mesa e o painel), vale o do painel
  const button = [...document.body.querySelectorAll('button')]
    .reverse()
    .find((b) => b.textContent?.trim() === label);
  expect(button, `botão "${label}"`).toBeTruthy();
  button!.click();
  await flushPromises();
};

beforeEach(() => {
  setActivePinia(createPinia());
  window.localStorage.clear();
  window.localStorage.setItem('day-view', 'day'); // a âncora é tocada na linha do tempo
  useDayClosing().dismiss();
  api.get.mockReset();
  api.post.mockReset();
  api.get.mockImplementation((path: string) => {
    if (path.startsWith('/closing')) return Promise.resolve({ data: view(), error: null });
    return Promise.resolve({
      data: path.startsWith('/anchors') ? homeAnchor() : budget(),
      error: null,
    });
  });
  api.post.mockImplementation((path: string) =>
    Promise.resolve({
      data: path.includes('/closing/')
        ? { day: TODAY, alreadyClosed: false, prepared: [], items: [], notAnchored: [] }
        : {},
      error: null,
    }),
  );
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = '';
});

describe('ritual "Encerrar o dia" no /day', () => {
  it('o botão da mesa abre o painel com a pergunta do "Eu de amanhã" e as pendências', async () => {
    await mountRoom();
    await press('Encerrar o dia');
    const text = document.body.textContent ?? '';
    expect(text).toContain(CLOSING_PROMPT);
    expect(text).toContain('Relatório');
    expect(text).toContain('Almoço');
    expect(api.get.mock.calls.some((c) => String(c[0]).startsWith(`/closing/`))).toBe(true);
  });

  it('sem escolher nada, o dia fecha com tudo guardado: o corpo manda "park" para cada pendência', async () => {
    await mountRoom();
    await press('Encerrar o dia');
    await press('Encerrar o dia'); // o do painel, não o da mesa
    const call = api.post.mock.calls.find((c) => String(c[0]).includes('/closing/'))!;
    expect(call[1]).toMatchObject({
      day: TODAY,
      items: [
        { taskId: 'p1', destination: 'park' },
        { taskId: 'p2', destination: 'park' },
      ],
    });
    expect(wasClosedHere(TODAY)).toBe(true);
    expect(document.body.textContent).toContain('Dia encerrado');
  });

  it('prepara até 3 itens (sugeridos ou novos) e o quarto é recusado', async () => {
    await mountRoom();
    await press('Encerrar o dia');
    await press('Estudar redes');
    await press('Ler capítulo');
    const input = document.body.querySelector('input[type="text"]') as HTMLInputElement;
    input.value = 'Separar o material';
    input.dispatchEvent(new Event('input'));
    await flushPromises();
    await press('Adicionar');
    const closing = useDayClosing();
    expect(closing.prepare.value).toHaveLength(3);
    expect(closing.togglePrepare({ name: 'quarto' })).toBe(false);
  });

  it('manda o destino escolhido e os micro-passos de quem foi quebrado', async () => {
    await mountRoom();
    await press('Encerrar o dia');
    const closing = useDayClosing();
    closing.setDestination('p1', 'archive');
    closing.setDestination('p2', 'split');
    closing.steps.value = { p2: 'abrir a caixa\nresponder 1' };
    await closing.close();
    const call = api.post.mock.calls.find((c) => String(c[0]).includes('/closing/'))!;
    expect((call[1] as any).items).toEqual([
      { taskId: 'p1', destination: 'archive' },
      { taskId: 'p2', destination: 'split', steps: ['abrir a caixa', 'responder 1'] },
    ]);
  });

  it('a âncora de amanhã tem 3 vagas: acabando as vagas, "Amanhã" fica indisponível', async () => {
    await mountRoom();
    await press('Encerrar o dia');
    const closing = useDayClosing();
    closing.togglePrepare({ taskId: 's1', name: 'Estudar redes' });
    closing.togglePrepare({ taskId: 's2', name: 'Ler capítulo' });
    closing.setDestination('p1', 'anchor');
    expect(closing.slotsLeft.value).toBe(0);
    closing.setDestination('p2', 'anchor'); // sem vaga: ignora
    expect(closing.destinationOf('p2')).toBe('park');
  });

  it('sem âncora amanhã, "Amanhã" não tem vaga e o painel explica', async () => {
    api.get.mockImplementation((path: string) =>
      Promise.resolve({
        data: path.startsWith('/closing')
          ? view({ tomorrow: { day: addDays(TODAY, 1), anchor: null, slots: 0 } })
          : path.startsWith('/anchors')
            ? homeAnchor()
            : budget(),
        error: null,
      }),
    );
    await mountRoom();
    await press('Encerrar o dia');
    expect(document.body.textContent).toContain('Amanhã não tem âncora');
    expect(useDayClosing().slotsLeft.value).toBe(0);
  });

  it('tocar em "Chegar em casa" registra a âncora e abre o ritual', async () => {
    await mountRoom();
    const anchor = wrapper!.find('button.anchor');
    expect(anchor.exists()).toBe(true);
    await anchor.trigger('click');
    await flushPromises();
    expect(api.post.mock.calls.some((c) => String(c[0]).includes('/anchors/'))).toBe(true);
    expect(useDayClosing().open.value).toBe(true);
    expect(document.body.textContent).toContain(CLOSING_PROMPT);
  });

  it('"Agora não" fecha o painel sem gravar nada (sem punição)', async () => {
    await mountRoom();
    await press('Encerrar o dia');
    await press('Agora não');
    expect(useDayClosing().open.value).toBe(false);
    expect(api.post.mock.calls.some((c) => String(c[0]).includes('/closing/'))).toBe(false);
  });

  it('se o servidor falha, o painel avisa e deixa tentar de novo', async () => {
    api.get.mockImplementation((path: string) =>
      Promise.resolve(
        path.startsWith('/closing')
          ? { data: null, error: new Error('fora do ar') }
          : { data: path.startsWith('/anchors') ? homeAnchor() : budget(), error: null },
      ),
    );
    await mountRoom();
    await press('Encerrar o dia');
    expect(document.body.textContent).toContain('Não foi possível carregar o dia');
  });
});

describe('versão rápida da manhã seguinte', () => {
  const morning = () => vi.setSystemTime(new Date(`${TODAY}T08:30:00`));
  afterEach(() => vi.useRealTimers());

  it('se ontem ficou aberto com pendências, oferece fechar e abre o painel em modo rápido', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    morning();
    api.get.mockImplementation((path: string) => {
      if (path.includes(`/closing/`) && path.includes(`date=${YESTERDAY}`)) {
        return Promise.resolve({ data: view({ day: YESTERDAY }), error: null });
      }
      return Promise.resolve({
        data: path.startsWith('/anchors') ? homeAnchor() : budget(),
        error: null,
      });
    });
    await mountRoom();
    expect(document.body.textContent).toContain('Ontem ficou aberto');
    await press('Fechar ontem');
    expect(useDayClosing().late.value).toBe(true);
    expect(useDayClosing().day.value).toBe(YESTERDAY);
  });

  it('"Depois" dispensa a oferta pelo resto do dia', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    morning();
    api.get.mockImplementation((path: string) =>
      Promise.resolve({
        data: path.includes(`date=${YESTERDAY}`)
          ? view({ day: YESTERDAY })
          : path.startsWith('/anchors')
            ? homeAnchor()
            : budget(),
        error: null,
      }),
    );
    await mountRoom();
    await press('Depois');
    expect(document.body.textContent).not.toContain('Ontem ficou aberto');
    wrapper!.unmount();
    await mountRoom();
    expect(document.body.textContent).not.toContain('Ontem ficou aberto');
  });

  it('à tarde, ou com ontem já fechado, não oferece nada', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T15:00:00`));
    await mountRoom();
    expect(document.body.textContent).not.toContain('Ontem ficou aberto');
    wrapper!.unmount();
    morning();
    markClosedHere(YESTERDAY);
    await mountRoom();
    expect(document.body.textContent).not.toContain('Ontem ficou aberto');
  });
});

describe('estante (parking lot)', () => {
  const item = (id: string) => ({
    id,
    name: `T${id}`,
    kind: 'quest',
    minutes: 30,
    shelvedDay: YESTERDAY,
  });

  it('lista o guardado, traz de volta e arquiva, tirando da lista', async () => {
    api.get.mockResolvedValue({ data: [item('a'), item('b')], error: null });
    const shelf = useShelf();
    await shelf.load();
    expect(shelf.items.value.map((i) => i.id)).toEqual(['a', 'b']);

    expect(await shelf.bringBack('a')).toBe(true);
    expect(api.post).toHaveBeenCalledWith(expect.stringContaining('/shelf/a/return'), {});
    shelf.archive(shelf.items.value[0]!);
    expect(shelf.items.value).toEqual([]);
    await commitAll();
    expect(api.post).toHaveBeenCalledWith(expect.stringContaining('/shelf/b/archive'), { day: TODAY });
    expect(shelf.items.value).toEqual([]);
  });

  it('desfazer o arquivamento devolve a tarefa ao mesmo lugar, sem falar com o servidor', async () => {
    api.get.mockResolvedValue({ data: [item('a'), item('b'), item('c')], error: null });
    const shelf = useShelf();
    await shelf.load();
    api.post.mockClear();
    shelf.archive(shelf.items.value[1]!);
    expect(shelf.items.value.map((i) => i.id)).toEqual(['a', 'c']);
    useNotices().notices.value.at(-1)!.action!.run();
    expect(shelf.items.value.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    await commitAll();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('se o servidor falha, a tarefa continua na estante', async () => {
    api.get.mockResolvedValue({ data: [item('a')], error: null });
    const shelf = useShelf();
    await shelf.load();
    api.post.mockResolvedValue({ data: null, error: new Error('fora do ar') });
    expect(await shelf.bringBack('a')).toBe(false);
    expect(shelf.items.value).toHaveLength(1);
    shelf.archive(shelf.items.value[0]!);
    await commitAll();
    expect(shelf.items.value).toHaveLength(1);
  });

  it('erro ao carregar marca a falha', async () => {
    api.get.mockResolvedValue({ data: null, error: new Error('fora do ar') });
    const shelf = useShelf();
    await shelf.load();
    expect(shelf.failed.value).toBe(true);
  });
});

describe('quebrar com IA', () => {
  const task = { id: 't1', name: 'Exercitar vogais', kind: 'quest' as const, minutes: 30 };

  beforeEach(() => {
    api.post.mockReset();
    useDayClosing().steps.value = {};
    useDayClosing().hints.value = {};
  });

  it('manda o contexto digitado e acrescenta os passos sem apagar os que já existem', async () => {
    const closing = useDayClosing();
    closing.show(TODAY);
    closing.steps.value = { t1: 'Abrir o guia' };
    closing.hints.value = { t1: 'só tenho o celular' };
    api.post.mockResolvedValue({
      data: { available: true, steps: ['Ler a vogal a', 'Repetir 3 vezes'] },
      error: null,
    });
    expect(await closing.suggestSteps(task)).toBe(true);
    expect(api.post).toHaveBeenCalledWith(expect.stringContaining('/suggest-steps'), {
      taskId: 't1',
      day: TODAY,
      hint: 'só tenho o celular',
      existingSteps: ['Abrir o guia'],
    });
    expect(closing.steps.value.t1).toBe('Abrir o guia\nLer a vogal a\nRepetir 3 vezes');
    expect(closing.suggestingId.value).toBeNull();
  });

  it('sem crédito ou limite, avisa em português e deixa os passos como estavam', async () => {
    const closing = useDayClosing();
    closing.steps.value = { t1: 'Abrir o guia' };
    api.post.mockResolvedValue({ data: { available: false, reason: 'credits' }, error: null });
    expect(await closing.suggestSteps(task)).toBe(false);
    expect(closing.suggestNotice.value.t1).toContain('sem créditos');
    expect(closing.steps.value.t1).toBe('Abrir o guia');

    api.post.mockResolvedValue({ data: null, error: new Error('fora do ar') });
    expect(await closing.suggestSteps(task)).toBe(false);
    expect(closing.suggestNotice.value.t1).toContain('não conseguiu');
  });
});
