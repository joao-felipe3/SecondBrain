import { Body, Controller, Get, Module, Param, Post, Req } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { configureHttp } from '@src/common/http/configure-http';

@Controller()
class EchoController {
  @Get('ping')
  ping() {
    return { ok: true };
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

  it('no computador não há limite', async () => {
    const server = await start({ REQUESTS_PER_MINUTE: '1' });
    for (let i = 0; i < 4; i++) await request(server).get('/ping').expect(200);
  });
});
