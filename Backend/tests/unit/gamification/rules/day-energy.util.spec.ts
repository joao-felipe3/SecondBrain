import { activeModifiers } from '@src/gamification/rules/active-modifiers';
import {
  capacityFactor,
  checkinEnergy,
  dayMode,
  recentAverage,
  sleepAnswerOf,
} from '@src/gamification/rules/day-energy.util';
import { applyModifiers } from '@src/gamification/rules/reward-modifiers';

const morning = (day: string, level: number) => ({ day, level });

describe('Energia do dia: regras puras (Fase 14)', () => {
  it('pesa 40% o sono e 60% a disposição', () => {
    expect(checkinEnergy('ok', 'high').level).toBe(78);
    expect(checkinEnergy('bad', 'normal').level).toBe(48);
    expect(checkinEnergy('ok', 'low').level).toBe(42);
  });

  it('Durabilidade alta sobe o teto e a baixa não tira nada', () => {
    expect(checkinEnergy('good', 'high', 80)).toEqual({ level: 98, durabilityBonus: 10 });
    expect(checkinEnergy('good', 'high', 79)).toEqual({ level: 88, durabilityBonus: 0 });
    expect(checkinEnergy('good', 'high', 5).level).toBe(88);
  });

  it('a nota do sono volta a ser resposta', () => {
    expect([85, 84, 60, 59].map(sleepAnswerOf)).toEqual(['good', 'ok', 'ok', 'bad']);
  });

  it('a média usa as 7 últimas manhãs antes de hoje e pede ao menos 3', () => {
    const two = [morning('2026-12-19', 60), morning('2026-12-20', 60)];
    expect(recentAverage([...two, morning('2026-12-21', 0)], '2026-12-21')).toBeNull();
    expect(recentAverage([morning('2026-12-18', 90), ...two], '2026-12-21')).toBe(70);
    const eight = Array.from({ length: 8 }, (_, i) => morning(`2026-12-1${i}`, i === 0 ? 0 : 70));
    expect(recentAverage(eight, '2026-12-21')).toBe(70);
    // uma pausa longa recomeça a calibração
    expect(recentAverage(eight, '2027-03-01')).toBeNull();
  });

  it('o modo muda na margem exata e respeita os limiares configurados', () => {
    expect([75, 74, 46, 45].map((level) => dayMode(level, 60))).toEqual([
      'berserk',
      'normal',
      'normal',
      'survival',
    ]);
    expect(dayMode(70, 60, { dayBerserkMargin: 10 })).toBe('berserk');
    expect(dayMode(45, 60, { daySurvivalMargin: 20 })).toBe('normal');
    expect(dayMode(20, 60, { dayModesEnabled: false })).toBe('normal');
  });

  it('média baixa: o piso ainda pede Survival e melhorar um pouco não vira Berserk', () => {
    expect(dayMode(35, 30)).toBe('survival');
    expect(dayMode(55, 30)).toBe('normal');
    expect(dayMode(10, null)).toBe('normal');
  });

  it('o Survival vale sozinho; o Berserk só depois do aceite', () => {
    expect(capacityFactor('survival', null)).toBe(0.6);
    expect(capacityFactor('survival', 'dismiss')).toBe(1);
    expect(capacityFactor('berserk', null)).toBe(1);
    expect(capacityFactor('berserk', 'accept')).toBe(1.2);
    expect(capacityFactor('normal', 'accept')).toBe(1);
  });
});

describe('Modificadores da Fase 14', () => {
  const reward = { xp: 100, coins: 20, hp: 3, explanation: [] };
  const ctx = {
    source: 'task-completed' as const,
    dayKey: '2026-12-21',
    seed: 's',
    facts: { difficulty: 1, taskKind: 'quest' },
  };
  const run = (settings: object, state: object, over: object = {}) =>
    applyModifiers(
      reward,
      { ...ctx, ...over },
      activeModifiers({ deepFocusBonus: 0, ...settings }, state),
    ).reward;

  it('dormir bem rende 1,5x de XP, sem mexer nas moedas; desligado, nada muda', () => {
    const base = run({}, {});
    expect(run({}, { sleptWell: true })).toMatchObject({
      xp: Math.round(base.xp * 1.5),
      coins: base.coins,
    });
    expect(run({ restedXpEnabled: false }, { sleptWell: true }).xp).toBe(base.xp);
  });

  it('Sanidade crítica: a tarefa devolve 2 de HP, só abaixo do corte', () => {
    expect(run({}, { sanity: 24 }).hp).toBe(2);
    expect(run({}, { sanity: 25 }).hp).toBe(3);
  });

  it('respeita Modo Gentil, penalidades desligadas e a chave das interações', () => {
    for (const off of [
      { gentleMode: true },
      { penaltiesEnabled: false },
      { vitalInteractionsEnabled: false },
    ]) {
      expect(run(off, { sanity: 5 }).hp).toBe(3);
    }
  });

  it('com a armadura avariada vale só a pior penalidade', () => {
    const facts = { difficulty: 5, taskKind: 'quest' };
    const settings = { durabilityEnabled: true };
    const broken = run(settings, { durability: 10 }, { facts });
    expect(run(settings, { durability: 10, sanity: 5 }, { facts })).toEqual(broken);
    expect(broken.hp).toBe(3);
  });

  it('nunca aumenta nem cria perda de HP', () => {
    const loss = applyModifiers(
      { xp: 0, coins: 0, hp: -5, explanation: [] },
      { ...ctx, source: 'hp-change' },
      activeModifiers({}, { sanity: 5 }),
    );
    expect(loss.reward.hp).toBe(-5);
  });
});
