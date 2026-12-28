import { createDecipheriv, generateKeyPairSync, randomBytes } from 'node:crypto';
import { PushService } from '@src/notifications-push/push.service';
import { absencesOf } from '../helpers/absences';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const ACCOUNT = Buffer.from(
  JSON.stringify({ project_id: 'projeto', client_email: 'a@b.test', private_key: privateKey }),
).toString('base64');
const KEY = randomBytes(32);
const ENDPOINT = 'fcm:aparelho';

const fetchMock = jest.fn();
const answer = (status: number, body: object = {}) =>
  Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) });

function setup(account: string = ACCOUNT, sendStatus = 200) {
  process.env.VAPID_PUBLIC_KEY = '';
  process.env.VAPID_PRIVATE_KEY = '';
  process.env.FCM_SERVICE_ACCOUNT = account;
  fetchMock.mockImplementation((url: string) =>
    url.includes('oauth2')
      ? answer(200, { access_token: 'acesso', expires_in: 3600 })
      : answer(sendStatus),
  );
  const keys = { p256dh: 'fcm', auth: KEY.toString('base64') };
  const sub = { _id: 's1', endpoint: ENDPOINT, keys };
  const lean = (value: unknown) => ({ lean: () => ({ exec: () => Promise.resolve(value) }) });
  const model = {
    find: jest.fn(() => lean([sub])),
    findOne: jest.fn(() => lean(sub)),
    deleteOne: jest.fn(() => ({ exec: () => Promise.resolve() })),
  };
  const service = new PushService(
    model as never,
    { getSettings: () => Promise.resolve({ pushNotificationsEnabled: true }) } as never,
    { list: () => Promise.resolve([]) } as never,
    absencesOf([]),
  );
  return { service, model };
}

const sentMessage = () =>
  JSON.parse(String(fetchMock.mock.calls.find(([url]) => String(url).includes('fcm'))![1].body)).message;

describe('avisos do app Android', () => {
  const before = { ...process.env };
  const realFetch = global.fetch;
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as never;
  });
  afterAll(() => {
    process.env = before;
    global.fetch = realFetch;
  });

  it('manda o aviso cifrado com a chave do aparelho', async () => {
    const { service } = setup();
    const result = await service.sendPush('u', { title: 'Lembrete', body: 'Segredo' }, new Date(), {
      chosenTime: true,
      ttlSeconds: 60,
    });
    expect(result).toEqual({ sent: 1, deferred: false });

    const message = sentMessage();
    expect(message.token).toBe('aparelho');
    expect(message.android).toEqual({ priority: 'HIGH', ttl: '60s' });
    expect(JSON.stringify(message)).not.toContain('Segredo');
    const sealed = Buffer.from(message.data.data, 'base64');
    const open = createDecipheriv('aes-256-gcm', KEY, Buffer.from(message.data.iv, 'base64'));
    open.setAuthTag(sealed.subarray(-16));
    const text = Buffer.concat([open.update(sealed.subarray(0, -16)), open.final()]).toString();
    expect(JSON.parse(text)).toEqual({ title: 'Lembrete', body: 'Segredo' });
  });

  it('tira do banco o aparelho que o Firebase não conhece mais', async () => {
    const { service, model } = setup(ACCOUNT, 404);
    expect(await service.sendTest('u', ENDPOINT)).toEqual({ sent: false, reason: 'expired' });
    expect(model.deleteOne).toHaveBeenCalledWith({ _id: 's1' });
  });

  it('sem a conta de serviço diz o que falta e não chama ninguém', async () => {
    const { service } = setup('');
    expect(await service.sendTest('u', ENDPOINT)).toEqual({
      sent: false,
      reason: 'fcm-not-configured',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
