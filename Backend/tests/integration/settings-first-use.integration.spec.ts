/** O primeiro uso num banco vazio: pedidos simultâneos não podem criar duas configurações. */
import { Test } from '@nestjs/testing';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { Settings, SettingsSchema } from '@src/settings/settings.schema';
import { SettingsService } from '@src/settings/settings.service';

jest.setTimeout(120_000);

it('pedidos juntos no primeiro uso criam uma configuração só, e a escolha da pessoa vale', async () => {
  const mongo = await MongoMemoryServer.create();
  const module = await Test.createTestingModule({
    imports: [
      MongooseModule.forRoot(mongo.getUri('settings-first-use')),
      MongooseModule.forFeature([{ name: Settings.name, schema: SettingsSchema }]),
    ],
    providers: [SettingsService],
  }).compile();
  const service = module.get(SettingsService);
  const rows = module.get<Connection>(getConnectionToken()).collection('settings');
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  try {
    for (let i = 0; i < 100; i += 1) {
      const user = `u${i}`;
      await Promise.all([
        wait(i % 5).then(() => service.getSettings(user)),
        service.updateSettings(user, { progressSources: { github: true } }),
        service.getSettings(user),
      ]);
      expect(await rows.countDocuments({ userId: user })).toBe(1);
      expect((await service.getSettings(user)).progressSources?.github).toBe(true);
    }
  } finally {
    await module.close();
    await mongo.stop();
  }
});

it('quem desligou a IA no limite antigo do Quick Add continua com a IA do plano desligada até escolher de novo', async () => {
  const mongo = await MongoMemoryServer.create();
  const module = await Test.createTestingModule({
    imports: [
      MongooseModule.forRoot(mongo.getUri('settings-plan-ai')),
      MongooseModule.forFeature([{ name: Settings.name, schema: SettingsSchema }]),
    ],
    providers: [SettingsService],
  }).compile();
  const service = module.get(SettingsService);
  const rows = module.get<Connection>(getConnectionToken()).collection('settings');
  try {
    await rows.insertMany([
      { userId: 'off', quickAddAiMaxPerDay: 0 },
      { userId: 'on', quickAddAiMaxPerDay: 30 },
    ]);
    expect((await service.getSettings('off')).dayPlanAiEnabled).toBe(false);
    expect((await service.getSettings('on')).dayPlanAiEnabled).toBe(true);
    expect((await service.getSettings('novo')).dayPlanAiEnabled).toBe(true);
    // mudar outra coisa não religa; escolher de novo vale
    expect((await service.updateSettings('off', { wipLimit: 5 })).dayPlanAiEnabled).toBe(false);
    await service.updateSettings('off', { dayPlanAiEnabled: true });
    expect((await service.getSettings('off')).dayPlanAiEnabled).toBe(true);
  } finally {
    await module.close();
    await mongo.stop();
  }
});
