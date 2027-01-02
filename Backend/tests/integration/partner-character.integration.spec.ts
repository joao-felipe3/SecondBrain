/** Alguém querido como personagem da campanha (ADR-053). Sobe o `AppModule` contra um MongoDB em memória. */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { SavePartnerCharacterDto } from '@src/partner-character/partner-character.dto';

jest.setTimeout(120_000);

const webp = (tail = 'AAAA') => `data:image/webp;base64,UklGR${tail}`;
const art = (extra: object = {}) => ({
  avatar: webp('avatar'),
  face: webp('face'),
  portrait: webp('portrait'),
  idle: { sheet: webp('idle'), frames: 5, fps: 6 },
  gesture: { sheet: webp('gesture'), frames: 11, fps: 8 },
  anchor: { x: 64, y: 120, width: 42, height: 84 },
  ...extra,
});

describe('Personagem querido na campanha', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('partner');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    const conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });
  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });
  beforeEach(() => http.delete('/partner-character').expect(200));

  const put = (body: object) => http.put('/partner-character').send(body);
  const read = async () => (await http.get('/partner-character').expect(200)).body.partner;

  it('sem ninguém, responde vazio e pede a arte antes do nome', async () => {
    expect(await read()).toBeNull();
    await put({ name: 'Lia' }).expect(400);
    expect(await read()).toBeNull();
  });

  it('guarda, troca só o nome e as falas sem perder a arte, e remove tudo', async () => {
    await put({ name: ' Lia ', art: art() }).expect(200);
    expect(await read()).toEqual({ name: 'Lia', lines: [], wearing: false, art: art() });

    await put({ name: 'Lia', lines: [' Oi! ', '  '] }).expect(200);
    expect(await read()).toEqual({ name: 'Lia', lines: ['Oi!'], wearing: false, art: art() });

    // sem falas no corpo, as guardadas continuam
    await put({ name: 'Bia' }).expect(200);
    expect(await read()).toMatchObject({ name: 'Bia', lines: ['Oi!'] });

    await http.delete('/partner-character').expect(200);
    expect(await read()).toBeNull();
  });

  it('guarda as poses da cartógrafa e a cena do fim, e recusa o que não é WebP', async () => {
    const pose = { sheet: webp('pose'), frames: 10, fps: 5 };
    const full = art({ draw: pose, gather: pose, sit: pose, walk: pose, ending: webp('fim') });
    await put({ name: 'Lia', art: full }).expect(200);
    expect((await read()).art).toEqual(full);
    await put({ name: 'Lia', art: art({ ending: 'https://exemplo.com/a.webp' }) }).expect(400);
    await put({ name: 'Lia', art: art({ draw: { ...pose, frames: 99 } }) }).expect(400);
    expect((await read()).art).toEqual(full);
  });

  it('põe e tira o acessório sem mexer no resto', async () => {
    const accessory = {
      name: 'Flor',
      avatar: webp('a'),
      face: webp('f'),
      portrait: webp('p'),
      idle: webp('i'),
      gesture: webp('g'),
    };
    await put({ name: 'Lia', lines: ['Oi!'], art: art({ accessory }) }).expect(200);
    await put({ name: 'Lia', wearing: true }).expect(200);
    expect(await read()).toEqual({
      name: 'Lia',
      lines: ['Oi!'],
      wearing: true,
      art: art({ accessory }),
    });
    // mudar o nome não tira o acessório
    await put({ name: 'Bia' }).expect(200);
    expect(await read()).toMatchObject({ wearing: true });
    await put({ name: 'Bia', wearing: false }).expect(200);
    expect(await read()).toMatchObject({ wearing: false });

    const broken = art({ accessory: { ...accessory, idle: 'https://exemplo.com/a.webp' } });
    await put({ name: 'Bia', art: broken }).expect(400);
  });

  it('guarda as conversas reescritas e as mantém quando só o nome muda', async () => {
    const story = ['', ' (Noite.)\nOi! ', '', '', ''];
    await put({ name: 'Lia', art: art(), story }).expect(200);
    await put({ name: 'Bia' }).expect(200);
    expect((await read()).story).toEqual(['', '(Noite.)\nOi!', '', '', '']);
    await put({ name: 'Bia', story: [...story, 'a mais'] }).expect(400);
    await put({ name: 'Bia', story: ['a'.repeat(2001)] }).expect(400);
    await put({ name: 'Bia', story: [{ $ne: 1 }] }).expect(400);
  });

  it('recusa o que não é WebP embutido, arte incompleta e nome vazio', async () => {
    const bad = [
      { name: 'Lia', art: art({ avatar: 'https://exemplo.com/foto.webp' }) },
      { name: 'Lia', art: art({ face: 'data:image/svg+xml;base64,PHN2Zz4=' }) },
      { name: 'Lia', art: art({ portrait: `${webp()}) url(x` }) },
      { name: 'Lia', art: art({ idle: undefined }) },
      { name: 'Lia', art: art({ anchor: { x: 64, y: 120, width: 0, height: 84 } }) },
      { name: '   ', art: art() },
      { name: 'Lia', art: art(), lines: ['a'.repeat(161)] },
    ];
    for (const body of bad) expect((await put(body)).status).toBe(400);
    expect(await read()).toBeNull();
  });

  it('recusa imagem grande demais', async () => {
    const errorsFor = (length: number) =>
      validate(
        plainToInstance(SavePartnerCharacterDto, {
          name: 'Lia',
          art: art({ avatar: webp('A'.repeat(length)) }),
        }),
      );
    expect(await errorsFor(390_000)).toHaveLength(0);
    expect(await errorsFor(400_001)).toHaveLength(1);
  });
});
