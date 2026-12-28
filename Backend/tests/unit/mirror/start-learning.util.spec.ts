// O que ajuda quando você trava (Fase 16, itens 15, 16, 19 e 20).
import type { Way } from '@src/mirror/rules/debrief.util';
import {
  beatsFixed,
  isIgnored,
  leaderOf,
  orderWays,
  pickWay,
  rewardOf,
  signalCounts,
  startSituation,
  type StartAnswer,
  type StartSituation,
} from '@src/mirror/rules/start-learning.util';
import { DEFAULT_LEARNING_REWARD, normalizeLearningReward } from '@src/settings/learning-reward';

const NOW = new Date('2026-12-24T12:00:00Z');
const WAYS: Way[] = ['tiny-step', 'preview', 'woop'];
const some = (
  way: Way,
  helped: number,
  not: number,
  { days = 1, situation = 'usual' }: { days?: number; situation?: StartSituation } = {},
): StartAnswer[] =>
  Array.from({ length: helped + not }, (_, i) => ({
    way,
    helped: i < helped,
    situation,
    at: new Date(NOW.getTime() - days * 86_400_000),
  }));
const base = { ways: WAYS, tried: [] as Way[], situation: 'usual' as StartSituation, now: NOW };
/** Quantas vezes cada jeito é destacado, em 300 tarefas diferentes. */
const shares = (answers: StartAnswer[], extra: Partial<typeof base> = {}) => {
  const count = new Map<Way, number>(WAYS.map((way) => [way, 0]));
  for (let i = 0; i < 300; i += 1) {
    const pick = pickWay({ ...base, ...extra, answers, seed: `t${i}:2:0` });
    if (pick) count.set(pick.way, count.get(pick.way)! + 1);
  }
  return Object.fromEntries([...count].map(([way, n]) => [way, n / 300]));
};

describe('qual jeito destacar', () => {
  it('sem respostas, testa os três por igual; a mesma tarefa mostra sempre o mesmo', () => {
    for (const share of Object.values(shares([]))) expect(share).toBeGreaterThan(0.25);
    const one = () => pickWay({ ...base, answers: [], seed: 'abc:2:0' });
    expect(one()).toEqual(one());
    expect(one()?.reason).toBe('trying');
  });

  it('destaca quase sempre o que mais ajudou, sem abandonar o pouco conhecido', () => {
    const { preview, woop } = shares([...some('tiny-step', 2, 8), ...some('preview', 9, 1)]);
    expect(preview).toBeGreaterThan(0.7);
    expect(woop).toBeGreaterThan(0.02);
  });

  it('o que não ajudou desta vez sai do destaque e vai para o fim; com um só, não há o que escolher', () => {
    const answers = some('preview', 9, 1);
    expect(shares(answers, { tried: ['preview'] }).preview).toBe(0);
    const pick = { way: 'woop', reason: 'trying' } as const;
    expect(orderWays(WAYS, ['tiny-step'], pick)).toEqual(['woop', 'preview', 'tiny-step']);
    expect(orderWays(WAYS, [], null)).toEqual(WAYS);
    expect(pickWay({ ...base, answers, tried: ['preview', 'woop'], seed: 'x' })).toBeNull();
  });

  it('o recente pesa mais do que o antigo', () => {
    const changed = [
      ...some('preview', 8, 0, { days: 170 }),
      ...some('preview', 0, 5),
      ...some('woop', 5, 0),
    ];
    const { preview, woop } = shares(changed);
    expect(woop).toBeGreaterThan(preview + 0.4);
  });

  it('a situação muda o destaque quando as respostas mostram diferença', () => {
    const answers = [
      ...some('preview', 8, 1, { situation: 'tired' }),
      ...some('woop', 1, 8, { situation: 'tired' }),
      ...some('preview', 1, 8),
      ...some('woop', 8, 1),
    ];
    expect(shares(answers, { situation: 'tired' }).preview).toBeGreaterThan(0.6);
    expect(shares(answers).woop).toBeGreaterThan(0.6);
  });

  it('lê a situação: sem energia, tarefa vaga ou o de sempre', () => {
    const clear = { checklist: [{ item: 'Abrir' }] };
    expect(startSituation({}, 20)).toBe('tired');
    expect(startSituation({}, null)).toBe('vague');
    expect(startSituation(clear, 80)).toBe('usual');
  });
});

describe('o que dá para afirmar', () => {
  it('nada com poucas respostas, com jeitos parecidos ou quando nenhum ajuda', () => {
    expect(leaderOf(some('preview', 7, 0), WAYS, NOW)).toBeNull();
    expect(leaderOf([...some('preview', 6, 3), ...some('woop', 5, 3)], WAYS, NOW)).toBeNull();
    expect(leaderOf([...some('preview', 4, 6), ...some('woop', 0, 9)], WAYS, NOW)).toBeNull();
  });

  it('com vantagem clara, diz qual é, e o destaque dele leva o motivo', () => {
    const answers = [...some('preview', 9, 1), ...some('tiny-step', 2, 6), ...some('woop', 1, 4)];
    expect(leaderOf(answers, WAYS, NOW)).toBe('preview');
    const picks = Array.from({ length: 20 }, (_, i) => pickWay({ ...base, answers, seed: `s${i}` }));
    expect(picks.find((pick) => pick?.way === 'preview')?.reason).toBe('helped');
    // jeito desligado nas configurações não conta
    expect(leaderOf(answers, ['tiny-step', 'woop'], NOW)).toBeNull();
  });

  it('se não supera a ordem fixa depois de 20 respostas, para de destacar', () => {
    const same = WAYS.flatMap((way) => some(way, 4, 3));
    expect(beatsFixed(same.slice(0, 19), WAYS, NOW)).toBe(true);
    expect(beatsFixed(same, WAYS, NOW)).toBe(false);
    expect(pickWay({ ...base, answers: same, seed: 'x' })).toBeNull();
    const better = [...some('tiny-step', 2, 8), ...some('preview', 9, 2)];
    expect(beatsFixed(better, WAYS, NOW)).toBe(true);
  });
});

describe('função de recompensa configurável com feature flags (Fase 16, item 16)', () => {
  const row = (way: Way, extra: Partial<StartAnswer> = {}): StartAnswer => ({
    way,
    helped: null,
    situation: 'usual',
    at: new Date(NOW.getTime() - 2 * 3_600_000),
    ...extra,
  });

  it('no padrão conservador, sinais comportamentais não alteram a nota até ligar a flag', () => {
    const completed = row('preview', { completedSameDay: true });
    const postponed = row('tiny-step', { postponedAgain: true });
    const dismissed = row('woop', { dismissed: true });
    expect(rewardOf(completed, DEFAULT_LEARNING_REWARD, NOW)).toEqual({ success: 0, failure: 0 });
    expect(rewardOf(postponed, DEFAULT_LEARNING_REWARD, NOW)).toEqual({ success: 0, failure: 0 });
    expect(rewardOf(dismissed, DEFAULT_LEARNING_REWARD, NOW)).toEqual({ success: 0, failure: 0 });
  });

  it('com flags ligadas, concluir no dia reforça e adiar/ignorar reduzem a chance', () => {
    const config = normalizeLearningReward({
      explicitFeedback: { enabled: true, weight: 100 },
      completedSameDay: { enabled: true, weight: 120 },
      postponedAgain: { enabled: true, weight: 80 },
      ignoredSuggestion: { enabled: true, weight: 40 },
    });
    // explícito + conclusão no dia é limitado ao teto de 2.0 por evento
    expect(rewardOf(row('preview', { helped: true, completedSameDay: true }), config, NOW)).toEqual({
      success: 2,
      failure: 0,
    });
    // sem resposta explícita, concluir no dia ainda conta
    expect(rewardOf(row('preview', { completedSameDay: true }), config, NOW)).toEqual({
      success: 1.2,
      failure: 0,
    });
    // adiar de novo penaliza
    expect(rewardOf(row('tiny-step', { postponedAgain: true }), config, NOW)).toEqual({
      success: 0,
      failure: 0.8,
    });
    // dispensar ou deixar sem resposta/ação por 24 h conta como ignorado; recente (< 24 h) não
    const stale = row('woop', { at: new Date(NOW.getTime() - 26 * 3_600_000) });
    const fresh = row('woop', { at: new Date(NOW.getTime() - 2 * 3_600_000) });
    expect(isIgnored(stale, NOW)).toBe(true);
    expect(isIgnored(fresh, NOW)).toBe(false);
    expect(rewardOf(stale, config, NOW)).toEqual({ success: 0, failure: 0.4 });
    expect(rewardOf(fresh, config, NOW)).toEqual({ success: 0, failure: 0 });

    // sinais comportamentais sozinhos já diferenciam o melhor jeito quando as flags estão ligadas
    const behavioralOnly = [
      ...Array.from({ length: 8 }, () => row('preview', { completedSameDay: true })),
      ...Array.from({ length: 8 }, () => row('tiny-step', { postponedAgain: true })),
      ...Array.from({ length: 6 }, () => row('woop', { dismissed: true })),
    ];
    expect(leaderOf(behavioralOnly, WAYS, NOW, DEFAULT_LEARNING_REWARD)).toBeNull();
    expect(leaderOf(behavioralOnly, WAYS, NOW, config)).toBe('preview');
    expect(signalCounts(behavioralOnly, WAYS, NOW)).toEqual({
      explicitFeedback: 0,
      completedSameDay: 8,
      postponedAgain: 8,
      ignoredSuggestion: 6,
    });
  });

  it('com todas as flags desligadas, não afirma líder e volta para a ordem fixa', () => {
    const allOff = normalizeLearningReward({
      explicitFeedback: { enabled: false, weight: 100 },
      completedSameDay: { enabled: false, weight: 80 },
      postponedAgain: { enabled: false, weight: 60 },
      ignoredSuggestion: { enabled: false, weight: 30 },
    });
    const answers = [...some('preview', 9, 1), ...some('tiny-step', 1, 7)];
    expect(leaderOf(answers, WAYS, NOW, allOff)).toBeNull();
    expect(beatsFixed(answers, WAYS, NOW, allOff)).toBe(false);
    expect(pickWay({ ...base, answers, seed: 'x', rewardConfig: allOff })).toBeNull();
  });
});
