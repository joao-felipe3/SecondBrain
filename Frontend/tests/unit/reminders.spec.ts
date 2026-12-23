import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { deadlineCount, dueReminders, idleDue } from '~/composables/utils/reminders';
import { DEADLINE_LOG_KEY, resetRemindersState, useReminders } from '~/composables/useReminders';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const task = (id: string, day: string | null, extra: Record<string, unknown> = {}) => ({
  _id: id,
  name: `Tarefa ${id}`,
  status: 'todo',
  ...(day ? { deadline: dayToDeadline(day) } : {}),
  ...extra,
});
const ids = (list: Array<{ task: any }>) => list.map((r) => r.task._id);

describe('dueReminders', () => {
  const TODAY = '2026-12-03';
  const tasks = [
    task('hoje', TODAY),
    task('amanha', '2026-12-04'),
    task('ontem', '2026-12-02'),
    task('sem', null),
    task('feita', TODAY, { isConcluded: true }),
    task('guardada', TODAY, { shelf: 'parked' }),
    task('arquivada', TODAY, { shelf: 'archived' }),
    task('done', TODAY, { status: 'done' }),
    task('modelo', TODAY, { recurringRule: { frequency: 'daily' }, isRecurringInstance: false }),
    { name: 'sem id', deadline: dayToDeadline(TODAY) },
  ];

  it('no dia do prazo (antecedência 0), só as abertas que vencem hoje', () => {
    const r = dueReminders(tasks, TODAY, 10, 9, 0);
    expect(ids(r)).toEqual(['hoje']);
    expect(r[0]).toMatchObject({ deadlineDay: TODAY, when: 'today' });
  });

  it('na véspera (antecedência 1), avisa hoje as que vencem amanhã', () => {
    const r = dueReminders(tasks, TODAY, 10, 9, 1);
    expect(ids(r)).toEqual(['amanha']);
    expect(r[0]).toMatchObject({ deadlineDay: '2026-12-04', when: 'tomorrow' });
  });

  it('só a partir da hora configurada (a hora cheia já vale)', () => {
    expect(dueReminders(tasks, TODAY, 8, 9, 0)).toEqual([]);
    expect(ids(dueReminders(tasks, TODAY, 9, 9, 0))).toEqual(['hoje']);
    expect(ids(dueReminders(tasks, TODAY, 23, 9, 0))).toEqual(['hoje']);
    expect(ids(dueReminders(tasks, TODAY, 0, 0, 0))).toEqual(['hoje']);
  });

  describe('hábito com lembrete próprio', () => {
    const habit = (reminder: unknown, day = TODAY) => [task('h', day, { habitReminder: reminder })];

    it('a hora dele vale no lugar da geral, no próprio dia', () => {
      const own = { enabled: true, hour: 7 };
      expect(dueReminders(habit(own), TODAY, 6, 9, 1)).toEqual([]);
      expect(dueReminders(habit(own), TODAY, 7, 9, 1)[0]).toMatchObject({ when: 'today' });
      expect(dueReminders(habit(own, '2026-12-04'), TODAY, 10, 9, 1)).toEqual([]);
    });

    it('desligado nele, não avisa; o geral desligado não cala o dele', () => {
      expect(dueReminders(habit({ enabled: false }), TODAY, 10, 9, 0)).toEqual([]);
      expect(ids(dueReminders(habit({ enabled: true, hour: 7 }), TODAY, 10, 9, 0, false))).toEqual([
        'h',
      ]);
      expect(dueReminders(habit(null), TODAY, 10, 9, 0, false)).toEqual([]);
    });

    it('pausado, não avisa', () => {
      const paused = task('h', TODAY, { shelf: 'paused', habitReminder: { enabled: true, hour: 7 } });
      expect(dueReminders([paused], TODAY, 10, 9, 0)).toEqual([]);
    });
  });

  it('listas vazias ou ausentes não quebram', () => {
    expect(dueReminders([], TODAY, 10, 9, 0)).toEqual([]);
    expect(dueReminders(undefined as any, TODAY, 10, 9, 0)).toEqual([]);
  });
});

describe('idleDue', () => {
  const MIN = 60_000;
  it('só depois do tempo parado, e só uma vez por período', () => {
    expect(idleDue(0, 29 * MIN, 30, false)).toBe(false);
    expect(idleDue(0, 30 * MIN, 30, false)).toBe(true);
    expect(idleDue(0, 99 * MIN, 30, false)).toBe(true);
    expect(idleDue(0, 99 * MIN, 30, true)).toBe(false);
  });

  it('tempo 0 desliga', () => {
    expect(idleDue(0, 99 * MIN, 0, false)).toBe(false);
  });
});

describe('useReminders', () => {
  const NOW = new Date(2026, 11, 3, 10, 0); // 3/12/2026, 10h local
  let store: ReturnType<typeof useTaskStore>;
  const notices = () => useNotices().notices.value.map((n) => n.text);
  const settings = (over: Record<string, unknown> = {}) => {
    useSettings().settings.value = {
      notifyDeadline: true,
      notifyIdle: true,
      idleMinutes: 30,
      ...over,
    } as any;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    setActivePinia(createPinia());
    store = useTaskStore();
    store.tasks = [
      task('a', '2026-12-03'),
      task('b', '2026-12-04'),
      task('c', null, { status: 'doing' }),
    ] as any;
    resetSettingsState();
    resetPomodoroState();
    resetRemindersState(NOW.getTime());
    window.localStorage.clear();
    http.post.mockReset().mockResolvedValue({});
    clearNotices();
  });

  it('avisa o prazo do dia com a hora padrão (9h), em pergaminho sem permissão do navegador', () => {
    settings();
    expect(useReminders().checkDeadlines(NOW)).toBe(1);
    expect(notices()).toEqual(['Prazo chegando: Tarefa a vence hoje.']);
  });

  it('não avisa de novo o mesmo prazo no mesmo dia, nem depois de recriar o composable', () => {
    settings();
    useReminders().checkDeadlines(NOW);
    expect(useReminders().checkDeadlines(NOW)).toBe(0);
    expect(notices()).toHaveLength(1);
    expect(JSON.parse(window.localStorage.getItem(DEADLINE_LOG_KEY)!).ids).toEqual(['a:2026-12-03']);
  });

  it('antes da hora configurada não avisa; na véspera avisa o que vence amanhã', () => {
    settings({ deadlineReminderHour: 11 });
    expect(useReminders().checkDeadlines(NOW)).toBe(0); // são 10h
    settings({ deadlineReminderLeadDays: 1 });
    expect(useReminders().checkDeadlines(NOW)).toBe(1);
    expect(notices()).toEqual(['Prazo chegando: Tarefa b vence amanhã.']);
  });

  it('desligado ou silenciado, não avisa nem registra (avisa quando o silêncio acabar)', () => {
    settings({ notifyDeadline: false });
    expect(useReminders().checkDeadlines(NOW)).toBe(0);
    settings({ silenceNotifications: true });
    expect(useReminders().checkDeadlines(NOW)).toBe(0);
    expect(window.localStorage.getItem(DEADLINE_LOG_KEY)).toBeNull();
    settings();
    expect(useReminders().checkDeadlines(NOW)).toBe(1);
  });

  it('no modo privado sai um aviso só, com a contagem e sem os nomes', () => {
    settings({ privateMode: true });
    store.tasks = [task('a', '2026-12-03'), task('b', '2026-12-03')] as any;
    expect(useReminders().checkDeadlines(NOW)).toBe(1);
    expect(notices()).toEqual(['Prazo chegando: 2 missões vencem hoje.']);
    expect(useReminders().checkDeadlines(NOW)).toBe(0);
    // um prazo novo no mesmo dia avisa de novo, com o total
    store.tasks = [...store.tasks, task('c', '2026-12-03')] as any;
    expect(useReminders().checkDeadlines(NOW)).toBe(1);
    expect(notices().at(-1)).toBe('Prazo chegando: 3 missões vencem hoje.');
  });

  it('sem as configurações (servidor fora do ar), o nome também não sai', () => {
    expect(useReminders().checkDeadlines(NOW)).toBe(1);
    expect(notices()).toEqual(['Prazo chegando: 1 missão vence hoje.']);
  });

  it('a contagem separa hoje de amanhã', () => {
    const due = (...days: Array<'today' | 'tomorrow'>) => days.map((when) => ({ when }));
    expect(deadlineCount(due('tomorrow'))).toBe('1 missão vence amanhã.');
    expect(deadlineCount(due('today', 'tomorrow', 'tomorrow'))).toBe(
      '1 missão vence hoje e 2 missões vencem amanhã.',
    );
  });

  it('no dia seguinte avisa de novo o que ainda vence', () => {
    settings();
    store.tasks = [task('a', '2026-12-04')] as any;
    useReminders().checkDeadlines(new Date(2026, 11, 3, 10));
    expect(useReminders().checkDeadlines(new Date(2026, 11, 4, 10))).toBe(1);
  });
});

describe('useReminders: inatividade', () => {
  const T0 = new Date(2026, 11, 3, 10, 0).getTime();
  const MIN = 60_000;
  const notices = () => useNotices().notices.value.map((n) => n.text);
  let store: ReturnType<typeof useTaskStore>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    setActivePinia(createPinia());
    store = useTaskStore();
    store.tasks = [{ _id: 'x', name: 'Estudar', status: 'doing' }] as any;
    resetSettingsState();
    resetPomodoroState();
    resetRemindersState(T0);
    window.localStorage.clear();
    http.post.mockReset().mockResolvedValue({});
    clearNotices();
    useSettings().settings.value = { notifyIdle: true, idleMinutes: 30 } as any;
  });

  it('depois do tempo parado, sugere voltar à missão em andamento, uma vez só', () => {
    const r = useReminders();
    expect(r.checkIdle(T0 + 29 * MIN)).toBe(false);
    expect(r.checkIdle(T0 + 30 * MIN)).toBe(true);
    expect(notices()).toEqual(['Voltar ao foco?: Retomar “Estudar” quando estiver pronto.']);
    expect(r.checkIdle(T0 + 90 * MIN)).toBe(false); // já avisou neste período
  });

  it('no modo privado, sugere voltar sem dizer qual missão', () => {
    useSettings().settings.value = { notifyIdle: true, idleMinutes: 30, privateMode: true } as any;
    expect(useReminders().checkIdle(T0 + 30 * MIN)).toBe(true);
    expect(notices()).toEqual(['Voltar ao foco?: Retomar a missão em andamento quando estiver pronto.']);
  });

  it('a atividade zera a contagem e libera um novo aviso', () => {
    const r = useReminders();
    r.checkIdle(T0 + 30 * MIN);
    r.markActivity(T0 + 31 * MIN);
    expect(r.checkIdle(T0 + 40 * MIN)).toBe(false);
    expect(r.checkIdle(T0 + 61 * MIN)).toBe(true);
  });

  it('atividade em rajada (menos de 5 s) conta uma vez; depois do aviso volta a contar na hora', () => {
    const r = useReminders();
    r.markActivity(T0 + 1000); // dentro dos 5 s do começo: ignorada
    expect(r.checkIdle(T0 + 30 * MIN)).toBe(true); // a contagem seguiu do começo
  });

  it('não avisa desligado, silenciado, sem missão em andamento ou com um pomodoro rodando', () => {
    const r = useReminders();
    useSettings().settings.value = { notifyIdle: false, idleMinutes: 30 } as any;
    expect(r.checkIdle(T0 + 60 * MIN)).toBe(false);
    useSettings().settings.value = {
      notifyIdle: true,
      silenceNotifications: true,
      idleMinutes: 30,
    } as any;
    expect(r.checkIdle(T0 + 60 * MIN)).toBe(false);
    useSettings().settings.value = { notifyIdle: true, idleMinutes: 30 } as any;
    store.tasks = [{ _id: 'x', name: 'Estudar', status: 'todo' }] as any;
    expect(r.checkIdle(T0 + 60 * MIN)).toBe(false);
    store.tasks = [{ _id: 'x', name: 'Estudar', status: 'doing' }] as any;
    usePomodoro().startFocus('x');
    expect(r.checkIdle(T0 + 60 * MIN)).toBe(false);
    expect(notices()).toEqual([]);
  });

  it('ignora missão concluída em andamento', () => {
    store.tasks = [{ _id: 'x', name: 'Estudar', status: 'doing', isConcluded: true }] as any;
    expect(useReminders().checkIdle(T0 + 60 * MIN)).toBe(false);
  });

  it('start liga os ouvintes e o relógio; stop desliga tudo', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const r = useReminders();
    r.start();
    expect(add.mock.calls.map(([name]) => name)).toEqual(
      expect.arrayContaining(['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']),
    );
    const callsAfterFirstStart = add.mock.calls.length;
    r.start(); // não duplica
    expect(add.mock.calls.length).toBe(callsAfterFirstStart);
    r.stop();
    expect(remove.mock.calls.map(([name]) => name)).toEqual(
      expect.arrayContaining(['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']),
    );
  });

  it('ao começar, já confere o prazo do dia na hora', () => {
    vi.setSystemTime(new Date(2026, 11, 3, 10, 0));
    useSettings().settings.value = {
      notifyDeadline: true,
      lastWeeklyReviewAt: new Date().toISOString(),
    } as any;
    store.tasks = [
      { _id: 'p', name: 'Prova', status: 'todo', deadline: dayToDeadline('2026-12-03') },
    ] as any;
    const r = useReminders();
    r.start();
    expect(notices()).toEqual(['Prazo chegando: Prova vence hoje.']);
    r.stop();
  });

  it('o relógio confere a cada minuto', async () => {
    const r = useReminders();
    r.start();
    await vi.advanceTimersByTimeAsync(30 * MIN);
    expect(notices()).toEqual(['Voltar ao foco?: Retomar “Estudar” quando estiver pronto.']);
    r.stop();
  });
});

describe('lembrete de encerrar o dia', () => {
  const NIGHT = new Date(2026, 11, 3, 22, 5);
  const settings = (over: Record<string, unknown> = {}) => {
    useSettings().settings.value = { notifyShutdown: true, shutdownHour: 22, ...over } as any;
  };
  const notices = () => useNotices().notices.value.map((n) => n.text);

  beforeEach(() => {
    setActivePinia(createPinia());
    resetSettingsState();
    resetPomodoroState();
    resetRemindersState(NIGHT.getTime());
    window.localStorage.clear();
    clearNotices();
  });

  it('às 22h avisa uma vez, com a pergunta do ritual', () => {
    settings();
    expect(useReminders().checkShutdown(NIGHT)).toBe(true);
    expect(notices()[0]).toContain('Hora de encerrar o dia');
    expect(useReminders().checkShutdown(NIGHT)).toBe(false);
    expect(notices()).toHaveLength(1);
  });

  it('antes da hora, desligado, silenciado ou com o dia já fechado, não avisa', () => {
    settings();
    expect(useReminders().checkShutdown(new Date(2026, 11, 3, 21, 0))).toBe(false);
    settings({ notifyShutdown: false });
    expect(useReminders().checkShutdown(NIGHT)).toBe(false);
    settings({ silenceNotifications: true });
    expect(useReminders().checkShutdown(NIGHT)).toBe(false);
    settings();
    window.localStorage.setItem('secondbrain:day-closed:2026-12-03', '1');
    expect(useReminders().checkShutdown(NIGHT)).toBe(false);
    expect(notices()).toEqual([]);
  });

  it('respeita a hora configurada e avisa de novo no dia seguinte', () => {
    settings({ shutdownHour: 23 });
    expect(useReminders().checkShutdown(NIGHT)).toBe(false);
    settings({ shutdownHour: 21 });
    expect(useReminders().checkShutdown(NIGHT)).toBe(true);
    expect(useReminders().checkShutdown(new Date(2026, 11, 4, 21, 30))).toBe(true);
  });
});
