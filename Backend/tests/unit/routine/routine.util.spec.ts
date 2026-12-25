import {
  ROUTINE_TUNING,
  addDays,
  buildDayBudget,
  isDayKey,
  overcommitState,
  plannableAfter,
  segmentsAround,
  weekdayOf,
  weeklyCapacity,
  type RoutineBlockData,
} from '@src/routine/routine.util';

// 2026-12-09 é uma quarta-feira (3); 2026-12-12 é sábado (6)
const WED = '2026-12-09';
const SAT = '2026-12-12';
const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
const h = (hours: number, minutes = 0) => hours * 60 + minutes;

const block = (id: string, extra: Partial<RoutineBlockData> = {}): RoutineBlockData => ({
  id,
  name: id,
  kind: 'other',
  daysOfWeek: ALL,
  startMinute: h(12),
  durationMinutes: 60,
  ...extra,
});

/** Sono de 23h às 7h, todo dia (atravessa a meia-noite). */
const sleep = (extra: Partial<RoutineBlockData> = {}) =>
  block('sono', { kind: 'sleep', startMinute: h(23), durationMinutes: h(8), ...extra });

describe('routine.util: dias', () => {
  it('valida chaves de dia e soma dias', () => {
    expect(isDayKey('2026-12-09')).toBe(true);
    expect(isDayKey('2026-02-30')).toBe(false);
    expect(isDayKey('09/12/2026')).toBe(false);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(weekdayOf(WED)).toBe(3);
  });
});

describe('segmentsAround', () => {
  it('traz a parte do sono que começa na véspera e a que começa no dia', () => {
    const segments = segmentsAround([sleep()], WED);
    expect(segments.map((s) => [s.start, s.end])).toEqual([
      [h(-1), h(7)], // a de terça 23h até quarta 7h
      [h(23), h(31)], // a de quarta 23h até quinta 7h
      [h(47), h(55)], // a de quinta 23h (do dia seguinte)
    ]);
  });

  it('respeita os dias da semana', () => {
    const aula = block('aula', { daysOfWeek: WEEKDAYS, startMinute: h(8), durationMinutes: h(4) });
    expect(segmentsAround([aula], WED).filter((s) => s.start >= 0 && s.start < 1440)).toHaveLength(1);
    expect(segmentsAround([aula], SAT).filter((s) => s.start >= 0 && s.start < 1440)).toHaveLength(0);
  });

  it('exceção remove só a ocorrência que começa naquele dia', () => {
    const almoco = block('almoco', { exceptions: [WED] });
    const doDia = (day: string) =>
      segmentsAround([almoco], day).filter((s) => s.start >= 0 && s.start < 1440);
    expect(doDia(WED)).toHaveLength(0);
    expect(doDia(addDays(WED, 1))).toHaveLength(1);
  });

  it('exceção num dia derruba o sono inteiro, inclusive a manhã seguinte', () => {
    const exception = sleep({ exceptions: [addDays(WED, -1)] }); // a noite de terça para quarta
    expect(segmentsAround([exception], WED).some((s) => s.start === h(-1))).toBe(false);
  });
});

describe('buildDayBudget', () => {
  const blocks: RoutineBlockData[] = [
    sleep(),
    block('cafe', { kind: 'meal', startMinute: h(7), durationMinutes: 30 }),
    block('aula', { kind: 'class', daysOfWeek: WEEKDAYS, startMinute: h(8), durationMinutes: h(4) }),
    block('almoco', {
      kind: 'meal',
      startMinute: h(12),
      durationMinutes: 60,
      isAnchor: true,
    }),
  ];

  it('o dia vai do acordar ao dormir, vindos do sono principal', () => {
    const budget = buildDayBudget(blocks, WED);
    expect(budget.wakeMinute).toBe(h(7));
    expect(budget.bedMinute).toBe(h(23));
    expect(budget.boundsFrom).toBe('sleep');
    expect(budget.awakeMinutes).toBe(h(16));
  });

  it('desconta a rotina e acha as janelas livres', () => {
    const budget = buildDayBudget(blocks, WED);
    // ocupado: café 7:00-7:30, aula 8-12, almoço 12-13 → 30 + 240 + 60 = 330
    expect(budget.routineMinutes).toBe(330);
    expect(budget.windows.map((w) => [w.start, w.end])).toEqual([
      [h(7, 30), h(8)], // 30 min entre o café e a aula
      [h(13), h(23)], // 10h depois do almoço
    ]);
    expect(budget.freeMinutes).toBe(30 + h(10));
    expect(budget.freeMinutes + budget.routineMinutes).toBe(budget.awakeMinutes);
  });

  it('reserva 20% de folga e o resto é a capacidade', () => {
    const budget = buildDayBudget(blocks, WED);
    expect(budget.reserveMinutes).toBe(Math.round(budget.freeMinutes * 0.2));
    expect(budget.plannableMinutes).toBe(budget.freeMinutes - budget.reserveMinutes);
  });

  it('marca onde cabe Bloco Maker e onde só missão curta', () => {
    const tight = buildDayBudget(
      [
        sleep(),
        block('a', { startMinute: h(7, 20), durationMinutes: 10 }),
        block('b', { startMinute: h(7, 50), durationMinutes: h(15) }),
      ],
      WED,
    );
    const fits = tight.windows.map((w) => w.fit);
    expect(tight.windows[0]).toMatchObject({ start: h(7), end: h(7, 20), minutes: 20, fit: 'manager' });
    expect(fits).toContain('manager');
  });

  it('vão menor que 15 min é transição, não conta como livre', () => {
    const budget = buildDayBudget(
      [
        sleep(),
        block('a', { startMinute: h(7), durationMinutes: 60 }),
        block('b', { startMinute: h(8, 10), durationMinutes: 60 }),
      ],
      WED,
    );
    expect(budget.windows.some((w) => w.start === h(8) && w.end === h(8, 10))).toBe(false);
    expect(ROUTINE_TUNING.minWindowMinutes).toBe(15);
  });

  it('blocos que se sobrepõem não contam em dobro', () => {
    const budget = buildDayBudget(
      [
        sleep(),
        block('a', { startMinute: h(9), durationMinutes: 120 }),
        block('b', { startMinute: h(10), durationMinutes: 120 }),
      ],
      WED,
    );
    expect(budget.routineMinutes).toBe(h(3)); // 9h-11h e 10h-12h formam 9h às 12h
  });

  it('sem sono cadastrado usa o dia padrão (7h às 23h)', () => {
    const budget = buildDayBudget([block('almoco')], WED);
    expect(budget).toMatchObject({ wakeMinute: h(7), bedMinute: h(23), boundsFrom: 'default' });
  });

  it('dia vazio não vira tela vazia: o dia inteiro é livre, menos a folga', () => {
    const budget = buildDayBudget([], WED);
    expect(budget.routineMinutes).toBe(0);
    expect(budget.freeMinutes).toBe(h(16));
    expect(budget.plannableMinutes).toBe(Math.round(h(16) * 0.8));
  });

  it('sono depois da meia-noite (1h às 8h) delimita o dia certo', () => {
    const late = sleep({ startMinute: h(1), durationMinutes: h(7) });
    const budget = buildDayBudget([late], WED);
    expect(budget.wakeMinute).toBe(h(8));
    expect(budget.bedMinute).toBe(h(25)); // a 1h da quinta
    expect(budget.awakeMinutes).toBe(h(17));
  });

  it('cochilo (sono curto) é bloco comum, não delimita o dia', () => {
    const nap = block('cochilo', { kind: 'sleep', startMinute: h(14), durationMinutes: 40 });
    const budget = buildDayBudget([sleep(), nap], WED);
    expect(budget.wakeMinute).toBe(h(7));
    expect(budget.bedMinute).toBe(h(23));
    expect(budget.routineMinutes).toBe(40);
  });

  it('pular o sono de hoje não estica o dia até a noite seguinte', () => {
    const skipped = buildDayBudget([sleep({ exceptions: [WED] })], WED);
    expect(skipped).toMatchObject({ wakeMinute: h(7), bedMinute: h(23), awakeMinutes: h(16) });
    // noite sem bloco de sono naquele dia da semana: a mesma coisa
    const weekdaysOnly = buildDayBudget([sleep({ daysOfWeek: [2, 4] })], WED);
    expect(weekdaysOnly.bedMinute).toBe(h(23));
  });

  it('a sesta longa não encerra o dia: ocupa o horário dela', () => {
    const siesta = block('sesta', { kind: 'sleep', startMinute: h(13), durationMinutes: h(3) });
    const budget = buildDayBudget([sleep(), siesta], WED);
    expect(budget.bedMinute).toBe(h(23));
    expect(budget.windows.map((w) => [w.start, w.end])).toEqual([
      [h(7), h(13)],
      [h(16), h(23)],
    ]);
    expect(buildDayBudget([sleep({ exceptions: [WED] }), siesta], WED).bedMinute).toBe(h(23));
  });

  it('quem dorme de manhã tem o dia do acordar até o sono seguinte', () => {
    const night = sleep({ startMinute: h(8), durationMinutes: h(8) });
    expect(buildDayBudget([night], WED)).toMatchObject({ wakeMinute: h(16), bedMinute: h(32) });
  });

  it('a janela em que não cabe nem uma missão aparece, mas não é tempo livre', () => {
    const cut = (minutes: number) => [
      sleep(),
      block('dia', { startMinute: h(7) + minutes, durationMinutes: h(16) - minutes }),
    ];
    const short = buildDayBudget(cut(24), WED);
    expect(short.windows).toHaveLength(1);
    expect(short).toMatchObject({ freeMinutes: 0, plannableMinutes: 0 });
    expect(buildDayBudget(cut(25), WED).freeMinutes).toBe(25);
    // às 7:10 a janela de 30 min só tem mais 20
    expect(plannableAfter(cut(30), WED, h(7, 10))).toBe(0);
    expect(plannableAfter(cut(30), WED, h(7, 5))).toBe(20);
  });

  it('lista as âncoras do dia, com o horário', () => {
    const budget = buildDayBudget(blocks, WED);
    expect(budget.anchors.map((a) => [a.name, a.start])).toEqual([['almoco', h(12)]]);
  });

  it('corta o bloco que passa do dormir', () => {
    const late = block('leitura', { startMinute: h(22), durationMinutes: h(3) });
    const budget = buildDayBudget([sleep(), late], WED);
    expect(budget.fixed.find((s) => s.blockId === 'leitura')).toMatchObject({
      start: h(22),
      end: h(23),
    });
  });
});

describe('overcommitState', () => {
  it('folgado até 80% do livre', () => {
    expect(overcommitState(160, 200)).toMatchObject({ state: 'comfortable', overflowMinutes: 0 });
  });

  it('apertado entre 80% e 100%', () => {
    expect(overcommitState(180, 200)).toMatchObject({ state: 'tight', overflowMinutes: 0 });
    expect(overcommitState(200, 200).state).toBe('tight');
  });

  it('estourou acima de 100%, com o excedente', () => {
    expect(overcommitState(260, 200)).toMatchObject({ state: 'over', overflowMinutes: 60 });
  });

  it('sem tempo livre: qualquer plano estoura, e nada planejado está folgado', () => {
    expect(overcommitState(30, 0).state).toBe('over');
    expect(overcommitState(0, 0).state).toBe('comfortable');
  });
});

describe('weeklyCapacity', () => {
  it('soma o que cabe planejar nos 7 dias', () => {
    const aula = block('aula', { daysOfWeek: WEEKDAYS, startMinute: h(8), durationMinutes: h(4) });
    const week = weeklyCapacity([sleep(), aula], WED);
    expect(week.perDay).toHaveLength(7);
    const weekday = buildDayBudget([sleep(), aula], WED).plannableMinutes;
    const weekend = buildDayBudget([sleep(), aula], SAT).plannableMinutes;
    expect(weekend).toBeGreaterThan(weekday);
    expect(week.minutes).toBe(week.perDay.reduce((s, d) => s + d.plannableMinutes, 0));
  });
});
