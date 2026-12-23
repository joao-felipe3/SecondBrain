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
  'post /auth/login',
  'post /auth/logout',
  'post /webhooks/github', // confere a própria assinatura
];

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
