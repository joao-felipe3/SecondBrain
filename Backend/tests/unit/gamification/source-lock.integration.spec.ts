import 'reflect-metadata';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import type { CreateRewardDto } from '@src/gamification/dto/reward.dto';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
/** Quarta, 9/12/2026, no fuso do Brasil. */
const at = (time: string, day = 9) =>
  new Date(`2026-12-${String(day).padStart(2, '0')}T${time}:00-03:00`);
const NOW = at('10:00');
const MANGA: CreateRewardDto = {
  name: 'Mangá',
  price: 15,
  minutes: 30,
  sources: [{ matchType: 'domain', pattern: 'manga.com' }],
};
let h: GameHarness;

beforeAll(async () => {
  h = await startGameHarness();
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
  await h.ledger.getState(U);
  await h.stateModel.updateOne({ userId: U }, { $set: { tzOffsetMinutes: 180 } });
  h.routineBlocks = [
    {
      id: 'w',
      name: 'Trabalho',
      kind: 'work',
      daysOfWeek: [1, 2, 3, 4, 5],
      startMinute: 540,
      durationMinutes: 480,
    },
  ];
});

const giveCoins = (coins: number) =>
  h.ledger.record({
    userId: U,
    kind: 'adjustment',
    deltas: { coins },
    idempotencyKey: `gift:${Math.random()}`,
    dayKey: '2026-12-09',
    occurredAt: NOW,
  });
const coins = async () => (await h.ledger.getState(U)).coins;
const turnOn = (now = NOW) => h.lock.update(U, { enabled: true, confirmed: true }, now);
const setup = async (over: Partial<CreateRewardDto> = {}) => {
  const reward = await h.rewards.create(U, { ...MANGA, ...over }, NOW);
  await turnOn();
  return reward;
};
const buy = async (id: string, now = NOW) => {
  await giveCoins(100);
  await h.rewards.redeem(U, id, now);
  return (await h.passes.overview(U, now)).passes.at(-1)!;
};

describe('ligar a trava (RF5, RF10, RF20)', () => {
  it('vem desligada e só liga com confirmação e com o que trancar', async () => {
    expect(await h.lock.state(U, NOW)).toMatchObject({ enabled: false, current: null, windows: [] });
    await expect(h.lock.update(U, { enabled: true, confirmed: true }, NOW)).rejects.toThrow(
      'Crie primeiro',
    );
    await h.rewards.create(U, MANGA, NOW);
    await expect(h.lock.update(U, { enabled: true }, NOW)).rejects.toThrow('Confirme');
    const state = await turnOn();
    expect(state.current).toMatchObject({ day: '2026-12-09', endsAt: at('22:00').getTime() });
    expect(state.sources).toMatchObject([{ matchType: 'domain', pattern: 'manga.com' }]);
  });

  it('vence em 30 dias sem renovação, e renovar vale na hora', async () => {
    await setup();
    const later = new Date(NOW.getTime() + 30 * 86_400_000);
    expect(await h.lock.state(U, later)).toMatchObject({ enabled: true, expired: true, windows: [] });
    expect((await turnOn(later)).expired).toBe(false);
  });

  it('para com a gamificação pausada', async () => {
    await setup();
    h.settings.gamificationPaused = true;
    expect((await h.lock.state(U, NOW)).windows).toEqual([]);
  });

  it('abre depois do ritual, mas não antes do fim do trabalho', async () => {
    await setup();
    h.closings = new Map([['2026-12-09', at('18:00')]]);
    expect((await h.lock.state(U, at('17:30'))).current).not.toBeNull();
    expect((await h.lock.state(U, at('18:01'))).current).toBeNull();
  });
});

describe('afrouxar só vale amanhã (RF9)', () => {
  it('desligar e aumentar o limite esperam; diminuir vale na hora', async () => {
    await setup();
    const state = await h.lock.update(U, { enabled: false, dailyLimitMinutes: 120 }, NOW);
    expect(state).toMatchObject({
      enabled: true,
      dailyLimitMinutes: 60,
      pending: { fromDay: '2026-12-10', enabled: false, dailyLimitMinutes: 120 },
    });
    expect(state.current).not.toBeNull();
    const tomorrow = await h.lock.state(U, at('10:00', 10));
    expect(tomorrow).toMatchObject({ enabled: false, dailyLimitMinutes: 120, pending: null });
    expect((await h.lock.update(U, { dailyLimitMinutes: 30 }, NOW)).dailyLimitMinutes).toBe(30);
  });

  it('desistir de desligar tira a espera', async () => {
    await setup();
    await h.lock.update(U, { enabled: false }, NOW);
    expect((await turnOn()).pending).toBeNull();
  });

  it('baixar o preço ou apagar a recompensa espera; subir o preço vale na hora', async () => {
    const reward = await setup();
    const cheap = await h.rewards.update(U, reward.id, { price: 1 }, NOW);
    expect(cheap).toMatchObject({ price: 15, pending: { fromDay: '2026-12-10', price: 1 } });
    expect((await h.rewards.list(U, at('10:00', 10)))[0]).toMatchObject({ price: 1, pending: null });

    expect(await h.rewards.update(U, reward.id, { price: 40 }, NOW)).toMatchObject({
      price: 40,
      pending: null,
    });
    expect(await h.rewards.remove(U, reward.id, NOW)).toEqual({ deleted: false, fromDay: '2026-12-10' });
    expect(await h.rewards.list(U, NOW)).toHaveLength(1);
    expect(await h.rewards.list(U, at('00:01', 10))).toEqual([]);
  });

  it('com a trava desligada, tudo vale na hora', async () => {
    const reward = await h.rewards.create(U, MANGA, NOW);
    expect(await h.rewards.update(U, reward.id, { price: 1 }, NOW)).toMatchObject({
      price: 1,
      pending: null,
    });
    expect(await h.rewards.remove(U, reward.id, NOW)).toEqual({ deleted: true });
  });

  it('uma segunda recompensa barata para a mesma fonte só pode ser resgatada amanhã', async () => {
    await setup();
    const shortcut = await h.rewards.create(U, { ...MANGA, price: 1 }, NOW);
    expect(shortcut.availableFrom).toBe('2026-12-10');
    await giveCoins(10);
    await expect(h.rewards.redeem(U, shortcut.id, NOW)).rejects.toThrow('a partir de amanhã');
    expect(await coins()).toBe(10);
  });
});

describe('do resgate ao fim do tempo (RF11 a RF17)', () => {
  it('resgatar guarda o passe parado, e começar faz o tempo correr', async () => {
    const reward = await setup();
    const pass = await buy(reward.id);
    expect(pass).toMatchObject({
      name: 'Mangá',
      remainingMs: 1_800_000,
      runningUntil: null,
      started: false,
    });
    expect((await h.passes.overview(U, at('10:00', 20))).passes).toHaveLength(1);

    const { passes, usedMinutes } = await h.passes.start(U, pass.id, NOW);
    expect(passes[0].runningUntil).toBe(at('10:30').getTime());
    expect(usedMinutes).toBe(30);
    expect((await h.passes.overview(U, at('10:31'))).passes).toEqual([]);
  });

  it('o mesmo clique repetido cobra uma vez e deixa um passe só', async () => {
    const reward = await setup();
    await giveCoins(20);
    await h.rewards.redeem(U, reward.id, NOW, 'clique-0001');
    await h.rewards.redeem(U, reward.id, at('10:01'), 'clique-0001');
    expect(await coins()).toBe(5);
    expect(await h.passModel.countDocuments()).toBe(1);
  });

  it('recompensa fora da tela continua sem passe', async () => {
    const coffee = await h.rewards.create(U, { name: 'Café', price: 5 }, NOW);
    await giveCoins(5);
    await h.rewards.redeem(U, coffee.id, NOW);
    expect(await h.passModel.countDocuments()).toBe(0);
  });

  it('com fontes, a duração é obrigatória e precisa caber num dia', async () => {
    await expect(h.rewards.create(U, { ...MANGA, minutes: undefined }, NOW)).rejects.toThrow('minutos');
    const long = await h.rewards.create(U, { ...MANGA, minutes: 90 }, NOW);
    await giveCoins(50);
    await expect(h.rewards.redeem(U, long.id, NOW)).rejects.toThrow('limite por dia é 60');
    expect(await coins()).toBe(50);
  });

  it('o foco para o relógio, e o que falta vale só no mesmo dia', async () => {
    const reward = await setup();
    const pass = await buy(reward.id);
    await h.passes.start(U, pass.id, NOW);
    await h.passes.hold(U, at('10:10'));
    const held = (await h.passes.overview(U, at('15:00'))).passes[0];
    expect(held).toMatchObject({ remainingMs: 1_200_000, runningUntil: null, started: true });
    const again = await h.passes.start(U, pass.id, at('15:00'));
    expect(again.passes[0].runningUntil).toBe(at('15:20').getTime());
    expect(again.usedMinutes).toBe(30);
    await h.passes.hold(U, at('15:05'));
    expect((await h.passes.overview(U, at('10:00', 10))).passes).toEqual([]);
  });

  it('um passe por vez, e o limite do dia deixa o resto guardado', async () => {
    const reward = await setup();
    const passes = [
      await buy(reward.id),
      await buy(reward.id, at('10:01')),
      await buy(reward.id, at('10:02')),
    ];
    await h.passes.start(U, passes[0].id, at('11:00'));
    await expect(h.passes.start(U, passes[1].id, at('11:10'))).rejects.toThrow('Já há um passe');
    await h.passes.start(U, passes[1].id, at('11:31'));
    await expect(h.passes.start(U, passes[2].id, at('12:30'))).rejects.toThrow('sobram 0');
    await h.passes.start(U, passes[2].id, at('10:00', 10));
  });

  it('dois cliques em "Começar" ao mesmo tempo não abrem dois', async () => {
    const reward = await setup();
    const [a, b] = [await buy(reward.id), await buy(reward.id, at('10:01'))];
    const results = await Promise.allSettled([a, b].map((p) => h.passes.start(U, p.id, at('11:00'))));
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('com as fontes abertas, o passe não é gasto à toa', async () => {
    const pass = await buy((await setup()).id);
    await expect(h.passes.start(U, pass.id, at('22:30'))).rejects.toThrow('abertas agora');
  });

  it('um passe grátis por dia, sem moedas e fora do limite pago', async () => {
    const reward = await setup();
    const { passes, usedMinutes, freeAvailable } = await h.passes.startFree(U, reward.id, NOW);
    expect(passes[0]).toMatchObject({ kind: 'free', minutes: 10, runningUntil: at('10:10').getTime() });
    expect({ usedMinutes, freeAvailable }).toEqual({ usedMinutes: 0, freeAvailable: false });
    await expect(h.passes.startFree(U, reward.id, at('11:00'))).rejects.toThrow('Amanhã tem outro');
    await h.passes.startFree(U, reward.id, at('11:00', 10));
    expect(await h.passes.totalsSince(U, '2026-12-07', at('12:00', 10))).toEqual({
      minutes: 20,
      free: 2,
    });
  });
});

describe('sair da trava (RF8, RF10)', () => {
  it('a emergência abre o dia inteiro, vale na hora em que foi apertada e não cobra nada', async () => {
    await setup();
    await giveCoins(7);
    // sem rede às 10h, o aviso chegou às 14h
    expect(
      await h.lock.release(U, { kind: 'emergency', reason: 'Consulta', at: NOW }, at('14:00')),
    ).toBe(true);
    expect(await h.lock.release(U, { kind: 'emergency', at: NOW }, at('14:01'))).toBe(false);
    expect(await h.lock.state(U, at('14:02'))).toMatchObject({ current: null, released: 'emergency' });
    expect((await h.lock.state(U, at('10:00', 10))).current).not.toBeNull();
    expect(await h.lock.releasesSince(U, '2026-12-09')).toMatchObject([{ at: NOW, reason: 'Consulta' }]);
    expect(await coins()).toBe(7);
  });

  it('a folga só aparece com Energia ou Sanidade críticas', async () => {
    await setup();
    await expect(h.lock.release(U, { kind: 'wellbeing' }, NOW)).rejects.toThrow('críticas');
    await h.ledger.setExtra(U, { sanity: 10 });
    expect((await h.lock.state(U, NOW)).canRest).toBe(true);
    expect(await h.lock.release(U, { kind: 'wellbeing' }, NOW)).toBe(true);
    expect((await h.lock.state(U, at('10:01'))).current).toBeNull();
  });
});
