import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Logger } from '@nestjs/common';
import type { Connection } from 'mongoose';
import { noteServerErrors } from '@src/common/http/server-errors';
import { HeartbeatService } from '@src/heartbeat/heartbeat.service';

describe('aviso de queda', () => {
  const env = { ...process.env };
  const connection = { readyState: 1 };
  let server: Server;
  let answer: { status: number; body: string };
  let seen: string[];
  let logs: string[];
  let service: HeartbeatService;

  /** Uma resposta do app, como a que o Express encerra. */
  const respond = (statusCode: number, path?: string) => {
    let finish = () => undefined as void;
    const response = { statusCode, once: (_: string, done: () => void) => (finish = done) };
    const request = { method: 'GET', ...(path ? { route: { path } } : {}) };
    noteServerErrors()(request as never, response as never, () => undefined);
    finish();
  };

  beforeAll(async () => {
    server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        seen.push(`${request.method} ${request.url} ${body}`);
        response.writeHead(answer.status).end(answer.body);
      });
    });
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  });
  afterAll(async () => {
    process.env = env;
    await new Promise((closed) => server.close(closed));
  });
  beforeEach(() => {
    process.env.HEARTBEAT_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/chave-secreta/`;
    connection.readyState = 1;
    answer = { status: 200, body: 'OK' };
    seen = [];
    logs = [];
    for (const level of ['log', 'warn'] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation((text: string) => void logs.push(text));
    }
    service = new HeartbeatService(connection as Connection);
  });
  afterEach(() => {
    service.onModuleDestroy();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('com tudo certo, manda o sinal de vida', async () => {
    await service.beat();
    expect(seen).toEqual(['POST /chave-secreta Tudo certo.']);
  });

  it('sem o banco, o app está de pé, mas o sinal é de falha', async () => {
    connection.readyState = 0;
    await service.beat();
    expect(seen).toEqual(['POST /chave-secreta/fail Sem conexão com o banco.']);
  });

  it('avisa a partir de 3 erros em 15 minutos, só com as rotas, e volta sozinho', async () => {
    respond(500, '/tasks/:id');
    respond(500, '/tasks/:id');
    for (const refused of [400, 404, 502, 503]) respond(refused, '/projects');
    await service.beat();
    expect(seen.pop()).toBe('POST /chave-secreta Tudo certo.');

    respond(500);
    await service.beat();
    expect(seen.pop()).toBe(
      'POST /chave-secreta/fail 3 erros em 15 minutos: GET /tasks/:id, GET (sem rota)',
    );
    await service.beat(Date.now() + 16 * 60_000);
    expect(seen.pop()).toBe('POST /chave-secreta Tudo certo.');
  });

  it('conta no log quando muda, sem o endereço', async () => {
    await service.beat();
    await service.beat();
    // o Healthchecks responde 200 também para um endereço que não existe
    answer = { status: 200, body: 'OK (not found)' };
    await service.beat();
    process.env.HEARTBEAT_URL = 'http://127.0.0.1:1/chave-secreta';
    await service.beat();
    await service.beat();
    process.env.HEARTBEAT_URL = 'chave-secreta sem http';
    await service.beat();
    expect(logs).toEqual([
      'ligado',
      'endereço recusado (200); confira HEARTBEAT_URL',
      expect.stringMatching(/^o sinal não saiu \(.+\)$/),
      expect.stringMatching(/^o sinal não saiu \(.+\)$/),
    ]);
    expect(logs.join()).not.toContain('chave-secreta');
  });

  it('liga só no servidor de uso e com endereço; o primeiro sinal espera 2 minutos', () => {
    jest.useFakeTimers();
    const beat = jest.spyOn(service, 'beat').mockResolvedValue();
    const start = (vars: Record<string, string>) => {
      service.onModuleDestroy();
      beat.mockClear();
      Object.assign(process.env, { NODE_ENV: 'test', HEARTBEAT_URL: 'http://127.0.0.1/x' }, vars);
      service.onApplicationBootstrap();
      jest.advanceTimersByTime(2 * 60_000 - 1);
      expect(beat).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      return beat.mock.calls.length;
    };
    expect(start({ NODE_ENV: 'development' })).toBe(0);
    expect(start({ NODE_ENV: 'production', HEARTBEAT_URL: '' })).toBe(0);
    expect(start({ NODE_ENV: 'production' })).toBe(1);
  });
});
