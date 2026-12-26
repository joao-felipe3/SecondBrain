import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { BackupController } from '@src/backup/backup.controller';
import { backupName, listBackups } from '@src/backup/backup-folder';
import { DailyBackupService, lastBackupTime } from '@src/backup/daily-backup.service';

jest.setTimeout(120_000);

describe('backup diário', () => {
  const env = { ...process.env };
  const bus = { publish: jest.fn() };
  let server: MongoMemoryServer;
  let connection: mongoose.Connection;
  let folder: string;
  let service: DailyBackupService;

  const at = (day: number, hour: number) => new Date(2026, 11, day, hour);

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(server.getUri('diario')).asPromise();
    await connection.collection('tarefas').insertOne({ titulo: 'uma' });
  });
  afterAll(async () => {
    await connection.close();
    await server.stop();
    process.env = env;
  });
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'sb-diario-'));
    process.env.BACKUP_DIR = folder;
    process.env.BACKUP_PASSPHRASE = 'uma senha de backup bem comprida';
    bus.publish.mockClear();
    service = new DailyBackupService(connection, bus as never);
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  it('o horário do dia é às 3 h; antes disso ainda vale o de ontem', () => {
    expect(lastBackupTime(at(26, 2))).toEqual(at(25, 3));
    expect(lastBackupTime(at(26, 3))).toEqual(at(26, 3));
    expect(lastBackupTime(at(26, 23))).toEqual(at(26, 3));
  });

  it('faz um por dia, mesmo que o servidor reinicie ou estivesse desligado às 3 h', async () => {
    await service.tick(at(26, 10));
    await service.tick(at(26, 11));
    await new DailyBackupService(connection, bus as never).tick(at(27, 2));
    expect(await listBackups(folder)).toEqual([backupName(at(26, 10))]);

    await service.tick(at(27, 3));
    expect(await listBackups(folder)).toHaveLength(2);
    expect(await service.status()).toMatchObject({
      enabled: true,
      lastAt: at(27, 3).toISOString(),
      sizeBytes: expect.any(Number) as number,
      keepDays: 30,
      failing: false,
    });
  });

  it('cria a pasta se ela ainda não existe', async () => {
    process.env.BACKUP_DIR = join(folder, 'nova');
    await service.tick(at(26, 10));
    expect(await listBackups(join(folder, 'nova'))).toHaveLength(1);
  });

  it('dois pedidos ao mesmo tempo dividem o mesmo backup', async () => {
    await Promise.all([service.backupNow(at(26, 10)), service.backupNow(at(26, 11))]);
    expect(await readdir(folder)).toEqual([backupName(at(26, 10))]);
  });

  it('avisa na terceira falha seguida, uma vez por dia, e volta sozinho', async () => {
    const blocked = join(folder, 'arquivo');
    await writeFile(blocked, 'não é uma pasta');
    process.env.BACKUP_DIR = blocked;
    await service.tick(at(26, 3));
    await service.tick(at(26, 4));
    expect(bus.publish).not.toHaveBeenCalled();
    expect((await service.status()).failing).toBe(true);
    await service.tick(at(26, 5));
    await service.tick(at(26, 6));
    expect(bus.publish).toHaveBeenCalledTimes(1);
    expect(bus.publish).toHaveBeenCalledWith('backup.failed', expect.anything());
    await service.tick(at(27, 6));
    expect(bus.publish).toHaveBeenCalledTimes(2);

    process.env.BACKUP_DIR = folder;
    await service.tick(at(27, 7));
    expect(await service.status()).toMatchObject({ failing: false, lastAt: at(27, 7).toISOString() });
  });

  it('senha curta ou faltando conta como falha, sem criar arquivo aberto', async () => {
    for (const passphrase of ['curta', '']) {
      process.env.BACKUP_PASSPHRASE = passphrase;
      expect(await service.backupNow()).toBe(false);
    }
    expect(await readdir(folder)).toEqual([]);
  });

  it('apaga o que sobrou de um servidor desligado no meio, menos o de hoje', async () => {
    const old = `${backupName(at(24, 3))}.incompleto`;
    const recent = `${backupName(at(26, 9))}.incompleto`;
    for (const name of [old, recent]) await writeFile(join(folder, name), 'x');
    await service.tick(at(26, 10));
    expect(await readdir(folder)).toEqual([recent, backupName(at(26, 10))].sort());
  });

  it('o banco de teste não entra na pasta das cópias de verdade', async () => {
    process.env.REAL_DATABASE = 'false';
    expect(await service.status()).toMatchObject({ enabled: false, lastAt: null });
    expect(await service.backupNow(at(26, 10))).toBe(false);
    delete process.env.REAL_DATABASE;
    expect(await readdir(folder)).toEqual([]);
  });

  it('sem pasta configurada, diz que está desligado e não faz nada', async () => {
    delete process.env.BACKUP_DIR;
    expect(await new BackupController(service).create()).toEqual({
      enabled: false,
      lastAt: null,
      sizeBytes: null,
      keepDays: 30,
      failing: false,
    });
    expect(bus.publish).not.toHaveBeenCalled();
  });
});
