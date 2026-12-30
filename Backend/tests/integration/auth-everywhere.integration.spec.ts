/**
 * Com `AUTH_REQUIRED` ligado, nada responde sem sessão (Fase 17, Fatia 2). Sobe o `AppModule` inteiro contra um MongoDB
 * em memória e percorre as rotas que o Express conhece: uma rota nova entra na conferência sozinha.
 */
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
// eslint-disable-next-line @typescript-eslint/no-require-imports
import WebSocket = require('ws');
import { CombatGateway } from '../../src/combat/combat.gateway';
import { AuthService } from '../../src/shared/auth/auth.service';

jest.setTimeout(180_000);

const PASSWORD = 'uma senha comprida';
/** As únicas rotas abertas. Aumentar esta lista é uma decisão de segurança. */
const PUBLIC = [
  'get /auth/me',
  'get /health', // só diz se funciona
  'post /auth/login',
  'post /auth/logout',
  'post /reminders/actions', // vale a chave de uso único do aviso
  'post /reminders/effort', // idem
  'post /notice-actions', // idem
  'post /webhooks/github', // confere a própria assinatura
];

/** O que a credencial do Guardião abre. Aumentar esta lista também é uma decisão de segurança. */
const GUARDIAN = [
  'get /monitoring/:userId/guardian/sync',
  'post /monitoring/:userId/guardian/contract-events',
  // emergência da escalada no dia também vale sem passar pelo navegador (Fase 13, item 15)
  'post /monitoring/:userId/guardian/escalation/emergency',
  'post /monitoring/:userId/guardian/interventions',
  // a tela do Guardião abre uma fonte trancada sem passar pelo navegador
  'post /monitoring/:userId/guardian/lock/emergency',
  'post /monitoring/:userId/guardian/lock/free-pass',
  'post /monitoring/:userId/guardian/lock/passes/:passId/start',
  'post /monitoring/:userId/signals',
  'post /progress/guardian/sessions',
  'post /progress/guardian/writing',
];

/** O que cada chave de fora abre (ADR-040). A de captura só põe na Descarga; a do Claude só fala com o MCP. */
const OUTSIDE = {
  capture: ['post /outside/brain-dump'],
  claude: ['get /mcp', 'post /mcp'],
};

interface Route {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
}
interface ExpressRouter {
  router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] };
}

describe('Sessão exigida no app inteiro (ADR-025)', () => {
  const before = process.env.AUTH_REQUIRED;
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let port: number;
  let cookie: string;
  let routes: Route[];

  const send = (route: Route, userId = 'default-user') =>
    request(app.getHttpServer())
      [route.method](route.path.replace(':userId', userId).replace(/:\w+/g, '64b000000000000000000001'))
      .timeout(10_000);

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('auth');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    process.env.AUTH_REQUIRED = 'true';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('../../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.listen(0, '127.0.0.1');
    port = ((app.getHttpServer() as http.Server).address() as AddressInfo).port;

    const express = app.getHttpAdapter().getInstance() as ExpressRouter;
    routes = express.router.stack.flatMap(({ route }) =>
      route
        ? Object.keys(route.methods)
            .filter((method) => ['get', 'post', 'put', 'patch', 'delete'].includes(method))
            .map((method) => ({ method, path: route.path }) as Route)
        : [],
    );
  });

  beforeEach(async () => {
    await app.get(AuthService).setPassword(PASSWORD);
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ password: PASSWORD })
      .expect(204);
    cookie = (response.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
    if (before === undefined) delete process.env.AUTH_REQUIRED;
    else process.env.AUTH_REQUIRED = before;
  });

  it('sem sessão, só as rotas da lista respondem', async () => {
    expect(routes.length).toBeGreaterThan(200);
    const open: string[] = [];
    for (const route of routes) {
      const name = `${route.method} ${route.path}`;
      if (PUBLIC.includes(name)) continue;
      const { status } = await send(route);
      if (status !== 401) open.push(`${name} -> ${status}`);
    }
    expect(open).toEqual([]);
    const names = routes.map((route) => `${route.method} ${route.path}`);
    expect(PUBLIC.filter((name) => !names.includes(name))).toEqual([]);
  });

  it('com sessão, toda rota com :userId recusa o id de outra pessoa', async () => {
    const personal = routes.filter((route) => route.path.includes(':userId'));
    expect(personal.length).toBeGreaterThan(50);
    const open: string[] = [];
    for (const route of personal) {
      const { status } = await send(route, 'outra-pessoa').set('Cookie', cookie);
      if (status !== 403) open.push(`${route.method} ${route.path} -> ${status}`);
    }
    expect(open).toEqual([]);
  });

  it('a credencial do Guardião só abre as rotas dele, e só para o dono', async () => {
    const created = await request(app.getHttpServer())
      .post('/auth/devices')
      .set('Cookie', cookie)
      .send({ name: ' PC da sala ' })
      .expect(201);
    const device = created.body as { id: string; name: string; token: string };
    expect(device).toMatchObject({
      name: 'PC da sala',
      token: expect.stringMatching(/^sbg_[\w-]{43}$/),
    });
    const bearer = `Bearer ${device.token}`;

    const reached: string[] = [];
    for (const route of routes) {
      const name = `${route.method} ${route.path}`;
      if (PUBLIC.includes(name)) continue;
      const { status } = await send(route).set('Authorization', bearer);
      if (status !== 401) reached.push(name);
    }
    expect(reached.sort()).toEqual(GUARDIAN);
    for (const name of GUARDIAN.filter((route) => route.includes(':userId'))) {
      const [method, path] = name.split(' ') as [Route['method'], string];
      const { status } = await send({ method, path }, 'outra-pessoa').set('Authorization', bearer);
      expect(status).toBe(403);
    }

    const sync = () =>
      request(app.getHttpServer())
        .get('/monitoring/default-user/guardian/sync')
        .set('Authorization', bearer);
    await sync().expect(200);
    const list = await request(app.getHttpServer())
      .get('/auth/devices')
      .set('Cookie', cookie)
      .expect(200);
    expect(list.body).toEqual([
      {
        id: device.id,
        name: 'PC da sala',
        createdAt: expect.any(String),
        lastUsedAt: expect.any(String),
      },
    ]);
    await request(app.getHttpServer())
      .delete(`/auth/devices/${device.id}`)
      .set('Cookie', cookie)
      .expect(204);
    await sync().expect(401);
  });

  it('cada chave de fora só abre a lista dela, e a sessão do navegador não abre as rotas de fora', async () => {
    const open = async (header: [string, string]) => {
      const reached: string[] = [];
      for (const route of routes) {
        const name = `${route.method} ${route.path}`;
        if (PUBLIC.includes(name)) continue;
        const { status } = await send(route).set(...header);
        if (status !== 401) reached.push(name);
      }
      return reached.sort();
    };
    for (const kind of ['capture', 'claude'] as const) {
      const { body } = await request(app.getHttpServer())
        .post('/auth/keys')
        .set('Cookie', cookie)
        .send({ kind, name: 'Teste' })
        .expect(201);
      const { token } = body as { token: string };
      expect(await open(['Authorization', `Bearer ${token}`])).toEqual(OUTSIDE[kind]);
    }
    for (const name of Object.values(OUTSIDE).flat()) {
      const [method, path] = name.split(' ') as [Route['method'], string];
      expect((await send({ method, path }).set('Cookie', cookie)).status).toBe(401);
    }
  });

  it('trocar a senha cancela os aparelhos, e com o app aberto não se cria credencial', async () => {
    const auth = app.get(AuthService);
    const { token } = await auth.createDevice('default-user', 'PC');
    const headers = { authorization: `Bearer ${token}` };
    expect(await auth.resolveDevice({ headers })).toBe('default-user');
    expect((await auth.setPassword('outra senha comprida')).revokedDevices).toBe(1);
    expect(await auth.resolveDevice({ headers })).toBeNull();

    process.env.AUTH_REQUIRED = 'false';
    try {
      await request(app.getHttpServer()).post('/auth/devices').send({ name: 'PC' }).expect(409);
    } finally {
      process.env.AUTH_REQUIRED = 'true';
    }
  });

  /** Cliente mínimo do Socket.IO: `40` conecta no namespace, `42` leva evento, `44` recusa e `41` encerra. */
  function openSocket(headers: Record<string, string>, query = '') {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket${query}`, {
      headers,
    });
    const frames: string[] = [];
    ws.on('message', (raw: Buffer) => {
      const frame = raw.toString();
      if (frame.startsWith('0')) ws.send('40/combat,');
      else if (frame === '2') ws.send('3');
      else frames.push(frame);
    });
    const next = async (prefix: string) => {
      const end = Date.now() + 5000;
      while (Date.now() < end) {
        const found = frames.find((frame) => frame.startsWith(prefix));
        if (found) return found;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error(`sem ${prefix}; chegou: ${frames.join(' | ')}`);
    };
    return { ws, next, frames };
  }

  it('o socket do combate recusa quem não tem sessão', async () => {
    const socket = openSocket({});
    expect(await socket.next('44/combat')).toContain('unauthorized');
    expect(socket.frames.some((frame) => frame.startsWith('42'))).toBe(false);
    socket.ws.close();
  });

  it('com sessão, o socket é do dono, aceita mensagens e cai quando a senha muda', async () => {
    const seen: string[] = [];
    const gateway = app.get(CombatGateway);
    const combat = (gateway as unknown as { combat: { getState(userId: string): Promise<unknown> } })
      .combat;
    const original = combat.getState.bind(combat);
    const spy = jest.spyOn(combat, 'getState').mockImplementation((userId) => {
      seen.push(userId);
      return original(userId);
    });
    const socket = openSocket({ cookie }, '&userId=outra-pessoa');
    await socket.next('42/combat,["combat:state"');
    socket.ws.send('42/combat,1["combat:sync",{"userId":"outra-pessoa"}]');
    await socket.next('43/combat,1');
    expect(new Set(seen)).toEqual(new Set(['default-user']));
    spy.mockRestore();

    await gateway.dropEndedSessions();
    expect(socket.ws.readyState).toBe(WebSocket.OPEN);
    await app.get(AuthService).setPassword('outra senha comprida');
    const closed = new Promise((resolve) => socket.ws.once('close', resolve));
    await gateway.dropEndedSessions();
    await closed;
  });

  it('os avisos ao vivo abrem com o cookie', async () => {
    const first = await new Promise<string>((resolve, reject) => {
      const req = http.get({ port, path: '/events/stream', headers: { cookie } }, (res) => {
        let text = '';
        res.on('data', (chunk: Buffer) => {
          text += chunk.toString();
          if (!text.includes('data:')) return;
          resolve(text);
          req.destroy();
        });
      });
      req.once('error', reject);
    });
    expect(first).toContain('ready');
  });
});
