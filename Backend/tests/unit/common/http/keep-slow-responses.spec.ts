import { ConflictException, Controller, Get, Header, HttpCode, Module, Post, Sse } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import * as compression from 'compression';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { of, delay } from 'rxjs';
import { keepSlowResponses } from '@src/common/http/keep-slow-responses';
import { noteServerErrors, serverErrorsSince } from '@src/common/http/server-errors';

const EVERY_MS = 30;
const slow = () => new Promise((done) => setTimeout(done, 110));
/** Só termina quando o cliente já recebeu o começo da resposta. */
let release: () => void;
const clientReleased = new Promise<void>((done) => (release = done));

@Controller()
class SlowController {
  @Post('fast')
  fast() {
    return { ok: true };
  }
  @Post('slow')
  async slow() {
    await clientReleased;
    return { tarefas: ['ação'] };
  }
  @Post('empty')
  @HttpCode(204)
  async empty() {
    await slow();
  }
  @Post('fails')
  async fails() {
    await slow();
    throw new ConflictException('A cota acabou.');
  }
  @Post('breaks')
  async breaks() {
    await slow();
    throw new Error('segredo interno');
  }
  @Get('file')
  @Header('Content-Type', 'text/plain')
  file() {
    return 'texto';
  }
  @Sse('live')
  live() {
    return of({ data: 'oi' }).pipe(delay(110));
  }
}

@Module({ controllers: [SlowController] })
class SlowModule {}

describe('keepSlowResponses', () => {
  let app: NestExpressApplication;
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [SlowModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.use(noteServerErrors());
    app.use(compression());
    app.use(keepSlowResponses(EVERY_MS));
    await app.listen(0);
  });
  afterAll(() => app.close());
  const post = (path: string) => request(app.getHttpServer()).post(path);

  it('não muda a resposta rápida nem o arquivo', async () => {
    const fast = await post('/fast').expect(201);
    expect(fast.text).toBe('{"ok":true}');
    const file = await request(app.getHttpServer()).get('/file').expect(200);
    expect(file.text).toBe('texto');
  });

  it('começa a responder antes do fim, e o resultado chega inteiro', async () => {
    const { port } = app.getHttpServer().address() as { port: number };
    const response = await fetch(`http://127.0.0.1:${port}/slow`, { method: 'POST' });
    release();
    expect(response.status).toBe(201);
    const text = await response.text();
    expect(text).toMatch(/^ +\{/);
    expect(JSON.parse(text)).toEqual({ tarefas: ['ação'] });
  });

  it('sem nada a devolver, o corpo ainda é JSON válido', async () => {
    expect((await post('/empty').expect(200)).body).toBeNull();
  });

  it('o erro que vem depois vai no corpo, sem expor o que era interno', async () => {
    const before = Date.now();
    const refused = await post('/fails').expect(201);
    expect(refused.body.lateError).toMatchObject({ statusCode: 409, message: 'A cota acabou.' });
    const broken = await post('/breaks').expect(201);
    expect(broken.body.lateError.statusCode).toBe(500);
    expect(broken.text).not.toContain('segredo');
    // o código que saiu foi o de sucesso, mas o aviso de queda conta o erro
    expect(serverErrorsSince(before)).toEqual(['POST /breaks']);
  });

  it('não escreve nos avisos ao vivo', async () => {
    const live = await request(app.getHttpServer()).get('/live').expect(200);
    expect(live.text.trimStart()).toMatch(/^data: oi/m);
    expect(live.headers['content-type']).toContain('text/event-stream');
  });
});
