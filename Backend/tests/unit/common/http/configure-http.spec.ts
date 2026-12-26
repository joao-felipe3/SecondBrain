import { Body, Controller, Get, Module, NotFoundException, Param, Post, Req } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configureHttp } from '@src/common/http/configure-http';
import { serverErrorsSince } from '@src/common/http/server-errors';

@Controller()
class EchoController {
  @Get('ping')
  ping() {
    return { ok: true };
  }
  @Get('tasks')
  tasks(@Req() req: { ip: string }) {
    return { api: true, ip: req.ip };
  }
  @Get('echo/:text')
  echo(@Param('text') text: string) {
    return { text };
  }
  @Get('broken/:id')
  broken(@Param('id') id: string) {
    if (id === 'known') throw new NotFoundException();
    throw new Error('inesperado');
  }
  @Post('note')
  note(@Body() body: { text: string }, @Req() req: { rawBody?: Buffer }) {
    return { size: body.text.length, raw: req.rawBody?.length };
  }
  @Post('tasks/bulk')
  bulk(@Body() body: { text: string }) {
    return { size: body.text.length };
  }
  @Post(['projects/:id/save-wbs', 'projects/:id/agent/runs/:runId/approve'])
  wbs(@Param('id') id: string, @Body() body: { text: string }) {
    return { id, size: body.text.length };
  }
}

@Module({ controllers: [EchoController] })
class EchoModule {}

describe('configureHttp', () => {
  const env = { ...process.env };
  let app: NestExpressApplication;
  const start = async (vars: Record<string, string>) => {
    Object.assign(process.env, vars);
    const moduleRef = await Test.createTestingModule({ imports: [EchoModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false, logger: false });
    configureHttp(app);
    await app.init();
    return app.getHttpServer();
  };
  afterEach(async () => {
    await app.close();
    process.env = { ...env };
  });
  const big = { text: 'a'.repeat(2 * 1024 * 1024) };

  it('corpo grande só passa nas rotas em lote; os bytes originais ficam para o webhook', async () => {
    const server = await start({});
    await request(server).post('/note').send(big).expect(413);
    await request(server).post('/tasks/bulk').send(big).expect(201);
    await request(server).post('/projects/1/save-wbs').send(big).expect(201);
    await request(server).post('/projects/1/agent/runs/2/approve').send(big).expect(201);
    const small = await request(server).post('/note').send({ text: 'oi' }).expect(201);
    expect(small.body).toEqual({ size: 2, raw: 13 });
  });

  it('anota o erro inesperado para o aviso de queda, sem o que foi pedido', async () => {
    const before = Date.now();
    const server = await start({});
    await request(server).get('/broken/known').expect(404);
    await request(server).get('/broken/segredo').expect(500);
    expect(serverErrorsSince(before)).toEqual(['GET /broken/:id']);
  });

  it('põe os cabeçalhos de segurança e não diz qual é o servidor', async () => {
    const local = await request(await start({})).get('/ping');
    expect(local.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
    });
    expect(local.headers['x-powered-by']).toBeUndefined();
    // no computador, o Swagger precisa dos próprios scripts
    expect(local.headers['content-security-policy']).toBeUndefined();
    await app.close();
    const cloud = await request(await start({ AUTH_REQUIRED: 'true' })).get('/ping');
    expect(cloud.headers['content-security-policy']).toContain("default-src 'none'");
    expect(cloud.headers['strict-transport-security']).toBeDefined();
  });

  it('com a sessão exigida, recusa quem passa do limite por minuto, e o navegador consegue ler a recusa', async () => {
    const server = await start({
      AUTH_REQUIRED: 'true',
      REQUESTS_PER_MINUTE: '2',
      CORS_ORIGINS: 'https://app.exemplo.com',
    });
    const ping = () => request(server).get('/ping').set('Origin', 'https://app.exemplo.com');
    await ping().expect(200);
    await ping().expect(200);
    const refused = await ping().expect(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect(refused.headers['access-control-allow-origin']).toBe('https://app.exemplo.com');
  });

  it('recusa operador do banco no corpo e na query, em qualquer nível', async () => {
    const server = await start({});
    const post = (body: string) =>
      request(server).post('/note').set('Content-Type', 'application/json').send(body);
    await post('{"text":{"$ne":null}}').expect(400);
    await post('{"text":"a","lista":[{"x":{"$where":"1"}}]}').expect(400);
    await post('{"text":"a","__proto__":{"admin":true}}').expect(400);
    await request(server).get('/ping?$where=1').expect(400);
    // no valor, o cifrão é só texto
    await post('{"text":"custa $10"}').expect(201);
  });

  it('atrás do proxy, comprime e só aceita HTTPS; no computador, nada muda', async () => {
    const cloud = await start({ TRUST_PROXY_HOPS: '1' });
    const send = (server: typeof cloud, proto: string) =>
      request(server).post('/projects/1/save-wbs').set('X-Forwarded-Proto', proto).send({ text: 'a' });
    await send(cloud, 'https').expect(201);
    await send(cloud, 'http').expect(403);
    const page = await request(cloud)
      .get('/ping?a=1')
      .set('X-Forwarded-Proto', 'http')
      .set('Host', 'app.exemplo.com')
      .expect(301);
    expect(page.headers.location).toBe('https://app.exemplo.com/ping?a=1');
    // a verificação de saúde da própria máquina não passa pelo proxy
    await request(cloud).get('/ping').expect(200);
    const long = await request(cloud)
      .get(`/echo/${'a'.repeat(3000)}`)
      .expect(200);
    expect(long.headers['content-encoding']).toBe('gzip');
    await app.close();
    process.env = { ...env };
    const local = await start({});
    await send(local, 'http').expect(201);
    const plain = await request(local)
      .get(`/echo/${'a'.repeat(3000)}`)
      .expect(200);
    expect(plain.headers['content-encoding']).toBeUndefined();
  });

  describe('com o site na mesma porta', () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'site-'));
      mkdirSync(join(dir, '_nuxt'));
      mkdirSync(join(dir, 'tasks'));
      writeFileSync(join(dir, '200.html'), '<html>casca</html>');
      writeFileSync(join(dir, '_nuxt', 'a.js'), 'x=1');
      writeFileSync(join(dir, 'sw.js'), 'y=1');
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it('`/api` vai para as rotas e o resto é o site', async () => {
      const server = await start({ SITE_DIR: dir, AUTH_REQUIRED: 'true' });
      expect((await request(server).get('/api/tasks?a=1').expect(200)).body.api).toBe(true);
      await request(server).post('/api/note').send({ text: 'oi' }).expect(201);
      for (const page of ['/', '/tasks', '/tasks/', '/qualquer/coisa']) {
        const { text, headers } = await request(server).get(page).expect(200);
        expect(text).toContain('casca');
        expect(headers['cache-control']).toBe('no-cache');
        expect(headers['content-security-policy']).not.toContain("default-src 'none'");
        expect(headers['x-frame-options']).toBe('DENY');
      }
      // sem o prefixo a API não atende: só há um caminho até ela
      await request(server).post('/note').send({ text: 'oi' }).expect(404);
    });

    it('guarda no navegador só o que muda de nome, e arquivo que falta é 404', async () => {
      const server = await start({ SITE_DIR: dir });
      const hashed = await request(server).get('/_nuxt/a.js').expect(200);
      expect(hashed.headers['cache-control']).toContain('immutable');
      const worker = await request(server).get('/sw.js').expect(200);
      expect(worker.headers['cache-control']).toBe('no-cache');
      await request(server).get('/_nuxt/antigo.js').expect(404);
      await request(server)
        .get('/..%2f..%2fpackage.json')
        .expect((response) => {
          expect(response.text).not.toContain('dependencies');
        });
    });

    it('sem o site na pasta, avisa em vez de subir vazio', async () => {
      await expect(start({ SITE_DIR: join(dir, 'tasks') })).rejects.toThrow('200.html');
    });
  });

  it('só acredita no endereço dito pelo proxy quando há um configurado', async () => {
    const ip = async (server: Parameters<typeof request>[0]) =>
      (await request(server).get('/tasks').set('X-Forwarded-For', '9.9.9.9, 203.0.113.7')).body.ip;
    expect(await ip(await start({}))).not.toContain('203');
    await app.close();
    // o último é o que o próprio proxy viu; o primeiro, qualquer um pode inventar
    expect(await ip(await start({ TRUST_PROXY_HOPS: '1' }))).toBe('203.0.113.7');
  });

  it('no computador não há limite', async () => {
    const server = await start({ REQUESTS_PER_MINUTE: '1' });
    for (let i = 0; i < 4; i++) await request(server).get('/ping').expect(200);
  });
});
