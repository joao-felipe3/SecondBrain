import { Body, Controller, Get, type INestApplication, Param, Post } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import type { Server } from 'node:http';
import * as request from 'supertest';
import { SessionResolver } from '../../../../src/shared/auth/session-resolver';
import { Public } from '../../../../src/shared/auth/public.decorator';
import { SessionGuard } from '../../../../src/shared/auth/session.guard';
import { CurrentUser } from '../../../../src/shared/user/current-user.decorator';
import { DEFAULT_USER_ID } from '../../../../src/shared/user/default-user';

@Controller()
class ProbeController {
  @Public()
  @Get('open')
  open() {
    return { ok: true };
  }

  @Get('me')
  me(@CurrentUser() userId: string) {
    return { userId };
  }

  @Get('old/:userId')
  old(@Param('userId') userId: string) {
    return { userId };
  }

  @Post('old')
  write(@Body() body: { userId?: string }) {
    return body;
  }
}

class NoSessionResolver extends SessionResolver {
  resolveDevice(): Promise<string | null> {
    return Promise.resolve(null);
  }
  resolveOutside() {
    return Promise.resolve(null);
  }
  resolve(): Promise<string | null> {
    return Promise.resolve(null);
  }
}

class HeaderResolver extends SessionResolver {
  resolveDevice(): Promise<string | null> {
    return Promise.resolve(null);
  }
  resolveOutside() {
    return Promise.resolve(null);
  }
  resolve(req: Request): Promise<string | null> {
    return Promise.resolve(req.headers.authorization === 'Bearer certo' ? 'dono' : null);
  }
}

async function start(resolver: new () => SessionResolver): Promise<INestApplication<Server>> {
  const module = await Test.createTestingModule({
    controllers: [ProbeController],
    providers: [
      { provide: SessionResolver, useClass: resolver },
      { provide: APP_GUARD, useClass: SessionGuard },
    ],
  }).compile();
  const app = module.createNestApplication<INestApplication<Server>>();
  await app.init();
  return app;
}

describe('SessionGuard', () => {
  const before = process.env.AUTH_REQUIRED;
  let app: INestApplication<Server>;

  afterEach(async () => {
    await app?.close();
    if (before === undefined) delete process.env.AUTH_REQUIRED;
    else process.env.AUTH_REQUIRED = before;
  });

  it.each([undefined, '', 'false', 'off', '0'])(
    'desligado (%s), tudo segue como hoje',
    async (value) => {
      if (value === undefined) delete process.env.AUTH_REQUIRED;
      else process.env.AUTH_REQUIRED = value;
      app = await start(NoSessionResolver);
      await request(app.getHttpServer()).get('/me').expect(200, { userId: DEFAULT_USER_ID });
      await request(app.getHttpServer()).get('/me?userId=ana').expect(200, { userId: 'ana' });
      await request(app.getHttpServer()).get('/old/ana').expect(200, { userId: 'ana' });
    },
  );

  it.each(['true', 'sim', 'ture'])('ligado (%s) sem login, só o público responde', async (value) => {
    process.env.AUTH_REQUIRED = value;
    app = await start(NoSessionResolver);
    await request(app.getHttpServer()).get('/open').expect(200);
    await request(app.getHttpServer()).get('/me').expect(401);
    await request(app.getHttpServer()).get('/old/ana').expect(401);
  });

  it('com sessão, o usuário é o dela e o id de outra pessoa é recusado', async () => {
    process.env.AUTH_REQUIRED = 'true';
    app = await start(HeaderResolver);
    const http = request(app.getHttpServer());
    const get = (path: string) => http.get(path).set('Authorization', 'Bearer certo');
    const post = (body: object) => http.post('/old').set('Authorization', 'Bearer certo').send(body);

    await get('/me').expect(200, { userId: 'dono' });
    await get('/old/dono').expect(200, { userId: 'dono' });
    await get('/old/ana').expect(403);
    await get('/me?userId=ana').expect(403);
    await get('/me?userId=dono&userId=ana').expect(403);
    await post({ userId: 'dono' }).expect(201);
    await post({ userId: 'ana' }).expect(403);
    await post({}).expect(201);
    await http.get('/me').set('Authorization', 'Bearer errado').expect(401);
  });

  it('ligado, mensagem de socket só passa em conexão com sessão', async () => {
    process.env.AUTH_REQUIRED = 'true';
    const guard = new SessionGuard(new Reflector(), new HeaderResolver());
    const from = (data: object) =>
      ({
        getType: () => 'ws',
        getHandler: () => SessionGuard,
        getClass: () => SessionGuard,
        switchToWs: () => ({ getClient: () => ({ data }) }),
      }) as unknown as ExecutionContext;
    await expect(guard.canActivate(from({}))).resolves.toBe(false);
    await expect(guard.canActivate(from({ sessionUserId: 'dono' }))).resolves.toBe(true);
  });
});
