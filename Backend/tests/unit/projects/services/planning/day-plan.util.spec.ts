import {
  DAY_PLAN_WEIGHTS,
  PlanContext,
  PlanTask,
  addDays,
  atRisk,
  buildDayPlan,
  deadlineDayKey,
  diffDays,
  minimalToday,
  scoreTask,
  suggestBlocks,
  suggestDay,
  topForToday,
} from '@src/projects/services/planning/day-plan.util';

const TODAY = '2026-12-03';
const noon = (day: string) => `${day}T15:00:00.000Z`; // meio-dia local no Brasil
const task = (id: string, day: string | null, extra: Partial<PlanTask> = {}): PlanTask => ({
  id,
  name: `Tarefa ${id}`,
  status: 'todo',
  priority: 1,
  pomodorosPlanned: 4,
  ...(day ? { deadline: noon(day) } : {}),
  ...extra,
});
const ctx = (extra: Partial<PlanContext> = {}): PlanContext => ({
  today: TODAY,
  tzOffsetMinutes: 180,
  capacityMinutes: 240,
  ...extra,
});

describe('dias', () => {
  it('soma e mede dias de calendário, na virada de mês e de ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-12-03', '2026-12-10')).toBe(7);
    expect(diffDays('2026-12-03', '2026-11-30')).toBe(-3);
  });

  it('prazo à meia-noite UTC vale o dia UTC; os outros, o dia local do cliente', () => {
    expect(deadlineDayKey('2026-12-03T00:00:00.000Z', 180)).toBe('2026-12-03');
    expect(deadlineDayKey('2026-12-03T15:00:00.000Z', 180)).toBe('2026-12-03');
    // 23:59 locais no Brasil = 02:59Z do dia seguinte: continua no dia local
    expect(deadlineDayKey('2026-12-04T02:59:59.999Z', 180)).toBe('2026-12-03');
    expect(deadlineDayKey(null, 180)).toBeNull();
    expect(deadlineDayKey('lixo', 180)).toBeNull();
  });
});

describe('scoreTask', () => {
  it('atrasada > vence hoje > vence amanhã, e cada uma diz o porquê', () => {
    const late = scoreTask(task('a', '2026-12-01'), ctx());
    const today = scoreTask(task('b', TODAY), ctx());
    const tomorrow = scoreTask(task('c', '2026-12-04'), ctx());
    expect(late.score).toBeGreaterThan(today.score);
    expect(today.score).toBeGreaterThan(tomorrow.score);
    expect(late.reasons).toContain('Atrasada há 2 dias');
    expect(today.reasons).toContain('Vence hoje');
    expect(tomorrow.reasons).toContain('Vence amanhã');
  });

  it('o atraso pesa até o teto', () => {
    const veryLate = scoreTask(task('a', '2026-06-01'), ctx()).score;
    const cap =
      DAY_PLAN_WEIGHTS.overdueBase + DAY_PLAN_WEIGHTS.overdueCap + DAY_PLAN_WEIGHTS.perPriorityLevel;
    expect(veryLate).toBe(cap + 0); // prioridade 1, 4 pomodoros: sem andamento nem vitória rápida
  });

  it('prioridade, andamento e vitória rápida somam', () => {
    const base = scoreTask(task('a', TODAY), ctx()).score;
    expect(scoreTask(task('a', TODAY, { priority: 4 }), ctx()).score).toBe(
      base + 3 * DAY_PLAN_WEIGHTS.perPriorityLevel,
    );
    expect(scoreTask(task('a', TODAY, { status: 'doing' }), ctx()).score).toBe(
      base + DAY_PLAN_WEIGHTS.doing,
    );
    const quick = scoreTask(task('a', TODAY, { pomodorosPlanned: 2, pomodorosDid: 1 }), ctx());
    expect(quick.score).toBe(base + DAY_PLAN_WEIGHTS.quickWin);
    expect(quick.reasons).toContain('Rápida de fechar');
  });

  it('onda atual sobe, onda distante desce, onda concluída que sobrou sobe um pouco', () => {
    const roles = new Map([
      ['w1', 'current' as const],
      ['w2', 'future' as const],
      ['w0', 'past' as const],
    ]);
    const c = ctx({ waveRole: roles });
    const base = scoreTask(task('a', TODAY), c).score;
    expect(scoreTask(task('a', TODAY, { waveId: 'w1' }), c).score).toBe(
      base + DAY_PLAN_WEIGHTS.currentWave,
    );
    expect(scoreTask(task('a', TODAY, { waveId: 'w2' }), c).score).toBe(
      base + DAY_PLAN_WEIGHTS.futureWave,
    );
    expect(scoreTask(task('a', TODAY, { waveId: 'w0' }), c).reasons).toContain(
      'Sobrou de uma onda concluída',
    );
    expect(scoreTask(task('a', TODAY, { waveId: 'w1' }), c).reasons).toContain('Da onda atual');
  });

  it('projeto que vence em até 14 dias sobe; depois disso, ou já vencido, não', () => {
    const c = (days: number) => ctx({ projectDeadlineDays: new Map([['p', days]]) });
    const base = scoreTask(task('a', TODAY, { projectId: 'p' }), ctx()).score;
    expect(scoreTask(task('a', TODAY, { projectId: 'p' }), c(5)).score).toBe(
      base + DAY_PLAN_WEIGHTS.projectDeadlineSoon,
    );
    expect(scoreTask(task('a', TODAY, { projectId: 'p' }), c(5)).reasons).toContain(
      'O projeto vence em 5 dias',
    );
    expect(scoreTask(task('a', TODAY, { projectId: 'p' }), c(40)).score).toBe(base);
    expect(scoreTask(task('a', TODAY, { projectId: 'p' }), c(-2)).score).toBe(base);
  });

  it('libera tarefas: soma por tarefa até o teto; bloqueada perde pontos e diz por quem', () => {
    const base = scoreTask(task('a', TODAY), ctx()).score;
    expect(scoreTask(task('a', TODAY), ctx({ unlocks: new Map([['a', 2]]) })).score).toBe(
      base + 2 * DAY_PLAN_WEIGHTS.unlocksEach,
    );
    expect(scoreTask(task('a', TODAY), ctx({ unlocks: new Map([['a', 9]]) })).score).toBe(
      base + DAY_PLAN_WEIGHTS.unlocksCap,
    );
    const blocked = scoreTask(
      task('a', TODAY),
      ctx({ blockedBy: new Map([['a', ['Ler capítulo', 'Outra']]]) }),
    );
    expect(blocked.score).toBe(base + DAY_PLAN_WEIGHTS.blocked);
    expect(blocked.reasons).toContain('Bloqueada por “Ler capítulo” e mais 1');
  });
});

describe('plano de algumas semanas', () => {
  const cycleFocus = new Map([
    ['tcc', 'main' as const],
    ['ingles', 'support' as const],
  ]);
  const inPlan = (id: string, day: string | null, extra = {}) =>
    task(id, day, { projectId: 'tcc', ...extra });

  it('sobe menos do que qualquer prazo, e diz o motivo', () => {
    const base = scoreTask(inPlan('a', TODAY), ctx()).score;
    const main = scoreTask(inPlan('a', TODAY), ctx({ cycleFocus }));
    expect(main.score).toBe(base + DAY_PLAN_WEIGHTS.cycleMain);
    expect(main.reasons).toContain('Do seu plano');
    expect(DAY_PLAN_WEIGHTS.cycleMain).toBeLessThan(DAY_PLAN_WEIGHTS.dueIn7Days);
    expect(DAY_PLAN_WEIGHTS.cycleMain).toBeLessThan(DAY_PLAN_WEIGHTS.projectDeadlineSoon);
    expect(DAY_PLAN_WEIGHTS.cycleSupport).toBeLessThan(DAY_PLAN_WEIGHTS.cycleMain);
  });

  it('sem nada na lista, uma tarefa de cada projeto entra no fim, sem tirar nenhuma outra', () => {
    const due = Array.from({ length: 6 }, (_, i) => task(`d${i}`, TODAY));
    const tasks = [
      inPlan('normal', null),
      inPlan('urgente', null, { priority: 4 }),
      inPlan('travada', null, { priority: 4 }),
      inPlan('verbos', null, { projectId: 'ingles' }),
      ...due,
    ];
    const blockedBy = new Map([['travada', ['Outra']]]);
    const ids = topForToday(tasks, ctx({ cycleFocus, blockedBy })).map((item) => item.task.id);
    expect(ids.slice(0, 5)).toEqual(topForToday(tasks, ctx()).map((item) => item.task.id));
    expect(ids.slice(5)).toEqual(['urgente', 'verbos']);
    // já há uma tarefa do projeto na lista: não precisa de outra
    expect(
      topForToday([inPlan('hoje', TODAY), ...tasks.slice(0, 2)], ctx({ cycleFocus })).map(
        (i) => i.task.id,
      ),
    ).toEqual(['hoje']);
  });
});

describe('topForToday e minimalToday', () => {
  it('só entra quem tem prazo em até 7 dias, está atrasada ou em andamento; sem prazo e longe, não', () => {
    const tasks = [
      task('longe', '2026-12-30'),
      task('semprazo', null),
      task('perto', '2026-12-08'),
      task('andando', null, { status: 'doing' }),
    ];
    expect(
      topForToday(tasks, ctx())
        .map((t) => t.task.id)
        .sort(),
    ).toEqual(['andando', 'perto']);
  });

  it('concluída e modelo de hábito ficam de fora', () => {
    const tasks = [
      task('a', TODAY, { isConcluded: true }),
      task('b', TODAY, { status: 'done' }),
      task('c', TODAY, { recurringRule: {}, isRecurringInstance: false }),
      task('d', TODAY),
    ];
    expect(topForToday(tasks, ctx()).map((t) => t.task.id)).toEqual(['d']);
  });

  it('tarefa bloqueada não entra no top (não dá para começar), mas segue na lista de hoje', () => {
    const tasks = [task('a', TODAY), task('b', TODAY)];
    const c = ctx({ blockedBy: new Map([['b', ['Tarefa a']]]) });
    expect(topForToday(tasks, c).map((t) => t.task.id)).toEqual(['a']);
    expect(
      minimalToday(tasks, c)
        .shown.map((t) => t.task.id)
        .sort(),
    ).toEqual(['a', 'b']);
  });

  it('empate de pontos desempata pelo nome e o limite corta', () => {
    const tasks = ['d', 'b', 'a', 'c'].map((id) => task(id, TODAY));
    expect(topForToday(tasks, ctx(), 3).map((t) => t.task.id)).toEqual(['a', 'b', 'c']);
  });

  it('"hoje" mostra 7 e junta o resto', () => {
    const tasks = Array.from({ length: 9 }, (_, i) => task(`t${i}`, TODAY));
    const today = minimalToday(tasks, ctx());
    expect([today.shown.length, today.hidden.length]).toEqual([7, 2]);
  });
});

describe('atRisk e suggestDay', () => {
  it('atrasada e "vence hoje/amanhã sem começar"; em andamento ou com prazo longe, não', () => {
    const tasks = [
      task('velha', '2026-12-01'),
      task('hoje', TODAY),
      task('amanha', '2026-12-04'),
      task('andando', TODAY, { status: 'doing' }),
      task('longe', '2026-12-20'),
    ];
    expect(atRisk(tasks, ctx()).map((r) => [r.task.id, r.kind])).toEqual([
      ['velha', 'overdue'],
      ['hoje', 'due-soon'],
      ['amanha', 'due-soon'],
    ]);
  });

  it('bloqueada que vence hoje não é risco de quem a tem; atrasada continua sendo', () => {
    const c = ctx({
      blockedBy: new Map([
        ['a', ['X']],
        ['b', ['X']],
      ]),
    });
    expect(atRisk([task('a', TODAY), task('b', '2026-12-01')], c).map((r) => r.task.id)).toEqual(['b']);
  });

  it('sugere o primeiro dia com capacidade, pulando dia cheio; sem lugar, devolve o dia de partida', () => {
    const full = Array.from({ length: 3 }, (_, i) =>
      task(`c${i}`, '2026-12-04', { pomodorosPlanned: 4 }),
    ); // 360 min
    const target = task('x', '2026-12-01', { pomodorosPlanned: 2 });
    expect(suggestDay(target, [target, ...full], '2026-12-04', ctx())).toBe('2026-12-05');
    expect(suggestDay(target, [target], TODAY, ctx())).toBe(TODAY);
    expect(
      suggestDay(task('g', null, { pomodorosPlanned: 12 }), [], TODAY, ctx({ capacityMinutes: 60 })),
    ).toBe(TODAY);
  });
});

describe('suggestBlocks e buildDayPlan', () => {
  it('enche a capacidade em pomodoros e para em 3 blocos', () => {
    const tasks = ['a', 'b', 'c', 'd'].map((id) => task(id, TODAY, { pomodorosPlanned: 2 }));
    const blocks = suggestBlocks(tasks, ctx({ capacityMinutes: 240 }));
    expect(blocks).toHaveLength(3);
    expect(blocks.every((b) => b.pomodoros === 2)).toBe(true);
  });

  it('capacidade de 1 pomodoro dá um bloco de 1; menos que isso ou sem tarefa, nenhum', () => {
    const tasks = [task('a', TODAY)];
    expect(suggestBlocks(tasks, ctx({ capacityMinutes: 30 })).map((b) => b.pomodoros)).toEqual([1]);
    expect(suggestBlocks(tasks, ctx({ capacityMinutes: 20 }))).toEqual([]);
    expect(suggestBlocks([], ctx())).toEqual([]);
  });

  it('o plano reúne as quatro listas e sem tarefas devolve tudo vazio', () => {
    const plan = buildDayPlan([task('a', TODAY), task('b', '2026-12-01')], ctx());
    expect(plan.date).toBe(TODAY);
    expect(plan.top.length).toBeGreaterThan(0);
    expect(plan.risks.map((r) => r.task.id)).toContain('b');
    expect(buildDayPlan([], ctx())).toMatchObject({
      top: [],
      blocks: [],
      risks: [],
      today: { shown: [], hidden: [] },
    });
  });
});

describe('pesos ajustáveis (%)', () => {
  const w = (weightPercent: PlanContext['weightPercent'], extra: Partial<PlanContext> = {}) =>
    ctx({ weightPercent, ...extra });
  const base = (t: PlanTask, c: PlanContext = ctx()) => scoreTask(t, c).score;

  it('100% é o padrão: nada muda', () => {
    const t = task('a', TODAY, { priority: 3 });
    expect(base(t, w({ deadline: 100, priority: 100, wave: 100, dependencies: 100 }))).toBe(base(t));
  });

  it('o peso do prazo escala só os pontos do prazo', () => {
    const t = task('a', TODAY, { priority: 1 });
    const prio = DAY_PLAN_WEIGHTS.perPriorityLevel;
    expect(base(t, w({ deadline: 0 }))).toBe(prio); // sem prazo, sobra a prioridade
    expect(base(t, w({ deadline: 200 }))).toBe(2 * DAY_PLAN_WEIGHTS.dueToday + prio);
    expect(base(t, w({ deadline: 50 }))).toBe(DAY_PLAN_WEIGHTS.dueToday / 2 + prio);
  });

  it('o peso da prioridade escala só os pontos da prioridade', () => {
    const t = task('a', TODAY, { priority: 4 });
    expect(base(t, w({ priority: 0 }))).toBe(DAY_PLAN_WEIGHTS.dueToday);
    expect(base(t, w({ priority: 200 }))).toBe(
      DAY_PLAN_WEIGHTS.dueToday + 2 * 4 * DAY_PLAN_WEIGHTS.perPriorityLevel,
    );
  });

  it('o peso da onda escala atual e distante', () => {
    const roles = new Map([
      ['w1', 'current' as const],
      ['w2', 'future' as const],
    ]);
    const cur = task('a', TODAY, { waveId: 'w1' });
    const far = task('b', TODAY, { waveId: 'w2' });
    const none = task('c', TODAY);
    expect(base(cur, w({ wave: 0 }, { waveRole: roles }))).toBe(base(none));
    expect(base(far, w({ wave: 0 }, { waveRole: roles }))).toBe(base(none));
    expect(base(cur, w({ wave: 200 }, { waveRole: roles }))).toBe(
      base(none) + 2 * DAY_PLAN_WEIGHTS.currentWave,
    );
  });

  it('com o peso das dependências em 0, bloqueio e liberação são ignorados (até no top)', () => {
    const tasks = [task('a', TODAY), task('b', TODAY)];
    const deps = { blockedBy: new Map([['b', ['Tarefa a']]]), unlocks: new Map([['a', 3]]) };
    expect(topForToday(tasks, ctx(deps)).map((t) => t.task.id)).toEqual(['a']); // padrão: b bloqueada
    const off = w({ dependencies: 0 }, deps);
    expect(topForToday(tasks, off).map((t) => t.task.id)).toEqual(['a', 'b']);
    expect(base(tasks[0], off)).toBe(base(tasks[0]));
    expect(scoreTask(tasks[1], off).reasons).toContain('Bloqueada por “Tarefa a”'); // a razão segue aparecendo
  });

  it('peso negativo ou ausente vira 0 / 100', () => {
    const t = task('a', TODAY);
    expect(base(t, w({ deadline: -50 }))).toBe(base(t, w({ deadline: 0 })));
    expect(base(t, w({}))).toBe(base(t));
  });

  it('todayMax muda o tamanho da lista Hoje', () => {
    const tasks = Array.from({ length: 9 }, (_, i) => task(`t${i}`, TODAY));
    expect(buildDayPlan(tasks, ctx({ todayMax: 3 })).today.shown).toHaveLength(3);
    expect(buildDayPlan(tasks, ctx({ todayMax: 100 })).today.hidden).toHaveLength(0);
    expect(buildDayPlan(tasks, ctx()).today.shown).toHaveLength(7);
  });
});

describe('dia leve (Fase 14, item 12)', () => {
  const tasks = [
    task('pesada-hoje', TODAY),
    task('pesada-depois', '2026-12-06'),
    task('comum', '2026-12-05'),
    task('leve-solta', null),
    task('manutencao', null, { kind: 'upkeep' }),
  ];
  const lightDay = {
    reason: 'survival' as const,
    heavy: new Set(['pesada-hoje', 'pesada-depois']),
    light: new Set(['leve-solta', 'manutencao']),
  };

  it('troca a pesada por manutenção e deixa a que vence hoje, marcada', () => {
    const plan = buildDayPlan(tasks, ctx({ lightDay }));
    expect(plan.top.map((t) => t.task.id)).toEqual(['pesada-hoje', 'comum', 'manutencao']);
    expect(plan.top[0].reasons).toContain('Pesada');
    expect(plan.top[2].reasons[0]).toBe('Manutenção, leve para hoje');
    expect(plan.blocks.map((b) => b.task.id)).not.toContain('pesada-depois');
    expect(plan.lightDay).toEqual({ reason: 'survival', heldBack: 1, heldIds: ['pesada-depois'] });
    // continua na lista de risco e nada é apagado
    expect(plan.today.shown.map((t) => t.task.id)).toEqual(['pesada-hoje']);
  });

  it('num dia comum nada muda, e sem pesada para tirar nada entra', () => {
    const plain = buildDayPlan(tasks, ctx());
    expect(plain.top.map((t) => t.task.id)).toEqual(['pesada-hoje', 'comum', 'pesada-depois']);
    expect(plain.lightDay).toBeNull();
    const none = { ...lightDay, heavy: new Set<string>() };
    expect(topForToday(tasks, ctx({ lightDay: none }))).toHaveLength(3);
  });

  it('não conta a pesada que não caberia no topo nem num dia comum', () => {
    const due = ['a', 'b', 'c', 'd'].map((id) => task(id, TODAY));
    const heavy = [task('entraria', '2026-12-05'), task('sobraria', '2026-12-09')];
    const context = { ...lightDay, heavy: new Set(['entraria', 'sobraria']) };
    expect(buildDayPlan([...due, ...heavy], ctx({ lightDay: context })).lightDay).toMatchObject({
      heldIds: ['entraria'],
    });
  });

  it('conta também a pesada que só entraria pelo plano de algumas semanas', () => {
    const plan = buildDayPlan(
      [task('do-plano', null, { projectId: 'p1' })],
      ctx({
        lightDay: { reason: 'debt', heavy: new Set(['do-plano']), light: new Set<string>() },
        cycleFocus: new Map([['p1', 'main' as const]]),
      }),
    );
    expect(plan.top).toEqual([]);
    expect(plan.lightDay).toEqual({ reason: 'debt', heldBack: 1, heldIds: ['do-plano'] });
  });

  it('dia de recuperação deliberada e semana leve planejada encolhem a capacidade futura e seguram pesadas', () => {
    const schedule = {
      from: TODAY,
      weeks: 4 as const,
      weekKinds: ['light' as const, 'medium' as const, 'heavy' as const, 'light' as const],
      recoveryWeekdays: [],
      recoveryDates: ['2026-12-04'],
      skipRecoveryDates: [],
      workType: 'study' as const,
    };
    // 2026-12-04 é dia de recuperação (capacidade 50% = 120 min): tarefa de 6 pomodoros (180 min) pula para 2026-12-05
    // 2026-12-05 ainda está na semana leve (70% = 168 min): também não cabe 180 min, então pula para 2026-12-10 (semana 2, média = 240 min)
    const big = task('grande', '2026-12-01', { pomodorosPlanned: 6 });
    expect(
      suggestDay(big, [big], '2026-12-04', ctx({ capacityMinutes: 240, cycleSchedule: schedule })),
    ).toBe('2026-12-10');

    const built = buildDayPlan(
      tasks,
      ctx({
        cycleSchedule: schedule,
        lightDay: {
          reason: 'recovery',
          heavy: new Set(['pesada-hoje', 'pesada-depois']),
          light: new Set(['manutencao']),
        },
      }),
    );
    expect(built.cycleDay).toMatchObject({
      week: 1,
      intensity: 'light',
      recoveryDay: false,
      makerMinutes: 60,
      workType: 'study',
    });
    expect(built.lightDay).toEqual({
      reason: 'recovery',
      heldBack: 1,
      heldIds: ['pesada-depois'],
    });
  });
});
