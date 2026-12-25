import type { PlanContext, PlanTask } from '@src/projects/services/planning/day-plan.util';
import {
  focusDiff,
  nightCandidates,
  pickFocuses,
  type Morning,
  type NightCandidate,
  type NightPlanInput,
} from '@src/projects/services/planning/night-plan.util';

const task = (id: string, body: Partial<NightCandidate> = {}): NightCandidate => ({
  id,
  name: id,
  minutes: 60,
  score: 10,
  reasons: ['Vence hoje'],
  must: false,
  notBefore: null,
  cost: [10, 10, 10, 10],
  ...body,
});
const input = (body: Partial<NightPlanInput> = {}): NightPlanInput => ({
  date: '2026-12-25',
  seed: '2026-12-25',
  capacityMinutes: 240,
  energy: 80,
  routineCost: 0,
  windows: [
    { start: 480, end: 600, minutes: 120, fit: 'maker' },
    { start: 840, end: 1080, minutes: 240, fit: 'maker' },
  ],
  candidates: [task('a', { score: 40 }), task('b', { score: 30 }), task('c', { score: 20 }), task('d')],
  ...body,
});
const morning = (body: Partial<Morning> = {}): Morning => ({
  nowMinute: 0,
  factor: 1,
  energy: null,
  ...body,
});
const ids = (list: Array<{ id: string }>) => list.map(({ id }) => id);

describe('pickFocuses', () => {
  it('escolhe no máximo 3, do mais importante para o menos, na primeira janela em que cabem', () => {
    expect(pickFocuses(input(), morning())).toEqual([
      { id: 'a', minutes: 60, window: 0, cost: 10 },
      { id: 'b', minutes: 60, window: 0, cost: 10 },
      { id: 'c', minutes: 60, window: 1, cost: 10 },
    ]);
  });

  it('com a mesma entrada dá o mesmo plano, em qualquer ordem de leitura, e o empate muda com a semente', () => {
    const tied = Array.from({ length: 8 }, (_, i) => task(`t${i}`));
    const plan = (seed: string, candidates = tied) =>
      ids(pickFocuses(input({ seed, candidates }), morning()));
    expect(plan('x')).toEqual(plan('x', [...tied].reverse()));
    expect(new Set(['a', 'b', 'c', 'd', 'e'].map((seed) => plan(seed).join())).size).toBeGreaterThan(1);
  });

  it('a troca tira o foco e chama o próximo', () => {
    expect(ids(pickFocuses(input(), morning(), new Set(['a'])))).toEqual(['b', 'c', 'd']);
  });

  it('não passa do tempo do dia, e a tarefa grande ganha só a parte que cabe, sem janela', () => {
    const candidates = [
      task('a', { score: 40 }),
      task('grande', { score: 30, minutes: 300 }),
      task('c'),
    ];
    expect(pickFocuses(input({ candidates }), morning())).toEqual([
      { id: 'a', minutes: 60, window: 0, cost: 10 },
      { id: 'grande', minutes: 180, window: null, cost: 6 },
    ]);
  });

  it('com pouca Energia, só entra o que cabe nela ou não pode esperar', () => {
    const candidates = [
      task('pesada', { score: 40, cost: [30, 30, 30, 30] }),
      task('vence', { score: 30, must: true, cost: [30, 30, 30, 30] }),
      task('leve', { score: 20, cost: [5, 5, 5, 5] }),
    ];
    const plan = input({ candidates, energy: 60, routineCost: 10 });
    expect(ids(pickFocuses(plan, morning({ energy: 30 })))).toEqual(['vence']);
    expect(ids(pickFocuses(plan, morning({ energy: 50 })))).toEqual(['pesada', 'vence']);
    // com o jogo pausado não há Energia para comparar
    const paused = candidates.map((item) => ({ ...item, cost: null }));
    expect(pickFocuses({ ...plan, energy: null, candidates: paused }, morning())).toHaveLength(3);
  });

  it('aberto mais tarde, só usa o tempo que resta', () => {
    // das 17h às 18h sobra 1 h, e a folga de 20% deixa 48 min
    const late = pickFocuses(
      input({ candidates: [task('longa', { score: 40 }), task('curta', { minutes: 30 })] }),
      morning({ nowMinute: 1018 }),
    );
    expect(late).toEqual([{ id: 'longa', minutes: 30, window: null, cost: 5 }]);
    expect(pickFocuses(input(), morning({ nowMinute: 1100 }))).toEqual([]);
  });

  it('janela curta só recebe tarefa curta, e a preparada espera a âncora dela', () => {
    const windows = [
      { start: 480, end: 500, minutes: 20, fit: 'manager' as const },
      { start: 600, end: 720, minutes: 120, fit: 'maker' as const },
      { start: 840, end: 1080, minutes: 240, fit: 'maker' as const },
    ];
    const candidates = [task('presa', { score: 40, notBefore: 800 }), task('b')];
    expect(pickFocuses(input({ windows, candidates }), morning()).map((f) => f.window)).toEqual([2, 1]);
  });

  it('a janela de 25 min recebe uma missão de um pomodoro; a de 20, nenhuma', () => {
    const at = (minutes: number) => [
      { start: 480, end: 480 + minutes, minutes, fit: 'manager' as const },
      { start: 600, end: 720, minutes: 120, fit: 'maker' as const },
    ];
    const candidates = [task('curta', { minutes: 30 })];
    const windowOf = (minutes: number) =>
      pickFocuses(input({ windows: at(minutes), candidates }), morning())[0]?.window;
    expect(windowOf(25)).toBe(0);
    expect(windowOf(20)).toBe(1);
  });

  it('diz o que mudou entre dois planos', () => {
    const before = pickFocuses(input(), morning());
    const after = pickFocuses(input(), morning(), new Set(['b']));
    expect(focusDiff(before, after)).toEqual({ out: ['b'], in: ['d'] });
  });
});

describe('nightCandidates', () => {
  const plan = (id: string, body: Partial<PlanTask> = {}): PlanTask => ({
    id,
    name: id,
    pomodorosPlanned: 2,
    ...body,
  });
  const ctx: PlanContext = {
    today: '2026-12-25',
    tzOffsetMinutes: 0,
    capacityMinutes: 240,
    blockedBy: new Map([['bloqueada', ['Outra']]]),
  };
  const today = '2026-12-25T15:00:00.000Z';

  it('junta o Plano do dia, o que foi preparado e o que ficou de ontem', () => {
    const list = nightCandidates(
      [
        plan('hoje', { deadline: today }),
        plan('preparada'),
        plan('ontem'),
        plan('solta'),
        plan('feita', { isConcluded: true, deadline: today }),
        plan('bloqueada', { deadline: today }),
        plan('manutencao', { kind: 'upkeep', deadline: today }),
      ],
      ctx,
      new Map([['preparada', 480]]),
      new Set(['ontem', 'feita']),
    );
    expect(ids(list)).toEqual(['hoje', 'preparada', 'ontem']);
    const [hoje, preparada, ontem] = list;
    expect(hoje).toMatchObject({ must: true, notBefore: null, minutes: 60 });
    expect(preparada).toMatchObject({ must: true, notBefore: 480 });
    expect(preparada.reasons[0]).toBe('Você deixou preparada');
    expect(ontem).toMatchObject({ must: false });
    expect(ontem.reasons[0]).toBe('Ficou de ontem');
    expect(preparada.score).toBeGreaterThan(hoje.score);
  });
});
