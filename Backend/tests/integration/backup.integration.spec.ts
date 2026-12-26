/** Backup pelo app inteiro (Fase 17, Fatia 4): a rota cria um arquivo que restaura, e a falha vira alerta. */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mongo } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as request from 'supertest';
import { restoreDatabase } from '../../src/backup/backup-database';
import { listBackups } from '../../src/backup/backup-folder';
import type { BackupStatus } from '../../src/backup/daily-backup.service';
import { BackupFailedEvent, DomainEventBus, DomainEvents } from '../../src/shared/events';
import { AlertsService } from '../../src/tasks/services/monitoring';

jest.setTimeout(180_000);

const SECRET = 'uma senha de backup bem comprida';

describe('Backup no app inteiro', () => {
  const env = { ...process.env };
  let server: MongoMemoryServer;
  let folder: string;
  let app: INestApplication;

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    folder = await mkdtemp(join(tmpdir(), 'sb-app-'));
    process.env.MONGODB_URI = server.getUri('app');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    process.env.BACKUP_DIR = folder;
    process.env.BACKUP_PASSPHRASE = SECRET;
    delete process.env.REDIS_URL;
    const { AppModule } = await import('../../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await server?.stop();
    await rm(folder, { recursive: true, force: true });
    process.env = env;
  });

  it('"Fazer uma agora" cria um arquivo que restaura num banco vazio', async () => {
    const api = request(app.getHttpServer() as Parameters<typeof request>[0]);
    const before = (await api.get('/backup').expect(200)).body as BackupStatus;
    expect(before).toMatchObject({ enabled: true, lastAt: null });

    const after = (await api.post('/backup').expect(201)).body as BackupStatus;
    expect(after).toMatchObject({ failing: false, lastAt: expect.any(String) as string });

    const [name] = await listBackups(folder);
    const client = await new mongo.MongoClient(server.getUri()).connect();
    try {
      const restored = await restoreDatabase(join(folder, name), SECRET, client.db('restaurado'));
      expect(restored.length).toBeGreaterThan(20);
    } finally {
      await client.close();
    }
  });

  it('a falha aparece no painel de alertas', async () => {
    app.get(DomainEventBus).publish(DomainEvents.BackupFailed, new BackupFailedEvent('default-user'));
    const alerts = app.get(AlertsService, { strict: false });
    const deadline = Date.now() + 10_000;
    let found = await alerts.listAlerts({ userId: 'default-user' });
    while (found.length === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      found = await alerts.listAlerts({ userId: 'default-user' });
    }
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain('cópia de segurança');
  });
});
