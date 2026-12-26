jest.mock('web-push', () => ({ setVapidDetails: jest.fn(), sendNotification: jest.fn() }));
import * as webPush from 'web-push';
import { PushService } from '@src/notifications-push/push.service';
import { ShutdownReminderService } from '@src/notifications-push/shutdown-reminder.service';
import { SETTINGS_DEFAULTS } from '@src/settings/settings.defaults';
import type { DaySpan } from '@src/shared/absence/absence.util';
import { absencesOf } from '../helpers/absences';

const send = jest.mocked(webPush.sendNotification);
/** Horário de Brasília: 22h05 do dia 10 já é dia 11 em UTC. */
const TZ = 180;
const at = (hour: number, minute = 0) => new Date(Date.UTC(2026, 11, 10, hour + 3, minute));

function setup(options: { settings?: object; closed?: boolean; away?: DaySpan[] } = {}) {
  const { settings = {}, closed = false, away = [] } = options;
  const state: { tzOffsetMinutes: number; extra: Record<string, unknown> } = {
    tzOffsetMinutes: TZ,
    extra: {},
  };
  const ledger = {
    getState: () => Promise.resolve(state),
    setExtra: (_userId: string, extra: object) => {
      Object.assign(state.extra, extra);
      return Promise.resolve();
    },
  };
  const settingsService = {
    getSettings: () =>
      Promise.resolve({ ...SETTINGS_DEFAULTS, pushNotificationsEnabled: true, ...settings }),
  };
  const sub = { _id: 's1', endpoint: 'https://push.test/1', keys: { p256dh: 'a', auth: 'b' } };
  const absences = absencesOf(away);
  const push = new PushService(
    { find: () => ({ lean: () => ({ exec: () => Promise.resolve([sub]) }) }) } as never,
    settingsService as never,
    { list: () => Promise.resolve([]) } as never,
    absences,
    ledger as never,
  );
  const reminder = new ShutdownReminderService(
    { exists: () => Promise.resolve(closed ? { _id: 'c1' } : null) } as never,
    ledger as never,
    settingsService as never,
    push,
    absences,
  );
  return { remind: (now: Date) => reminder.remindNow('u', now) };
}

describe('ShutdownReminderService', () => {
  const before = { ...process.env };
  beforeEach(() => {
    process.env.VAPID_PUBLIC_KEY = 'pub';
    process.env.VAPID_PRIVATE_KEY = 'priv';
    send.mockReset().mockResolvedValue({} as never);
  });
  afterAll(() => {
    process.env = before;
  });

  it('sai na hora escolhida, mesmo com o silêncio começando na mesma hora', async () => {
    expect(SETTINGS_DEFAULTS.quietHoursStart).toBe(SETTINGS_DEFAULTS.shutdownHour * 60);
    const { remind } = setup();
    expect(await remind(at(21, 55))).toBe(false);
    expect(await remind(at(22, 5))).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(send.mock.calls[0][1]))).toMatchObject({ tag: 'shutdown' });
  });

  it('avisa uma vez por dia', async () => {
    const { remind } = setup();
    expect(await remind(at(22, 5))).toBe(true);
    expect(await remind(at(22, 15))).toBe(false);
    expect(await remind(at(22 + 24, 5))).toBe(true);
  });

  it('não avisa com o dia encerrado, na ausência nem com o lembrete desligado', async () => {
    expect(await setup({ closed: true }).remind(at(22, 5))).toBe(false);
    const away = [{ from: '2026-12-08', to: '2026-12-10' }];
    expect(await setup({ away }).remind(at(22, 5))).toBe(false);
    expect(await setup({ settings: { notifyShutdown: false } }).remind(at(22, 5))).toBe(false);
    expect(await setup({ settings: { silenceNotifications: true } }).remind(at(22, 5))).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
});
