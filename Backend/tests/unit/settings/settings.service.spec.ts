import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  SettingsService,
  clampSetting,
  sanitizeSavedViews,
} from '../../../src/settings/settings.service';
import { PRODUCTIVITY_LIMITS, SETTINGS_DEFAULTS } from '../../../src/settings/settings.defaults';
import { Settings } from '../../../src/settings/settings.schema';

describe('SettingsService', () => {
  let service: SettingsService;
  let mockModel: {
    findOne: jest.Mock;
    create: jest.Mock;
    findOneAndUpdate: jest.Mock;
  };

  beforeEach(async () => {
    mockModel = {
      findOne: jest.fn(),
      create: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        {
          provide: getModelToken(Settings.name),
          useValue: mockModel,
        },
      ],
    }).compile();

    service = module.get<SettingsService>(SettingsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getSettings', () => {
    it('should return existing settings', async () => {
      const userId = 'test-user';
      const existingSettings = {
        userId,
        silenceNotifications: true,
        soundEnabled: false,
        notificationTimeBeforeDueMinutes: 20,
      };

      mockModel.findOne.mockResolvedValue(existingSettings);

      const result = await service.getSettings(userId);
      expect(result).toEqual(existingSettings);
      expect(mockModel.findOne).toHaveBeenCalledWith({ userId });
    });

    it('should create default settings if not found', async () => {
      const userId = 'new-user';
      const defaultSettings = {
        userId,
        silenceNotifications: false,
        soundEnabled: true,
        notificationTimeBeforeDueMinutes: 10,
      };

      mockModel.findOne.mockResolvedValue(null);
      mockModel.create.mockResolvedValue(defaultSettings);

      const result = await service.getSettings(userId);
      expect(result).toEqual(defaultSettings);
      expect(mockModel.create).toHaveBeenCalled();
    });
  });

  describe('updateSettings', () => {
    it('should update settings with upsert', async () => {
      const userId = 'test-user';
      const updateDto = { silenceNotifications: true };
      const updatedSettings = {
        userId,
        silenceNotifications: true,
        soundEnabled: true,
        notificationTimeBeforeDueMinutes: 10,
      };

      mockModel.findOneAndUpdate.mockResolvedValue(updatedSettings);

      const result = await service.updateSettings(userId, updateDto);
      expect(result).toEqual(updatedSettings);
      expect(mockModel.findOneAndUpdate).toHaveBeenCalledWith(
        { userId: String(userId) },
        { $set: updateDto },
        {
          returnDocument: 'after',
          upsert: true,
        },
      );
    });

    it('should update multiple settings fields', async () => {
      const userId = 'test-user';
      const updateDto = {
        silenceNotifications: true,
        soundEnabled: false,
        notificationTimeBeforeDueMinutes: 30,
      };
      const updatedSettings = { userId, ...updateDto };

      mockModel.findOneAndUpdate.mockResolvedValue(updatedSettings);

      const result = await service.updateSettings(userId, updateDto);
      expect(result).toEqual(updatedSettings);
    });
  });

  describe('toggleSilenceNotifications', () => {
    it('should toggle silence notifications from false to true', async () => {
      const userId = 'test-user';
      const currentSettings = {
        userId,
        silenceNotifications: false,
        soundEnabled: true,
        notificationTimeBeforeDueMinutes: 10,
      };
      const toggledSettings = {
        ...currentSettings,
        silenceNotifications: true,
      };

      mockModel.findOne.mockResolvedValue(currentSettings);
      mockModel.findOneAndUpdate.mockResolvedValue(toggledSettings);

      const result = await service.toggleSilenceNotifications(userId);
      expect(result.silenceNotifications).toBe(true);
    });

    it('should toggle silence notifications from true to false', async () => {
      const userId = 'test-user';
      const currentSettings = {
        userId,
        silenceNotifications: true,
        soundEnabled: false,
        notificationTimeBeforeDueMinutes: 10,
      };
      const toggledSettings = {
        ...currentSettings,
        silenceNotifications: false,
      };

      mockModel.findOne.mockResolvedValue(currentSettings);
      mockModel.findOneAndUpdate.mockResolvedValue(toggledSettings);

      const result = await service.toggleSilenceNotifications(userId);
      expect(result.silenceNotifications).toBe(false);
    });
  });

  describe('isSilenced', () => {
    it('should return true if notifications are silenced', async () => {
      const userId = 'test-user';
      const settings = {
        userId,
        silenceNotifications: true,
        soundEnabled: false,
        notificationTimeBeforeDueMinutes: 10,
      };

      mockModel.findOne.mockResolvedValue(settings);

      const result = await service.isSilenced(userId);
      expect(result).toBe(true);
    });

    it('should return false if notifications are not silenced', async () => {
      const userId = 'test-user';
      const settings = {
        userId,
        silenceNotifications: false,
        soundEnabled: true,
        notificationTimeBeforeDueMinutes: 10,
      };

      mockModel.findOne.mockResolvedValue(settings);

      const result = await service.isSilenced(userId);
      expect(result).toBe(false);
    });
  });

  describe('productivity defaults', () => {
    it('should create new users with every default, including the productivity ones', async () => {
      mockModel.findOne.mockResolvedValue(null);
      mockModel.create.mockImplementation(async (doc) => doc);

      await service.getSettings('new-user');

      expect(mockModel.create).toHaveBeenCalledWith({ userId: 'new-user', ...SETTINGS_DEFAULTS });
      expect(SETTINGS_DEFAULTS).toMatchObject({
        wipLimit: 3,
        pomodoroFocusMin: 25,
        pomodoroShortBreakMin: 5,
        pomodoroLongBreakMin: 15,
        idleMinutes: 30,
        dailyCapacityMinutes: 240,
        deadlineReminderHour: 9,
        shutdownHour: 22,
        deadlineReminderLeadDays: 0,
        planWeightDeadline: 100,
        planWeightPriority: 100,
        planWeightWave: 100,
        planWeightDependencies: 100,
        minimalToday: true,
        dayPlanAiEnabled: true,
        notifyDeadline: true,
        notifyIdle: false,
        notifyShutdown: true,
        notifySessionEnd: true,
        lastWeeklyReviewAt: null,
      });
    });

    it('should keep every default inside its own limits', () => {
      for (const [key, { min, max }] of Object.entries(PRODUCTIVITY_LIMITS)) {
        const value = SETTINGS_DEFAULTS[key as keyof typeof SETTINGS_DEFAULTS] as number;
        expect(value).toBeGreaterThanOrEqual(min);
        expect(value).toBeLessThanOrEqual(max);
      }
    });
  });

  describe('pesos do plano e Hoje curto', () => {
    it('os pesos ficam entre 0 e 200; a alternância é booleana', () => {
      expect(clampSetting('planWeightDeadline', -10)).toBe(0);
      expect(clampSetting('planWeightPriority', 999)).toBe(200);
      expect(clampSetting('planWeightWave', 150.4)).toBe(150);
      expect(clampSetting('planWeightDependencies', 'x')).toBeUndefined();
    });

    it('grava pesos e a alternância, descartando o que não serve', async () => {
      mockModel.findOneAndUpdate.mockImplementation(async (_f, update) => update.$set);
      const out = await service.updateSettings('u', {
        planWeightDeadline: 300,
        planWeightWave: 50,
        minimalToday: false,
        dayPlanAiEnabled: false,
      });
      expect(out).toEqual({
        planWeightDeadline: 200,
        planWeightWave: 50,
        minimalToday: false,
        dayPlanAiEnabled: false,
      });
      const bad = await service.updateSettings('u', { minimalToday: 'não', dayPlanAiEnabled: 0 } as any);
      expect(bad).toEqual({});
    });
  });

  describe('clampSetting', () => {
    it('should round and clamp to the limits of the field', () => {
      expect(clampSetting('pomodoroFocusMin', 25.4)).toBe(25);
      expect(clampSetting('pomodoroFocusMin', 25.6)).toBe(26);
      expect(clampSetting('pomodoroFocusMin', 0)).toBe(1);
      expect(clampSetting('pomodoroFocusMin', 999)).toBe(120);
      expect(clampSetting('dailyCapacityMinutes', 10)).toBe(30);
      expect(clampSetting('idleMinutes', 241)).toBe(240);
    });

    it('should accept 0 for the dungeon AI limit (it turns the AI off) and cap it at 500', () => {
      expect(clampSetting('rpgAiMaxPerDay', 0)).toBe(0);
      expect(clampSetting('rpgAiMaxPerDay', -3)).toBe(0);
      expect(clampSetting('rpgAiMaxPerDay', 501)).toBe(500);
    });

    it('should keep the reminder hour in 0 to 23 and the lead days in 0 or 1', () => {
      expect([
        clampSetting('deadlineReminderHour', -1),
        clampSetting('deadlineReminderHour', 0),
      ]).toEqual([0, 0]);
      expect([
        clampSetting('deadlineReminderHour', 23),
        clampSetting('deadlineReminderHour', 24),
      ]).toEqual([23, 23]);
      expect([
        clampSetting('deadlineReminderLeadDays', 0),
        clampSetting('deadlineReminderLeadDays', 1),
      ]).toEqual([0, 1]);
      expect(clampSetting('deadlineReminderLeadDays', 2)).toBe(1);
      expect(clampSetting('deadlineReminderLeadDays', -1)).toBe(0);
    });

    it('should accept 0 for the WIP limit (it turns the limit off)', () => {
      expect(clampSetting('wipLimit', 0)).toBe(0);
      expect(clampSetting('wipLimit', -4)).toBe(0);
      expect(clampSetting('wipLimit', 21)).toBe(20);
    });

    it('should ignore values that are not finite numbers', () => {
      expect(clampSetting('wipLimit', '3')).toBeUndefined();
      expect(clampSetting('wipLimit', NaN)).toBeUndefined();
      expect(clampSetting('wipLimit', Infinity)).toBeUndefined();
      expect(clampSetting('wipLimit', null)).toBeUndefined();
      expect(clampSetting('wipLimit', undefined)).toBeUndefined();
    });
  });

  describe('updateSettings (productivity fields)', () => {
    const setOf = async (dto: any) => {
      mockModel.findOneAndUpdate.mockResolvedValue({});
      await service.updateSettings('u1', dto);
      return mockModel.findOneAndUpdate.mock.calls.at(-1)![1].$set;
    };

    it('should save the numeric fields clamped and rounded', async () => {
      expect(
        await setOf({
          wipLimit: 5,
          pomodoroFocusMin: 50,
          pomodoroShortBreakMin: 500,
          pomodoroLongBreakMin: 20,
          idleMinutes: 0,
          dailyCapacityMinutes: 480,
        }),
      ).toEqual({
        wipLimit: 5,
        pomodoroFocusMin: 50,
        pomodoroShortBreakMin: 60,
        pomodoroLongBreakMin: 20,
        idleMinutes: 1,
        dailyCapacityMinutes: 480,
      });
    });

    it('should save the notification toggles, including false', async () => {
      expect(await setOf({ notifyDeadline: false, notifyIdle: true })).toEqual({
        notifyDeadline: false,
        notifyIdle: true,
      });
    });

    it('should drop fields with the wrong type instead of saving them', async () => {
      expect(
        await setOf({ wipLimit: '3', notifyIdle: 'yes', idleMinutes: null, unknownField: 1 }),
      ).toEqual({});
    });

    it('should convert the weekly review date, clear it with null and ignore bad dates', async () => {
      const saved = await setOf({ lastWeeklyReviewAt: '2026-12-06T10:00:00.000Z' });
      expect(saved.lastWeeklyReviewAt).toEqual(new Date('2026-12-06T10:00:00.000Z'));
      expect(await setOf({ lastWeeklyReviewAt: null })).toEqual({ lastWeeklyReviewAt: null });
      expect(await setOf({ lastWeeklyReviewAt: 'not-a-date' })).toEqual({});
    });

    it('should not touch the older fields when only new ones are sent', async () => {
      const saved = await setOf({ wipLimit: 2 });
      expect(Object.keys(saved)).toEqual(['wipLimit']);
    });
  });

  describe('sanitizeSavedViews', () => {
    const view = (over: Record<string, unknown> = {}) => ({
      id: 'v1',
      name: 'Hoje',
      filters: { dueFilter: 'today', statusFilter: 'todo' },
      sort: { key: 'deadline', direction: 'desc' },
      ...over,
    });

    it('should keep a well formed view as it is', () => {
      expect(sanitizeSavedViews([view()])).toEqual([view()]);
    });

    it('should return an empty list when the input is not a list', () => {
      expect(sanitizeSavedViews(undefined)).toEqual([]);
      expect(sanitizeSavedViews('x')).toEqual([]);
      expect(sanitizeSavedViews({})).toEqual([]);
    });

    it('should trim names and drop views with empty, long or missing names and ids', () => {
      expect(sanitizeSavedViews([view({ name: '  Foco  ' })])[0].name).toBe('Foco');
      expect(sanitizeSavedViews([view({ name: '   ' })])).toEqual([]);
      expect(sanitizeSavedViews([view({ name: 'x'.repeat(41) })])).toEqual([]);
      expect(sanitizeSavedViews([view({ name: 'x'.repeat(40) })])).toHaveLength(1);
      expect(sanitizeSavedViews([view({ name: 5 })])).toEqual([]);
      expect(sanitizeSavedViews([view({ id: '' })])).toEqual([]);
      expect(sanitizeSavedViews([view({ id: 'i'.repeat(65) })])).toEqual([]);
      expect(sanitizeSavedViews([null, 3, 'x', view()])).toHaveLength(1);
    });

    it('should drop repeated ids and repeated names (any case)', () => {
      expect(sanitizeSavedViews([view(), view({ name: 'Outra' })])).toHaveLength(1); // mesmo id
      expect(sanitizeSavedViews([view(), view({ id: 'v2', name: 'HOJE' })])).toHaveLength(1); // mesmo nome
      expect(sanitizeSavedViews([view(), view({ id: 'v2', name: 'Amanhã' })])).toHaveLength(2);
    });

    it('should keep only known filters with short non empty text values', () => {
      const out = sanitizeSavedViews([
        view({
          filters: {
            projectFilter: 'p1',
            dueFilter: '',
            statusFilter: 5,
            typeFilter: 'x'.repeat(65),
            inventado: 'sim',
          },
        }),
      ]);
      expect(out[0].filters).toEqual({ projectFilter: 'p1' });
    });

    it('should fall back to no sort and ascending for invalid sorting', () => {
      expect(
        sanitizeSavedViews([view({ sort: { key: 'nome', direction: 'sideways' } })])[0].sort,
      ).toEqual({
        key: '',
        direction: 'asc',
      });
      expect(sanitizeSavedViews([view({ sort: undefined })])[0].sort).toEqual({
        key: '',
        direction: 'asc',
      });
      expect(sanitizeSavedViews([view({ filters: undefined })])[0].filters).toEqual({});
    });

    it('should cut the list at 20 views', () => {
      const many = Array.from({ length: 25 }, (_, i) => view({ id: `v${i}`, name: `Visão ${i}` }));
      expect(sanitizeSavedViews(many)).toHaveLength(20);
    });

    it('should save the sanitized list through updateSettings, and clear it with an empty list', async () => {
      mockModel.findOneAndUpdate.mockResolvedValue({});
      await service.updateSettings('u1', { savedViews: [view(), { name: '' }] });
      expect(mockModel.findOneAndUpdate.mock.calls.at(-1)![1].$set).toEqual({ savedViews: [view()] });
      await service.updateSettings('u1', { savedViews: [] });
      expect(mockModel.findOneAndUpdate.mock.calls.at(-1)![1].$set).toEqual({ savedViews: [] });
      await service.updateSettings('u1', { savedViews: 'x' } as any);
      expect(mockModel.findOneAndUpdate.mock.calls.at(-1)![1].$set).toEqual({});
    });
  });
});
