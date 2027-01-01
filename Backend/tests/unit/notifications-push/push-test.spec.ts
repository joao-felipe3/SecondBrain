jest.mock('web-push', () => ({ setVapidDetails: jest.fn(), sendNotification: jest.fn() }));
import * as webPush from 'web-push';
import { PushService } from '@src/notifications-push/push.service';
import { absencesOf } from '../helpers/absences';
import type { DaySpan } from '@src/shared/absence/absence.util';

const ENDPOINT = 'https://push.test/1';
const OTHER = 'https://push.test/2';
const NOON = new Date('2026-12-10T12:00:00Z');
const NIGHT = new Date('2026-12-10T02:00:00Z');
const send = jest.mocked(webPush.sendNotification);

function setup(
  options: {
    keys?: boolean;
    settings?: object;
    subscribed?: boolean;
    away?: DaySpan[];
    second?: boolean;
  } = {},
) {
  const { keys = true, settings = {}, subscribed = true, away = [], second = false } = options;
  process.env.VAPID_PUBLIC_KEY = keys ? 'pub' : '';
  process.env.VAPID_PRIVATE_KEY = keys ? 'priv' : '';
  const sub = { _id: 's1', endpoint: ENDPOINT, keys: { p256dh: 'a', auth: 'b' } };
  const subs = second ? [sub, { ...sub, _id: 's2', endpoint: OTHER }] : [sub];
  const lean = (value: unknown) => ({ lean: () => ({ exec: () => Promise.resolve(value) }) });
  const model = {
    find: jest.fn(() => lean(subscribed ? subs : [])),
    findOne: jest.fn(() => lean(subscribed ? sub : null)),
    deleteOne: jest.fn(() => ({ exec: () => Promise.resolve() })),
  };
  const service = new PushService(
    model as never,
    {
      getSettings: () =>
        Promise.resolve({ quietHoursStart: 22 * 60, quietHoursEnd: 7 * 60, ...settings }),
    } as never,
    { list: () => Promise.resolve([]) } as never,
    absencesOf(away),
  );
  return { service, model };
}
const refuse = (statusCode?: number) =>
  send.mockRejectedValueOnce(Object.assign(new Error('recusado'), { statusCode }));

describe('PushService.sendTest', () => {
  const before = { ...process.env };
  beforeEach(() => send.mockReset().mockResolvedValue({} as never));
  afterAll(() => {
    process.env = before;
  });

  it('envia só ao aparelho que pediu, mesmo com a opção ainda não salva', async () => {
    const { service, model } = setup({ settings: { pushNotificationsEnabled: false } });
    expect(await service.sendTest('u', ENDPOINT, NOON)).toEqual({ sent: true });
    expect(model.findOne).toHaveBeenCalledWith({ userId: 'u', endpoint: ENDPOINT });
    expect(JSON.parse(String(send.mock.calls[0][1]))).toMatchObject({ tag: 'push-test' });
  });

  it('sai no silêncio, mas conta que os outros avisos estão esperando', async () => {
    expect(await setup().service.sendTest('u', ENDPOINT, NIGHT)).toEqual({
      sent: true,
      held: 'quiet-hours',
    });
    const { service } = setup({ settings: { silenceNotifications: true } });
    expect(await service.sendTest('u', ENDPOINT, NOON)).toEqual({ sent: true, held: 'silenced' });
    const out = setup({ away: [{ from: '2026-12-08', to: '2026-12-10' }] });
    expect(await out.service.sendTest('u', ENDPOINT, NOON)).toEqual({ sent: true, held: 'away' });
  });

  it('na ausência só sai o aviso com a hora que a pessoa escolheu', async () => {
    const { service } = setup({
      settings: { pushNotificationsEnabled: true },
      away: [{ from: '2026-12-08', to: '2026-12-10' }],
    });
    const payload = { title: 'Oi', body: 'Teste' };
    expect(await service.sendPush('u', payload, NOON)).toEqual({
      sent: 0,
      deferred: false,
      reason: 'away',
    });
    expect(await service.sendPush('u', payload, NOON, { chosenTime: true })).toMatchObject({ sent: 1 });
    const back = new Date('2026-12-11T12:00:00Z');
    expect(await service.sendPush('u', payload, back)).toMatchObject({ sent: 1 });
  });

  it('diz quando faltam as chaves ou a inscrição', async () => {
    expect(await setup({ keys: false }).service.sendTest('u', ENDPOINT)).toEqual({
      sent: false,
      reason: 'vapid-not-configured',
    });
    expect(await setup({ subscribed: false }).service.sendTest('u', ENDPOINT)).toEqual({
      sent: false,
      reason: 'no-subscriptions',
    });
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    [410, 'expired', 1],
    [404, 'expired', 1],
    [403, 'keys-refused', 0],
    [500, 'refused', 0],
    [undefined, 'unreachable', 0],
  ])('erro %s do serviço do navegador vira "%s"', async (status, reason, removed) => {
    const { service, model } = setup();
    refuse(status);
    expect(await service.sendTest('u', ENDPOINT, NOON)).toEqual({ sent: false, reason });
    expect(model.deleteOne).toHaveBeenCalledTimes(removed);
  });

  it('o aviso comum também conta por que não saiu', async () => {
    const { service } = setup({ settings: { pushNotificationsEnabled: true } });
    refuse(403);
    expect(await service.sendPush('u', { title: 'Oi', body: 'x' }, NOON)).toEqual({
      sent: 0,
      deferred: false,
      reason: 'keys-refused',
    });
  });

  it('no silêncio só sai o aviso que a pessoa marcou para aquela hora', async () => {
    const { service } = setup({ settings: { pushNotificationsEnabled: true } });
    const payload = { title: 'Oi', body: 'x' };
    expect(await service.sendPush('u', payload, NIGHT)).toMatchObject({ reason: 'quiet-hours' });
    expect(await service.sendPush('u', payload, NIGHT, { chosenTime: true })).toMatchObject({ sent: 1 });
    expect(send.mock.calls[0][2]).toMatchObject({ urgency: 'high' });

    const mute = setup({ settings: { pushNotificationsEnabled: true, silenceNotifications: true } });
    expect(await mute.service.sendPush('u', payload, NIGHT, { chosenTime: true })).toMatchObject({
      reason: 'silenced',
    });
  });

  it('leva a um só aparelho o que mexe no relógio dele', async () => {
    const payload = { title: 'Oi', body: 'x', data: { url: '/' } };
    const settings = { pushNotificationsEnabled: true };
    const { service } = setup({ settings, second: true });
    const onDevice = { endpoint: OTHER, data: { buttons: ['mais'] } };
    await service.sendPush('u', payload, NOON, { onDevice });
    const sentTo = Object.fromEntries(
      send.mock.calls.map(([sub, body]) => [sub.endpoint, JSON.parse(String(body)).data]),
    );
    expect(sentTo).toEqual({ [ENDPOINT]: { url: '/' }, [OTHER]: { url: '/', buttons: ['mais'] } });
  });

  it('pula o aparelho que já mostrou e diz por quanto tempo o aviso serve', async () => {
    const payload = { title: 'Oi', body: 'x' };
    const settings = { pushNotificationsEnabled: true };
    const options = { except: ENDPOINT, ttlSeconds: 300 };
    const { service } = setup({ settings, second: true });
    expect(await service.sendPush('u', payload, NOON, options)).toMatchObject({ sent: 1 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].endpoint).toBe(OTHER);
    expect(send.mock.calls[0][2]).toMatchObject({ TTL: 300 });

    const alone = await setup({ settings }).service.sendPush('u', payload, NOON, options);
    expect(alone).toMatchObject({ sent: 0, reason: 'no-subscriptions' });
  });

  it('no modo privado, o texto discreto troca também o título', async () => {
    const { service } = setup({ settings: { pushNotificationsEnabled: true, privateMode: true } });
    const discreet = { title: 'Vencimento', body: 'Um registro seu está para vencer.' };
    await service.sendPush('u', { title: 'Aluguel vence hoje', body: 'x', discreet }, NOON);
    // `plain`: o desenho do aviso no celular também não conta o assunto
    expect(JSON.parse(String(send.mock.calls[0][1]))).toEqual({ ...discreet, data: { plain: true } });
  });
});
