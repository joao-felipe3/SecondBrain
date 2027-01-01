jest.mock('web-push', () => ({
  setVapidDetails: jest.fn(),
  sendNotification: jest.fn(async () => ({ statusCode: 201 })),
}));

import * as webPush from 'web-push';
import { isInQuietHours } from '../../../src/notifications-push/rules/quiet-hours.util';
import { PushService } from '../../../src/notifications-push/push.service';
import {
  computeRogueliteRetreat,
  computeThreatLevel,
} from '../../../src/combat/rules/threat-roguelite.util';
import { ThreatScannerService } from '../../../src/combat/services/threat-scanner.service';
import { RogueliteService } from '../../../src/combat/services/roguelite.service';
import { absencesOf } from '../helpers/absences';

describe('Threat_Level, Web Push Quiet Hours & Roguelite (Fase 10, Fatia 4)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Threat_Level & ThreatScannerService', () => {
    it('computes Threat_Level = 1 / Dias_Para_Deadline and marks < 24h as fury', () => {
      const now = new Date('2026-12-10T12:00:00Z');
      const in2Days = new Date('2026-12-12T12:00:00Z');
      const far = computeThreatLevel(in2Days, now);
      expect(far.threatLevel).toBe(0.5);
      expect(far.inFury).toBe(false);
      expect(far.sanityDrain).toBe(0);

      const in12Hours = new Date('2026-12-11T00:00:00Z');
      const near = computeThreatLevel(in12Hours, now);
      expect(near.threatLevel).toBe(2);
      expect(near.inFury).toBe(true);
      expect(near.sanityDrain).toBe(4);
    });

    it('drains sanity once per task/day and sends push alert when furious', async () => {
      const now = new Date('2026-12-10T12:00:00Z');
      const tasks = {
        find: jest.fn(async () => [
          {
            _id: 't-1',
            name: 'Entregar relatório',
            kind: 'quest',
            status: 'todo',
            deadline: new Date('2026-12-10T18:00:00Z'),
          },
          {
            _id: 't-upkeep',
            name: 'Lavar louça',
            kind: 'upkeep',
            status: 'todo',
            deadline: new Date('2026-12-10T18:00:00Z'),
          },
        ]),
      };
      const seenKeys = new Set<string>();
      const ledger = {
        getState: jest.fn(async () => ({ tzOffsetMinutes: 0, extra: { sanity: 80 } })),
        setExtra: jest.fn(async () => undefined),
        record: jest.fn(async (input: { idempotencyKey: string }) => {
          if (seenKeys.has(input.idempotencyKey)) return null;
          seenKeys.add(input.idempotencyKey);
          return { totals: {} };
        }),
      };
      const settingsService = {
        getSettings: jest.fn(async () => ({
          gamificationEnabled: true,
          gamificationPaused: false,
          gentleMode: false,
          penaltiesEnabled: true,
        })),
      };
      const push = {
        sendPush: jest.fn(async () => ({ sent: 1, deferred: false })),
      };

      const scanner = new ThreatScannerService(
        tasks as never,
        { find: async () => [] } as never,
        ledger as never,
        settingsService as never,
        push as never,
        absencesOf(),
      );

      const first = await scanner.scanNow('default-user', now);
      expect(first.furiousTasks).toHaveLength(1);
      expect(first.drainedSanity).toBeGreaterThan(0);
      expect(first.alertsSent).toBe(1);
      expect(push.sendPush).toHaveBeenCalledWith(
        'default-user',
        expect.objectContaining({
          title: 'O Golem está em fúria! Defenda-se!',
          discreet: { body: '1 missão vence em menos de 24h.', tag: 'threat' },
        }),
        now,
      );

      // Segundo scan no mesmo dia não drena nem alerta novamente
      const second = await scanner.scanNow('default-user', now);
      expect(second.drainedSanity).toBe(0);
      expect(second.alertsSent).toBe(0);
    });

    // a troca de classe grava em `extra.classId` (CharacterService.switchClass)
    it.each([
      ['guardian', 9],
      ['rogue', 11],
      ['mage', 15],
    ])('a classe %s perde %i de Sanidade com o prazo em cima da hora', async (classId, expected) => {
      const now = new Date('2026-12-10T12:00:00Z');
      const setExtra = jest.fn(async () => undefined);
      const scanner = new ThreatScannerService(
        {
          find: async () => [
            {
              _id: 't-1',
              name: 'Entregar relatório',
              kind: 'quest',
              status: 'todo',
              deadline: new Date('2026-12-10T12:30:00Z'),
            },
          ],
        } as never,
        { find: async () => [] } as never,
        {
          getState: async () => ({ tzOffsetMinutes: 0, extra: { sanity: 100, classId } }),
          setExtra,
          record: async () => ({ totals: {} }),
        } as never,
        { getSettings: async () => ({ penaltiesEnabled: true }) } as never,
        { sendPush: async () => ({ sent: 0, deferred: false }) } as never,
        absencesOf(),
      );

      expect((await scanner.scanNow('default-user', now)).drainedSanity).toBe(expected);
      expect(setExtra).toHaveBeenCalledWith('default-user', { sanity: 100 - expected });
    });

    it('não cobra a tarefa guardada, arquivada, pausada ou de projeto encerrado', async () => {
      const late = { kind: 'quest', status: 'todo', deadline: new Date('2026-12-08T12:00:00Z') };
      const sendPush = jest.fn(async () => ({ sent: 1, deferred: false }));
      const scanner = new ThreatScannerService(
        {
          find: async () => [
            { _id: 'aberta', name: 'Aberta', project: 'p-ativo', ...late },
            { _id: 'guardada', name: 'Guardada', shelf: 'parked', ...late },
            { _id: 'arquivada', name: 'Arquivada', shelf: 'archived', ...late },
            { _id: 'pausada', name: 'Pausada', shelf: 'paused', ...late },
            { _id: 'encerrada', name: 'Encerrada', project: 'p-encerrado', ...late },
          ],
        } as never,
        {
          find: async () => [
            { id: 'p-ativo', status: 'active' },
            { id: 'p-encerrado', status: 'archived' },
          ],
        } as never,
        {
          getState: async () => ({ tzOffsetMinutes: 0, extra: { sanity: 100 } }),
          setExtra: async () => undefined,
          record: async () => ({ totals: {} }),
        } as never,
        { getSettings: async () => ({ penaltiesEnabled: true }) } as never,
        { sendPush } as never,
        absencesOf(),
      );

      const scan = await scanner.scanNow('default-user', new Date('2026-12-10T12:00:00Z'));
      expect(scan.furiousTasks.map((t) => t.taskId)).toEqual(['aberta']);
      expect(sendPush).toHaveBeenCalledTimes(1);
    });

    it('não cobra na ausência, e o prazo que caiu nela vale no dia da volta', async () => {
      const sendPush = jest.fn(async () => ({ sent: 1, deferred: false }));
      const scanner = new ThreatScannerService(
        {
          find: async () => [
            {
              _id: 't-1',
              name: 'Relatório',
              kind: 'quest',
              status: 'todo',
              deadline: new Date('2026-12-08T12:00:00Z'),
            },
          ],
        } as never,
        { find: async () => [] } as never,
        {
          getState: async () => ({ tzOffsetMinutes: 180, extra: { sanity: 100 } }),
          setExtra: async () => undefined,
          record: async () => ({ totals: {} }),
        } as never,
        { getSettings: async () => ({ penaltiesEnabled: true }) } as never,
        { sendPush } as never,
        absencesOf([{ from: '2026-12-07', to: '2026-12-10' }]),
      );

      const away = await scanner.scanNow('default-user', new Date('2026-12-09T12:00:00Z'));
      expect(away).toMatchObject({ drainedSanity: 0, alertsSent: 0, furiousTasks: [] });
      expect(sendPush).not.toHaveBeenCalled();

      // no dia 11, faltam 14 h para o fim do dia: pesa pouco, e não como quem está 3 dias atrasado
      const back = await scanner.scanNow('default-user', new Date('2026-12-11T13:00:00Z'));
      expect(back.furiousTasks).toEqual([expect.objectContaining({ sanityDrain: 3 })]);
    });
  });

  describe('Quiet Hours & PushService', () => {
    it('reads routine sleep blocks (including overnight) for Quiet Hours', () => {
      // Sono 23:00 (1380) por 8h (480 min -> até 07:00 do dia seguinte)
      const sleepBlocks = [
        { daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startMinute: 23 * 60, durationMinutes: 8 * 60 },
      ];
      const at0200 = new Date('2026-12-10T02:00:00Z');
      const at1400 = new Date('2026-12-10T14:00:00Z');

      expect(
        isInQuietHours({
          now: at0200,
          settings: { quietHoursUseRoutineSleep: true },
          sleepBlocks,
        }),
      ).toBe(true);

      expect(
        isInQuietHours({
          now: at1400,
          settings: { quietHoursUseRoutineSleep: true },
          sleepBlocks,
        }),
      ).toBe(false);
    });

    it('respects opt-in and quiet hours when sending web-push', async () => {
      process.env.VAPID_PUBLIC_KEY = 'pub-test';
      process.env.VAPID_PRIVATE_KEY = 'priv-test';

      const subModel = {
        find: jest.fn(() => ({
          lean: () => ({
            exec: async () => [
              { _id: 's1', endpoint: 'https://push.test/1', keys: { p256dh: 'a', auth: 'b' } },
            ],
          }),
        })),
      };
      let settingsData = {
        privateMode: false,
        pushNotificationsEnabled: false,
        silenceNotifications: false,
        quietHoursUseRoutineSleep: true,
        quietHoursStart: 22 * 60,
        quietHoursEnd: 7 * 60,
      };
      const settingsService = { getSettings: jest.fn(async () => settingsData) };
      const routineService = {
        list: jest.fn(async () => [
          {
            kind: 'sleep',
            daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
            startMinute: 23 * 60,
            durationMinutes: 480,
          },
        ]),
      };

      const service = new PushService(
        subModel as never,
        settingsService as never,
        routineService as never,
        absencesOf(),
      );

      // Opt-out por padrão
      const optOut = await service.sendPush(
        'default-user',
        { title: 'Oi', body: 'Teste' },
        new Date('2026-12-10T14:00:00Z'),
      );
      expect(optOut).toEqual({ sent: 0, deferred: false, reason: 'opt-out' });

      // Opt-in ligado, mas em horário de sono
      settingsData = { ...settingsData, pushNotificationsEnabled: true };
      const quiet = await service.sendPush(
        'default-user',
        { title: 'Oi', body: 'Teste' },
        new Date('2026-12-10T02:00:00Z'),
      );
      expect(quiet).toEqual({ sent: 0, deferred: true, reason: 'quiet-hours' });

      // Opt-in ligado fora do sono -> envia via web-push
      const sent = await service.sendPush(
        'default-user',
        { title: 'Oi', body: 'Teste' },
        new Date('2026-12-10T14:00:00Z'),
      );
      expect(sent).toEqual({ sent: 1, deferred: false });
      expect(webPush.sendNotification).toHaveBeenCalledTimes(1);

      // o texto discreto só sai no modo privado, e nunca junto com o outro
      const payload = {
        title: 'Prazo',
        body: '"Terapia" vence hoje.',
        tag: 't-1',
        discreet: { body: '1 missão vence hoje.', tag: 't' },
      };
      const at1400 = new Date('2026-12-10T14:00:00Z');
      const last = () =>
        JSON.parse(jest.mocked(webPush.sendNotification).mock.calls.at(-1)![1] as string) as unknown;
      await service.sendPush('default-user', payload, at1400);
      expect(last()).toEqual({ title: 'Prazo', body: '"Terapia" vence hoje.', tag: 't-1' });
      settingsData = { ...settingsData, privateMode: true };
      await service.sendPush('default-user', payload, at1400);
      expect(last()).toEqual({
        title: 'Prazo',
        body: '1 missão vence hoje.',
        tag: 't',
        data: { plain: true },
      });
    });
  });

  describe('RogueliteService (Recuo ao Acampamento)', () => {
    it('restores 70% HP & Sanity, +25% boss regen, and preserves permanent progress', async () => {
      const plan = computeRogueliteRetreat({ hp: 0, sanity: 40, bossCurrentHp: 400, bossMaxHp: 1000 });
      expect(plan.shouldTrigger).toBe(true);
      expect(plan.restoredHp).toBe(70);
      expect(plan.restoredSanity).toBe(70);
      expect(plan.nextBossHp).toBe(650);

      const ledger = {
        getState: jest.fn(async () => ({
          hp: 0,
          extra: { sanity: 30 },
          xp: 1200,
          coins: 300,
          tzOffsetMinutes: 0,
        })),
        setExtra: jest.fn(async () => undefined),
        record: jest.fn(async () => ({ totals: {} })),
      };
      const settingsService = {
        getSettings: jest.fn(async () => ({ rogueliteEnabled: true, gentleMode: false })),
      };
      const push = { sendPush: jest.fn(async () => ({ sent: 0, deferred: false })) };
      const sessionModel = {
        findOne: jest.fn(() => ({ exec: async () => ({ entityId: 'ent-1' }) })),
      };
      const entity = {
        _id: 'ent-1',
        status: 'active',
        currentHp: 400,
        maxHp: 1000,
        save: jest.fn(async () => undefined),
      };
      const entityModel = {
        findById: jest.fn(() => ({ exec: async () => entity })),
      };

      const service = new RogueliteService(
        ledger as never,
        settingsService as never,
        push as never,
        sessionModel as never,
        entityModel as never,
      );

      const res = await service.evaluateAndRetreat('default-user', new Date('2026-12-10T15:00:00Z'));
      expect(res.triggered).toBe(true);
      expect(res.restoredHp).toBe(70);
      expect(res.restoredSanity).toBe(70);
      expect(res.bossRegenAmount).toBe(250);
      expect(entity.currentHp).toBe(650);
      expect(ledger.setExtra).toHaveBeenCalledWith(
        'default-user',
        expect.objectContaining({ sanity: 70, smallWinsUntil: null, anchorComboUntil: null }),
      );
      expect(ledger.record).toHaveBeenCalledWith(
        expect.objectContaining({
          deltas: { hp: 70 },
        }),
      );
    });
  });
});
