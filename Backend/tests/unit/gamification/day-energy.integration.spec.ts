import { Types } from 'mongoose';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { TaskCompletedEvent } from '@src/shared/events';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
const NOW = new Date('2026-12-21T11:00:00.000Z');
const at = (day: number) => new Date(`2026-12-${day}T11:00:00.000Z`);
let h: GameHarness;

beforeAll(async () => {
  h = await startGameHarness();
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
});

/** Três manhãs medianas (Energia 60) antes de hoje. */
const calibrate = async () => {
  for (const day of [18, 19, 20]) {
    await h.character.dayCheckIn(U, { sleep: 'ok', disposition: 'normal' }, at(day));
  }
};
const dayOf = async (promise: Promise<any>) => (await promise).dayEnergy;

describe('Energia do dia no banco de verdade (Fase 14, Fatia 2)', () => {
  it('calibra com três manhãs e só então o dia muda de modo', async () => {
    const first = await h.character.dayCheckIn(U, { sleep: 'bad', disposition: 'low' }, at(17));
    expect(first).toMatchObject({ energy: 30, dayEnergy: { mode: 'normal', average: null, factor: 1 } });
    await h.reset();
    await calibrate();
    const view = await dayOf(h.character.dayCheckIn(U, { sleep: 'ok', disposition: 'low' }, NOW));
    expect(view).toMatchObject({ level: 42, average: 60, mode: 'survival', factor: 0.6 });
    expect(await h.dayEnergy.factorFor(U, '2026-12-21', h.settings, NOW)).toBe(0.6);
    expect(await h.dayEnergy.factorFor(U, '2026-12-22', h.settings, NOW)).toBe(1);

    expect(await dayOf(h.character.chooseDayMode(U, 'dismiss', NOW))).toMatchObject({ factor: 1 });
    await expect(h.character.chooseDayMode(U, 'accept', NOW)).rejects.toThrow('só dá para dispensar');
  });

  it('o Berserk é uma oferta; corrigir o check-in não duplica a manhã na média', async () => {
    await calibrate();
    const offer = await dayOf(h.character.dayCheckIn(U, { sleep: 'good', disposition: 'high' }, NOW));
    expect(offer).toMatchObject({ mode: 'berserk', factor: 1, rested: true });
    expect(await dayOf(h.character.chooseDayMode(U, 'accept', NOW))).toMatchObject({ factor: 1.2 });

    const fixed = await dayOf(h.character.dayCheckIn(U, { sleep: 'ok', disposition: 'normal' }, NOW));
    expect(fixed).toMatchObject({ average: 60, mode: 'normal', choice: null, rested: false });
    const tomorrow = await dayOf(h.character.snapshot(U, {}, at(22)));
    expect(tomorrow).toMatchObject({ checkedIn: false, average: 60, factor: 1 });
    await expect(h.character.chooseDayMode(U, 'accept', at(22))).rejects.toThrow('dia normal');
  });

  it('check-in que chega atrasado vale no mesmo dia, mas não passa por cima do que já foi respondido', async () => {
    const morning = '2026-12-21T09:00:00.000Z';
    const bad = { sleep: 'bad', disposition: 'low' } as const;
    const view = await dayOf(h.character.dayCheckIn(U, bad, NOW, morning));
    expect(view).toMatchObject({ checkedIn: true, level: 30 });
    const good = { sleep: 'good', disposition: 'high' } as const;
    expect(await dayOf(h.character.dayCheckIn(U, good, NOW, morning))).toMatchObject({ level: 30 });
  });

  it('conta um check-in por manhã nas missões, mesmo quando a resposta é corrigida', async () => {
    const count = () => h.ledger.count(U, { kind: 'check-in', dayKey: '2026-12-21' });
    await h.character.setManualEnergy(U, 55, NOW);
    expect(await count()).toBe(0);
    await h.character.dayCheckIn(U, { sleep: 'ok', disposition: 'low' }, NOW);
    await h.character.dayCheckIn(U, { sleep: 'ok', disposition: 'normal' }, NOW);
    expect(await count()).toBe(1);
  });

  it('check-in de um dia que passou guarda só o sono daquele dia, sem mexer na Energia de hoje', async () => {
    const input = { sleep: 'good', disposition: 'high' } as const;
    const view = await dayOf(h.character.dayCheckIn(U, input, NOW, at(20).toISOString()));
    expect(view).toMatchObject({ checkedIn: false, level: null, sleep: null });
    expect(await h.durability.sleepOn(U, '2026-12-20')).toBe('good');
  });

  it('reaproveita o toque do sono e, sem ele, pede a resposta', async () => {
    await expect(h.character.dayCheckIn(U, { disposition: 'high' }, NOW)).rejects.toThrow('sono');
    await h.durability.recordSignal(U, 'sleep', 85, 'manual', '2026-12-21');
    const view = await dayOf(h.character.dayCheckIn(U, { disposition: 'high' }, NOW));
    expect(view).toMatchObject({ level: 88, sleep: 'good' });
  });

  it('o atalho define a manhã só na primeira leitura; depois muda apenas a Energia atual', async () => {
    await calibrate();
    const first = await h.character.setManualEnergy(U, 40, NOW);
    expect(first).toMatchObject({ energy: 40, dayEnergy: { source: 'slider', mode: 'survival' } });
    const later = await h.character.setManualEnergy(U, 90, NOW);
    expect(later).toMatchObject({ energy: 90, dayEnergy: { level: 40, mode: 'survival' } });
  });

  it('jogo pausado ou desligado: sem modo e sem ajuste de capacidade', async () => {
    await calibrate();
    await h.character.dayCheckIn(U, { sleep: 'bad', disposition: 'low' }, NOW);
    h.settings.gamificationPaused = true;
    expect(await h.dayEnergy.factorFor(U, '2026-12-21', h.settings, NOW)).toBe(1);
    h.settings.gamificationEnabled = false;
    await expect(h.character.dayCheckIn(U, { sleep: 'ok', disposition: 'low' }, NOW)).rejects.toThrow(
      'desligada',
    );
  });

  it('sono bom rende mais XP e Sanidade crítica devolve menos HP na conclusão', async () => {
    const complete = async () => {
      const _id = new Types.ObjectId();
      const task = { _id, name: 'Missão', difficult: 1, pomodorosPlanned: 1 };
      await h.listener.onTaskCompleted(new TaskCompletedEvent(task, U, 0, NOW));
      return (await h.ledgerModel.findOne({ idempotencyKey: `task.completed:${String(_id)}` }).lean())!;
    };
    const plain = await complete();
    await h.durability.recordSignal(U, 'sleep', 85, 'manual', '2026-12-21');
    await h.ledger.setExtra(U, { sanity: 10 });
    const rested = await complete();
    expect(rested.modifiers).toEqual(expect.arrayContaining(['rested-xp', 'sanity-critical']));
    expect(rested.deltas.xp).toBeGreaterThan(plain.deltas.xp * 1.4);
    expect([plain.deltas.hp, rested.deltas.hp]).toEqual([3, 2]);
    const vitals = (await h.vitalsView.view(U, {}, NOW)).vitals;
    expect(vitals.find((v) => v.vital === 'hp')?.effect?.name).toBe('Mente no limite');
  });
});
