import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { PomodoroSessionLoggedEvent } from '@src/shared/events';
import { VitalAlertsListener } from '@src/vital-alerts/vital-alerts.listener';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
let h: GameHarness;
let start: number;

beforeAll(async () => {
  h = await startGameHarness();
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
  // a regra ignora sessão antiga: os horários partem de agora
  start = Date.now() - 5 * 3_600_000;
});

const at = (minute: number) => new Date(start + minute * 60_000);

/** Grava a sessão e avisa a gamificação, como o serviço do pomodoro faz. */
const focus = async (from: number, to: number, kind: 'focus' | 'maker' = 'focus') => {
  const session = {
    taskId: 't1',
    kind,
    plannedSeconds: (to - from) * 60,
    actualSeconds: (to - from) * 60,
    completed: true,
    startedAt: at(from),
    endedAt: at(to),
  };
  const saved = await h.sessionModel.create({ userId: U, ...session });
  const event = new PomodoroSessionLoggedEvent(U, { id: String(saved._id), ...session });
  await h.listener.onSessionLogged(event);
  return event;
};
const sanity = async () => (await h.ledger.getState(U)).extra?.sanity;
const causes = async () =>
  (await h.vitalLog.history(U, 'sanity', new Date(0))).events.map((e) => [e.cause, e.delta]);

describe('Foco longo sem pausa (Fase 14, item 13)', () => {
  beforeEach(() => h.ledger.setExtra(U, { sanity: 80 }));

  it('cobra uma vez por etapa, mesmo com o evento repetido', async () => {
    await focus(0, 60);
    expect(await sanity()).toBe(82);
    const event = await focus(61, 101);
    expect(await sanity()).toBe(79);
    await h.pressure.onFocusLogged(U, event.session);
    expect(await sanity()).toBe(79);
    // 125 min: segunda etapa
    await focus(102, 127);
    expect((await causes()).filter(([cause]) => cause === 'long-focus')).toEqual([
      ['long-focus', -5],
      ['long-focus', -5],
    ]);
  });

  it('com pausa no meio, ou no limite exato, não cobra', async () => {
    await focus(0, 60);
    await focus(65, 125);
    await focus(140, 230, 'maker');
    expect(await sanity()).toBe(86);
  });

  it('Modo Gentil, penalidades desligadas, jogo pausado e sessão antiga não cobram', async () => {
    const event = await focus(0, 60);
    const long = { ...event.session, startedAt: at(61), endedAt: at(181), actualSeconds: 7200 };
    await h.sessionModel.create({ userId: U, ...long });
    for (const off of [
      { gentleMode: true },
      { penaltiesEnabled: false },
      { gamificationPaused: true },
    ]) {
      const before = { ...h.settings };
      Object.assign(h.settings, off);
      expect(await h.pressure.onFocusLogged(U, long)).toBe(0);
      h.settings = before;
    }
    const muchLater = new Date(Date.now() + 24 * 3_600_000);
    expect(await h.pressure.onFocusLogged(U, long, muchLater)).toBe(0);
    expect(await h.pressure.onFocusLogged(U, long)).toBe(15);
  });
});

describe('Check-in de estresse (Fase 14, item 13)', () => {
  const NOON = new Date('2026-12-21T12:00:00Z');
  const EVENING = new Date('2026-12-21T19:00:00Z');

  it('pressão alta pesa, calma ajuda, e cada período aceita uma resposta', async () => {
    await h.ledger.setExtra(U, { sanity: 80 });
    const high = await h.pressure.stressCheckIn(U, 'high', NOON);
    expect(high).toMatchObject({ sanity: 70, stress: { level: 'high', nextHour: 18 } });
    await expect(h.pressure.stressCheckIn(U, 'calm', NOON)).rejects.toThrow('às 18h');
    expect(await h.pressure.stressCheckIn(U, 'calm', EVENING)).toMatchObject({ sanity: 75 });
  });

  it('no Modo Gentil guarda a resposta sem tirar Sanidade', async () => {
    h.settings.gentleMode = true;
    const snap = await h.pressure.stressCheckIn(U, 'high', NOON);
    expect(snap).toMatchObject({ sanity: 100, stress: { level: 'high' } });
    expect((await h.character.snapshot(U, {}, EVENING)).stress).toBeNull();
  });

  it('o painel conta prazos, interrupções e estresse sem cobrar nada', async () => {
    await h.character.drainSanity(U, 15, { source: 'app', cause: 'deadline', causeKey: 'd1' });
    await h.character.drainSanity(U, 8, { source: 'app', cause: 'interruption', causeKey: 'i1' });
    await h.pressure.stressCheckIn(U, 'high', new Date());
    const view = await h.vitalsView.view(U);
    expect(view.pressure).toEqual([
      { cause: 'deadline', count: 1, delta: -15, label: 'Prazo em fúria' },
      { cause: 'stress', count: 1, delta: -10, label: 'Check-in de estresse' },
      { cause: 'interruption', count: 1, delta: -8, label: 'Foco interrompido' },
    ]);
    expect(await sanity()).toBe(67);
  });
});

describe('Aviso leve de vital crítico (Fase 14, item 7)', () => {
  const createIntervention = jest.fn(async () => ({}));
  const isActive = jest.fn(async () => false);
  let alerts: VitalAlertsListener;

  beforeEach(() => {
    createIntervention.mockClear();
    isActive.mockResolvedValue(false);
    alerts = new VitalAlertsListener(
      h.character,
      h.ledger,
      { createIntervention } as never,
      { isActive } as never,
    );
    // o emissor do teste é simulado: entrega só o que o aviso ouve
    h.emitter.emit.mockImplementation((name: string, event: never) => {
      if (name === 'vital.changed') pending.push(alerts.onVitalChanged(event));
      if (name === 'game.reward_granted') pending.push(alerts.onHpLost(event));
    });
  });
  const pending: Promise<void>[] = [];
  const settle = () => Promise.all(pending.splice(0));
  const drop = async (key: string, amount: number) => {
    await h.character.drainSanity(U, amount, { source: 'app', cause: 'deadline', causeKey: key });
    await settle();
  };

  it('avisa ao cruzar o limiar, uma vez por dia', async () => {
    await drop('a', 75);
    expect(createIntervention).not.toHaveBeenCalled();
    await drop('b', 1);
    expect(createIntervention).toHaveBeenCalledWith(
      expect.objectContaining({ userId: U, origin: 'vitals', triggerType: 'vital-critical' }),
    );
    await h.character.restoreSanity(U, 20, { source: 'app', cause: 'potion' });
    await drop('c', 30);
    expect(createIntervention).toHaveBeenCalledTimes(1);
    // outro vital tem o seu próprio aviso
    await h.character.setManualEnergy(U, 0);
    await settle();
    expect(createIntervention).toHaveBeenCalledTimes(2);
  });

  it('com um contrato de foco valendo, sugere voltar ao modo Guardião', async () => {
    await drop('a', 80);
    expect(createIntervention).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: expect.not.stringContaining('modo Guardião') }),
    );
    isActive.mockResolvedValue(true);
    await h.character.setManualEnergy(U, 0);
    await settle();
    const [[last]] = createIntervention.mock.calls.slice(-1) as unknown as [[{ message: string }]];
    expect(last.message).toContain('voltar ao modo Guardião');
    // o motor corta a mensagem em 240 letras
    expect(last.message.length).toBeLessThanOrEqual(240);
  });

  it('o HP avisa pelo livro-razão, menos no Modo Gentil', async () => {
    const lose = async (key: string) => {
      await h.ledger.record({
        userId: U,
        kind: 'hp-change',
        deltas: { hp: -80 },
        idempotencyKey: key,
        dayKey: '2026-12-21',
        occurredAt: new Date(),
        explanation: ['teste'],
      });
      await settle();
    };
    h.settings.gentleMode = true;
    await lose('hp-1');
    expect(createIntervention).not.toHaveBeenCalled();
    h.settings.gentleMode = false;
    await h.stateModel.updateOne({ userId: U }, { $set: { hp: 100 } });
    await lose('hp-2');
    expect(createIntervention).toHaveBeenCalledTimes(1);
  });

  it('fica quieto com avisos desligados, silêncio, jogo pausado ou Recuo a caminho', async () => {
    for (const off of [
      { vitalAlertsEnabled: false },
      { silenceNotifications: true },
      { gamificationPaused: true },
    ]) {
      const before = { ...h.settings };
      Object.assign(h.settings, off);
      await alerts.alert(U, 'sanity', 30, 10);
      h.settings = before;
    }
    h.settings.rogueliteEnabled = true;
    await alerts.alert(U, 'sanity', 30, 0);
    expect(createIntervention).not.toHaveBeenCalled();
    await alerts.alert(U, 'sanity', 30, 10);
    expect(createIntervention).toHaveBeenCalledTimes(1);
  });
});
