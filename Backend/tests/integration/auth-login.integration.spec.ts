import { Controller, Get, type INestApplication, ValidationPipe } from '@nestjs/common';
import { getModelToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Model } from 'mongoose';
import type { Server } from 'node:http';
import * as request from 'supertest';
import { AuthSession, type AuthSessionDocument } from '../../src/shared/auth/auth-session.schema';
import { AuthModule } from '../../src/shared/auth/auth.module';
import { AuthService } from '../../src/shared/auth/auth.service';
import { FREE_ATTEMPTS, LoginThrottle } from '../../src/shared/auth/login-throttle';
import {
  OwnerCredential,
  type OwnerCredentialDocument,
} from '../../src/shared/auth/owner-credential.schema';
import { CurrentUser } from '../../src/shared/user/current-user.decorator';
import { DEFAULT_USER_ID } from '../../src/shared/user/default-user';

const PASSWORD = 'uma senha comprida';

@Controller()
class ProbeController {
  @Get('private')
  read(@CurrentUser() userId: string) {
    return { userId };
  }
}

describe('Login do dono (ADR-025)', () => {
  const before = process.env.AUTH_REQUIRED;
  let mongo: MongoMemoryServer;
  let app: INestApplication<Server>;
  let auth: AuthService;
  let sessions: Model<AuthSessionDocument>;
  let owners: Model<OwnerCredentialDocument>;

  const http = () => request(app.getHttpServer());
  const login = (password: string) => http().post('/auth/login').send({ password });
  const cookieOf = (response: request.Response) =>
    (response.headers['set-cookie'] as unknown as string[])[0];
  const enter = async () => cookieOf(await login(PASSWORD).expect(204)).split(';')[0];

  beforeAll(async () => {
    process.env.AUTH_REQUIRED = 'true';
    mongo = await MongoMemoryServer.create();
    const module = await Test.createTestingModule({
      imports: [MongooseModule.forRoot(mongo.getUri()), AuthModule],
      controllers: [ProbeController],
    }).compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    auth = app.get(AuthService);
    sessions = app.get(getModelToken(AuthSession.name));
    owners = app.get(getModelToken(OwnerCredential.name));
  });

  beforeEach(async () => {
    process.env.AUTH_REQUIRED = 'true';
    await auth.setPassword(PASSWORD);
    app.get(LoginThrottle).clear('::ffff:127.0.0.1');
    app.get(LoginThrottle).clear('127.0.0.1');
    app.get(LoginThrottle).clear('::1');
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
    if (before === undefined) delete process.env.AUTH_REQUIRED;
    else process.env.AUTH_REQUIRED = before;
  });

  it('com a senha certa, o cookie abre as rotas como o dono', async () => {
    await http().get('/private').expect(401);
    const response = await login(PASSWORD).expect(204);
    const cookie = cookieOf(response);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Lax/);
    await http()
      .get('/private')
      .set('Cookie', `outro=1; ${cookie.split(';')[0]}`)
      .expect(200, { userId: DEFAULT_USER_ID });
  });

  it('o banco não guarda a senha nem o token', async () => {
    const token = (await enter()).split('=')[1];
    const stored = JSON.stringify([await sessions.find().lean(), await owners.find().lean()]);
    expect(stored).not.toContain(PASSWORD);
    expect(stored).not.toContain(token);
  });

  it('senha errada, senha não criada e tentativas demais respondem igual', async () => {
    const wrong = await login('senha errada aqui').expect(401);
    await owners.deleteMany({});
    const missing = await login(PASSWORD).expect(401);
    await auth.setPassword(PASSWORD);
    for (let i = 2; i < FREE_ATTEMPTS; i += 1) await login('senha errada aqui').expect(401);
    const blocked = await login(PASSWORD).expect(401);
    expect(missing.body).toEqual(wrong.body);
    expect(blocked.body).toEqual(wrong.body);
  });

  it('sair encerra a sessão no servidor, não só no navegador', async () => {
    const cookie = await enter();
    await http().post('/auth/logout').set('Cookie', cookie).expect(204);
    await http().get('/private').set('Cookie', cookie).expect(401);
  });

  it('sessão vencida não vale, mesmo antes de o banco apagá-la', async () => {
    const cookie = await enter();
    await sessions.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await http().get('/private').set('Cookie', cookie).expect(401);
  });

  it('trocar a senha encerra as sessões e a senha antiga deixa de valer', async () => {
    const cookie = await enter();
    await expect(auth.setPassword('outra senha comprida')).resolves.toEqual({
      closedSessions: 1,
      revokedDevices: 0,
      revokedKeys: 0,
    });
    await http().get('/private').set('Cookie', cookie).expect(401);
    await login(PASSWORD).expect(401);
    await login('outra senha comprida').expect(204);
  });

  it('/auth/me responde com e sem sessão, e diz quando a sessão não é exigida', async () => {
    await http().get('/auth/me').expect(200, { required: true, authenticated: false });
    const cookie = await enter();
    await http()
      .get('/auth/me')
      .set('Cookie', cookie)
      .expect(200, { required: true, authenticated: true });
    process.env.AUTH_REQUIRED = 'false';
    await http().get('/auth/me').expect(200, { required: false, authenticated: false });
  });
});
