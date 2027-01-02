import {
  PACE_CURVE_MAX_WEEKS,
  actualWeeklyPace,
  buildNextSteps,
  buildPaceCurve,
  buildPaceForecast,
  remainingWork,
  packageSessions,
} from '@src/projects/services/strategy/utils/pace.util';

const now = new Date(2026, 10, 28, 12);
const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000);
const weeksAhead = (n: number) => new Date(now.getTime() + n * 7 * 86400000);

describe('pace.util', () => {
  it('horas restantes = pacotes − horas concluídas (limitadas ao pacote)', () => {
    const work = remainingWork(
      [
        { id: 'p1', hours: 10 },
        { id: 'p2', hours: 20 },
      ],
      [
        { id: 't1', name: 'a', parentWbsNodeId: 'p1', isConcluded: true, hours: 12 },
        { id: 't2', name: 'b', parentWbsNodeId: 'p2', isConcluded: true, hours: 5 },
        { id: 't3', name: 'c', parentWbsNodeId: 'p2', isConcluded: false, hours: 5 },
      ],
    );
    expect(work).toEqual({ totalHours: 30, doneHours: 15, remainingHours: 15 });
  });

  it('ritmo real das últimas 4 semanas; projeto novo usa o tempo desde o 1º registro (mín. 1 semana)', () => {
    expect(actualWeeklyPace([], now)).toBeNull();
    expect(
      actualWeeklyPace(
        [
          { date: daysAgo(40), hours: 50 }, // fora da janela
          { date: daysAgo(20), hours: 10 },
          { date: daysAgo(2), hours: 10 },
        ],
        now,
      ),
    ).toBe(5);
    expect(actualWeeklyPace([{ date: daysAgo(2), hours: 3 }], now)).toBe(3);
  });

  it('prevê o término pelo ritmo e a folga até o prazo; ritmo real abaixo do plano atrasa', () => {
    const f = buildPaceForecast({
      now,
      deadline: weeksAhead(12),
      weeklyPlanned: 7,
      packages: [{ id: 'p1', hours: 70 }],
      tasks: [],
      progress: [
        { date: daysAgo(3), hours: 5 },
        { date: daysAgo(10), hours: 5 },
        { date: daysAgo(17), hours: 5 },
        { date: daysAgo(24), hours: 5 },
        { date: daysAgo(60), hours: 1 }, // histórico antigo: a janela fica em 4 semanas
      ],
      waves: [
        { waveNumber: 1, startDate: daysAgo(30), endDate: daysAgo(3), status: 'active' },
        { waveNumber: 2, startDate: daysAgo(3), endDate: weeksAhead(4), status: 'planned' },
      ],
    });

    expect(f.remainingHours).toBe(70);
    expect(f.weeklyActual).toBe(5);
    // 70h a 7h/sem = 10 semanas → 2 de folga; a 5h/sem = 14 semanas → 2 de atraso
    expect(f.slackWeeksPlanned).toBe(2);
    expect(f.slackWeeksActual).toBe(-2);
    expect(f.status).toBe('late');
    expect(f.requiredWeekly).toBe(6);
    expect(f.currentWave).toMatchObject({ waveNumber: 1, delayDays: 3 });
  });

  it('as revisões dos cartões ocupam parte das horas da semana', () => {
    const base = {
      now,
      deadline: weeksAhead(12),
      weeklyPlanned: 7,
      packages: [{ id: 'p', hours: 60 }],
      tasks: [],
      progress: [],
      waves: [],
    };
    const alone = buildPaceForecast(base);
    const withReviews = buildPaceForecast({ ...base, reviewWeekly: 1 });
    expect(alone.reviewWeekly).toBe(0);
    // 60h a 6h por semana = 10 semanas, e não 8,6
    expect(withReviews).toMatchObject({ reviewWeekly: 1, slackWeeksPlanned: 2 });
    expect(withReviews.requiredWeekly).toBe((alone.requiredWeekly ?? 0) + 1);
  });

  it('sem histórico usa o plano; sem WBS não há previsão', () => {
    const base = { now, deadline: weeksAhead(20), weeklyPlanned: 7, tasks: [], progress: [], waves: [] };
    expect(buildPaceForecast({ ...base, packages: [{ id: 'p', hours: 70 }] }).status).toBe('on_track');
    expect(buildPaceForecast({ ...base, packages: [{ id: 'p', hours: 130 }] }).status).toBe('tight');
    expect(buildPaceForecast({ ...base, packages: [] }).status).toBe('no_plan');
  });

  describe('buildNextSteps', () => {
    const t = (id: string, extra = {}) => ({ id, name: `T ${id}`, hours: 1, ...extra });

    it('libera quem não tem predecessora aberta e lista o que bloqueia', () => {
      const steps = buildNextSteps(
        [t('a', { isConcluded: true }), t('b'), t('c'), t('d')],
        [
          { taskId: 'b', dependsOnTaskId: 'a' }, // predecessora concluída: liberada
          { taskId: 'c', dependsOnTaskId: 'b' },
          { taskId: 'd', dependsOnTaskId: 'c' },
        ],
      );
      expect(steps.ready.map((s) => s.id)).toEqual(['b']);
      expect(steps.blocked.map((s) => [s.id, s.blockedBy.map((x) => x.name)])).toEqual([
        ['c', ['T b']],
        ['d', ['T c']],
      ]);
    });

    it('ordena por onda e prioridade entre as liberadas', () => {
      const steps = buildNextSteps(
        [
          t('x', { waveNumber: 2, priority: 1 }),
          t('y', { waveNumber: 1, priority: 3 }),
          t('z', { waveNumber: 1, priority: 1 }),
        ],
        [],
      );
      expect(steps.ready.map((s) => s.id)).toEqual(['z', 'y', 'x']);
    });

    it('ciclo não trava a fila: as tarefas do ciclo ficam liberadas e o ciclo é contado', () => {
      const steps = buildNextSteps(
        [t('a'), t('b')],
        [
          { taskId: 'a', dependsOnTaskId: 'b' },
          { taskId: 'b', dependsOnTaskId: 'a' },
        ],
      );
      expect(steps.cycleEdges).toBe(2);
      expect(steps.ready).toHaveLength(2);
    });
  });
});

describe('buildPaceCurve', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = new Date('2026-11-28T12:00:00Z');
  const daysAgo = (n: number) => new Date(now.getTime() - n * DAY);

  it('acumula planejado pelo ritmo semanal e realizado pelos registros', () => {
    const curve = buildPaceCurve({
      now,
      start: daysAgo(28),
      weeklyPlanned: 5,
      totalHours: 1000,
      progress: [
        { date: daysAgo(25), hours: 2 },
        { date: daysAgo(10), hours: 3 },
        { date: daysAgo(2), hours: 1 },
      ],
      weeklyActual: 3,
    });

    expect(curve.points).toHaveLength(4);
    expect(curve.points.map((p) => p.planned)).toEqual([5, 10, 15, 20]);
    expect(curve.points.map((p) => p.actual)).toEqual([2, 2, 5, 6]);
    expect(curve.adherence).toBe(0.3); // 6 de 20
    expect(curve.recentRatio).toBe(0.6); // 3 de 5 h/semana
  });

  it('o planejado não passa do total do projeto', () => {
    const curve = buildPaceCurve({
      now,
      start: daysAgo(70),
      weeklyPlanned: 10,
      totalHours: 25,
      progress: [],
      weeklyActual: null,
    });
    expect(Math.max(...curve.points.map((p) => p.planned))).toBe(25);
    expect(curve.recentRatio).toBeNull();
  });

  it('sem início e sem registros: curva vazia', () => {
    const curve = buildPaceCurve({
      now,
      start: null,
      weeklyPlanned: 5,
      totalHours: 100,
      progress: [],
      weeklyActual: null,
    });
    expect(curve).toEqual({ points: [], adherence: null, recentRatio: null });
  });

  it('mostra no máximo as últimas semanas e começa no primeiro registro se não houver início', () => {
    const curve = buildPaceCurve({
      now,
      start: null,
      weeklyPlanned: 1,
      totalHours: 0,
      progress: [{ date: daysAgo(400), hours: 1 }],
      weeklyActual: null,
    });
    expect(curve.points).toHaveLength(PACE_CURVE_MAX_WEEKS);
    expect(curve.points[curve.points.length - 1].actual).toBe(1);
  });
});

describe('sessões registradas à mão', () => {
  it('só as manuais com pacote viram trabalho feito, limitado às horas do pacote', () => {
    const sessions = packageSessions([
      { source: 'manual', wbsNodeId: 'a', completedHours: 3 },
      { source: 'manual', wbsNodeId: 'b', completedHours: 50 },
      { source: 'manual', completedHours: 9 },
      { source: 'completion', wbsNodeId: 'a', completedHours: 9 },
    ]);
    const work = remainingWork(
      [
        { id: 'a', hours: 10 },
        { id: 'b', hours: 5 },
      ],
      [{ parentWbsNodeId: 'a', isConcluded: true, hours: 2 }],
      sessions,
    );
    expect(work).toEqual({ totalHours: 15, doneHours: 10, remainingHours: 5 });
  });
});
