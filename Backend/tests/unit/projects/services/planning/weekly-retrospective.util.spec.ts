import {
  PaceStatus,
  ProjectPaceInput,
  buildProjectRhythm,
  buildRetrospective,
  weekDays,
} from '@src/projects/services/planning/weekly-retrospective.util';

const TODAY = '2026-12-03'; // quinta
const TZ = 180;
const at = (day: string, hour = 15) => `${day}T${String(hour).padStart(2, '0')}:00:00.000Z`;
const projects = new Map([
  ['p1', { name: 'Chinês', color: '#aa0000' }],
  ['p2', { name: 'Inglês', color: '#0000aa' }],
]);
const session = (day: string, minutes: number, extra: Record<string, unknown> = {}) => ({
  taskId: 't1',
  kind: 'focus' as const,
  actualSeconds: minutes * 60,
  completed: true,
  startedAt: at(day),
  ...extra,
});
const build = (extra: Partial<Parameters<typeof buildRetrospective>[0]> = {}) =>
  buildRetrospective({
    tasks: [],
    sessions: [],
    taskProject: new Map([['t1', 'p1']]),
    projects,
    today: TODAY,
    tzOffsetMinutes: TZ,
    ...extra,
  });

describe('weekDays', () => {
  it('sete dias terminando em hoje, na virada de mês', () => {
    expect(weekDays('2026-12-03')).toEqual([
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ]);
  });
});

describe('buildRetrospective', () => {
  it('semana vazia: tudo zerado, sem melhor dia e sem projetos', () => {
    const r = build();
    expect(r).toMatchObject({
      from: '2026-11-27',
      to: '2026-12-03',
      completedCount: 0,
      focusMinutes: 0,
      pomodoros: 0,
      interrupted: 0,
      activeDays: 0,
      bestDay: null,
      byProject: [],
    });
    expect(r.days).toHaveLength(7);
  });

  it('conta tarefas feitas por dia e por projeto; as de fora da semana não entram', () => {
    const r = build({
      tasks: [
        { id: 'a', name: 'B', projectId: 'p1', completedAt: at('2026-12-02') },
        { id: 'b', name: 'A', projectId: 'p1', completedAt: at('2026-12-02') },
        { id: 'c', name: 'C', projectId: 'p2', completedAt: at('2026-12-03') },
        { id: 'velha', name: 'Velha', projectId: 'p1', completedAt: at('2026-11-20') },
        { id: 'futura', name: 'Futura', projectId: 'p1', completedAt: at('2026-12-04') },
      ],
    });
    expect(r.completedCount).toBe(3);
    expect(r.completed.map((t) => t.name)).toEqual(['A', 'B', 'C']); // por dia e, no dia, pelo nome
    expect(r.days.find((d) => d.day === '2026-12-02')!.tasksDone).toBe(2);
    expect(r.byProject.map((p) => [p.name, p.tasksDone])).toEqual([
      ['Chinês', 2],
      ['Inglês', 1],
    ]);
  });

  it('usa o dia local do cliente: 23h locais (02h UTC do dia seguinte) ainda é o mesmo dia', () => {
    const r = build({
      tasks: [{ id: 'a', name: 'A', projectId: 'p1', completedAt: '2026-12-04T02:30:00.000Z' }],
    });
    expect(r.completed[0]!.day).toBe('2026-12-03');
  });

  it('soma foco e sprint em minutos, conta pomodoros completos e interrompidos, e ignora pausas', () => {
    const r = build({
      sessions: [
        session('2026-12-01', 25),
        session('2026-12-01', 25),
        session('2026-12-02', 10, { completed: false }),
        session('2026-12-03', 2, { kind: 'sprint' }),
        session('2026-12-03', 5, { kind: 'short-break' }),
        session('2026-11-01', 25), // fora da semana
      ],
    });
    expect(r.focusMinutes).toBe(62);
    expect(r.pomodoros).toBe(2);
    expect(r.interrupted).toBe(1);
    expect(r.activeDays).toBe(3);
    expect(r.bestDay).toEqual({ day: '2026-12-01', focusMinutes: 50 });
  });

  it('foco por projeto: pela tarefa da sessão; sem tarefa ou sem projeto cai em "Sem projeto"', () => {
    const r = build({
      sessions: [
        session('2026-12-01', 30, { taskId: 't1' }),
        session('2026-12-01', 20, { taskId: 't2' }),
        session('2026-12-02', 10, { taskId: null }),
      ],
      taskProject: new Map([
        ['t1', 'p1'],
        ['t2', 'p2'],
      ]),
    });
    expect(r.byProject.map((p) => [p.name, p.focusMinutes])).toEqual([
      ['Chinês', 30],
      ['Inglês', 20],
      ['Sem projeto', 10],
    ]);
    expect(r.byProject[0]!.color).toBe('#aa0000');
  });

  it('empate no melhor dia fica com o mais recente', () => {
    const r = build({ sessions: [session('2026-12-01', 20), session('2026-12-02', 20)] });
    expect(r.bestDay!.day).toBe('2026-12-02');
  });
});

describe('buildProjectRhythm', () => {
  const pace = (status: PaceStatus, extra: Partial<ProjectPaceInput> = {}): ProjectPaceInput => ({
    projectId: 'p1',
    name: 'Chinês',
    status,
    deadline: '2027-06-30T00:00:00.000Z',
    remainingHours: 100,
    weeklyPlanned: 10,
    weeklyActual: 6,
    requiredWeekly: 12,
    finishAtActualPace: null,
    slackWeeksActual: -2,
    currentWaveDelayDays: null,
    ...extra,
  });

  it('horas da semana contra a meta semanal', () => {
    const r = buildProjectRhythm(pace('on_track'), 300);
    expect(r.hoursThisWeek).toBe(5);
    expect(r.goalProgress).toBe(0.5);
    expect(r.advice).toBe('No prazo.');
  });

  it('sem meta semanal, não há progresso da meta', () => {
    expect(buildProjectRhythm(pace('on_track', { weeklyPlanned: 0 }), 120).goalProgress).toBeNull();
  });

  it('atrasado diz quantas horas por semana pedem para cumprir o prazo', () => {
    expect(buildProjectRhythm(pace('late'), 0).advice).toBe(
      'Atrasado: para cumprir o prazo, são 12 h por semana.',
    );
    expect(buildProjectRhythm(pace('late', { requiredWeekly: null }), 0).advice).toBe(
      'Atrasado em relação ao prazo.',
    );
  });

  it('folga curta, sem plano e no prazo sem foco têm frases próprias', () => {
    expect(buildProjectRhythm(pace('tight'), 60).advice).toBe(
      'Folga curta: manter o ritmo desta semana.',
    );
    expect(buildProjectRhythm(pace('no_plan'), 0).advice).toContain('planeje as ondas');
    expect(buildProjectRhythm(pace('on_track'), 0).advice).toContain('sem foco nesta semana');
  });

  it('onda atrasada acrescenta o aviso', () => {
    expect(buildProjectRhythm(pace('on_track', { currentWaveDelayDays: 3 }), 600).advice).toBe(
      'No prazo. A onda atual está 3 dias atrasada.',
    );
  });
});
