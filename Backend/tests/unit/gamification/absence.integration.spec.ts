// O jogo e os dias de ausência (Fase 17B, itens 22 e 23).
import { Types } from 'mongoose';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { TaskCompletedEvent } from '@src/shared/events';

jest.setTimeout(90_000);

const U = DEFAULT_GAME_USER_ID;
let h: GameHarness;

beforeAll(async () => {
  h = await startGameHarness();
});
afterAll(async () => {
  await h.stop();
});
beforeEach(() => h.reset());

const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const at = (n: number, hour = 12) => new Date(`${day(n)}T${String(hour).padStart(2, '0')}:00:00.000Z`);
const snap = (n: number): Promise<any> => h.character.snapshot(U, {}, at(n, 20));
const complete = (n: number) =>
  h.listener.onTaskCompleted(
    new TaskCompletedEvent(
      { _id: new Types.ObjectId(), difficult: 2, pomodorosPlanned: 1 },
      undefined,
      0,
      at(n, 15),
    ),
  );
const lossDays = async () =>
  (await h.ledger.standingLosses(U, day(1), day(31))).map((loss) => Number(loss.day.slice(8)));
const lateTask = (n: number) =>
  h.taskModel.create({ name: 'Atrasada', pomodorosPlanned: 1, deadline: at(n), isConcluded: false });
const span = (from: number, to: number) => ({ from: day(from), to: day(to) });

describe('vida', () => {
  it('uma tarefa vencida cobra uma vez só, por mais que demore', async () => {
    await snap(1);
    await lateTask(1);
    for (let n = 2; n <= 13; n += 1) await complete(n);
    await snap(14);
    expect(await lossDays()).toEqual([4]);
  });

  it('dez dias fora, com uma tarefa vencida, não tiram nada', async () => {
    await snap(1);
    await lateTask(4);
    await complete(1);
    await h.absences.add(U, span(2, 11), 'away');
    expect((await snap(12)).hp).toBe(100);
    // a volta (12) conta como o dia do prazo: a graça são os dias 13 e 14
    for (const n of [12, 13, 14, 15]) await complete(n);
    await snap(16);
    expect(await lossDays()).toEqual([15]);
  });

  it('dias sem abrir o app não cobram, mesmo com a ficha lida antes da visita', async () => {
    await snap(1);
    await h.ledger.setExtra(U, { lastVisitDay: day(1) });
    expect((await snap(12)).hp).toBe(100);
  });

  it('período marcado depois devolve a vida dos dias dele e dos que só perderam por causa dele', async () => {
    await snap(1);
    await complete(1);
    await snap(10);
    expect(await lossDays()).toEqual([4, 5, 6, 7, 8, 9]);
    const { hp } = await h.ledger.getState(U);
    await h.absences.add(U, span(2, 7), 'away');
    expect(await h.hp.refund(U, h.settings, span(2, 7))).toBe(100 - hp);
    expect(await lossDays()).toEqual([]);
    expect(await h.hp.refund(U, h.settings, span(2, 7))).toBe(0);
  });

  it('a perda que tinha outro motivo continua', async () => {
    await snap(1);
    await snap(12);
    await h.absences.add(U, span(8, 9), 'away');
    await h.hp.refund(U, h.settings, span(8, 9));
    // parada desde o dia 1: os dias 10 e 11 já estavam fora da graça
    expect(await lossDays()).toEqual([4, 5, 6, 7, 10, 11]);
  });

  it('a Sanidade não cai num dia de ausência', async () => {
    const today = new Date().toISOString().slice(0, 10);
    await h.absences.add(U, { from: today, to: today }, 'away');
    const origin = { source: 'app', cause: 'interruption', causeKey: 'k1' } as const;
    expect(await h.character.drainSanity(U, 10, origin)).toBe(0);
  });
});

describe('sequência', () => {
  beforeEach(() => {
    h.settings.penaltiesEnabled = false;
  });

  it('a ausência não quebra nem gasta congelamento, mesmo longa', async () => {
    await snap(1);
    await complete(1);
    await complete(2);
    await h.absences.add(U, span(3, 24), 'away');
    const back = await snap(25);
    expect(back.streak).toMatchObject({ current: 2, freezesLeft: 2 });
  });

  it('dias sem abrir o app quebram: só a ausência marcada protege', async () => {
    await snap(1);
    await complete(1);
    await h.ledger.setExtra(U, { lastVisitDay: day(1) });
    expect((await snap(8)).streak.current).toBe(0);
  });

  it('período marcado depois refaz a sequência e devolve os congelamentos gastos nele', async () => {
    await snap(1);
    for (const n of [1, 2, 3]) await complete(n);
    await complete(10);
    const broken = await snap(11);
    expect(broken.streak).toMatchObject({ current: 1, freezesLeft: 0 });

    await h.absences.add(U, span(4, 9), 'away');
    expect(await h.consistency.restoreStreak(U, span(4, 9))).toBe(4);
    expect((await snap(11)).streak).toMatchObject({ current: 4, best: 4, freezesLeft: 2 });
    // de novo não muda nada
    expect(await h.consistency.restoreStreak(U, span(4, 9))).toBeNull();
  });

  it('não emenda por cima de um dia perdido fora do período', async () => {
    h.settings.streakFreezesPerMonth = 0;
    await snap(1);
    await complete(1);
    await complete(2);
    await complete(9);
    await snap(10);
    await h.absences.add(U, span(3, 7), 'away');
    expect(await h.consistency.restoreStreak(U, span(3, 7))).toBeNull();
    expect((await snap(10)).streak.current).toBe(1);
  });
});
