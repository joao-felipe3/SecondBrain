import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SettingsService } from '@src/settings/settings.service';
import { UpdateSettingsDto } from '@src/settings/dto/update-settings.dto';
import {
  PRODUCTIVITY_LIMITS,
  SETTINGS_DEFAULTS,
  VARIABLE_REWARD_TIERS,
} from '@src/settings/settings.defaults';
import { busOver } from '../helpers/event-bus';

// Configurações da gamificação (Fase 6, seção 3.11 do plano).

describe('game settings', () => {
  it('should ship with the game on, not paused, light penalties off and luck off', () => {
    expect(SETTINGS_DEFAULTS).toMatchObject({
      gamificationEnabled: true,
      gamificationPaused: false,
      penaltiesEnabled: false,
      gentleMode: false,
      variableRewardsTier: 'off',
      lootDropsEnabled: true,
    });
  });

  it('should ship with the deep focus bonus on and the noise warning off (opt-in)', () => {
    expect(SETTINGS_DEFAULTS.deepFocusBonus).toBe(50);
    expect(SETTINGS_DEFAULTS.noiseWarnings).toBe(false);
    expect(PRODUCTIVITY_LIMITS.deepFocusBonus).toEqual({ min: 0, max: 200 });
  });

  it('should keep every numeric game default inside its own range', () => {
    for (const key of [
      'hpGraceHours',
      'hpLossPerDay',
      'streakFreezesPerMonth',
      'rewardWeightEffort',
      'rewardWeightFocus',
    ] as const) {
      const { min, max } = PRODUCTIVITY_LIMITS[key];
      expect(SETTINGS_DEFAULTS[key]).toBeGreaterThanOrEqual(min);
      expect(SETTINGS_DEFAULTS[key]).toBeLessThanOrEqual(max);
    }
    expect(PRODUCTIVITY_LIMITS.streakFreezesPerMonth.max).toBe(2);
  });

  describe('updateSettings', () => {
    const model = {
      findOne: jest.fn().mockResolvedValue({}),
      findOneAndUpdate: jest.fn().mockResolvedValue({}),
    };
    const service = new SettingsService(model as any);
    const setOf = async (dto: any) => {
      await service.updateSettings('u1', dto);
      return model.findOneAndUpdate.mock.calls.at(-1)![1].$set;
    };

    it('should save the game switches only when they are booleans', async () => {
      expect(
        await setOf({
          gamificationEnabled: false,
          gamificationPaused: true,
          penaltiesEnabled: false,
          gentleMode: true,
        }),
      ).toEqual({
        gamificationEnabled: false,
        gamificationPaused: true,
        penaltiesEnabled: false,
        gentleMode: true,
      });
      expect(await setOf({ lootDropsEnabled: false })).toEqual({ lootDropsEnabled: false });
      expect(await setOf({ gamificationPaused: 'yes', gentleMode: 1, lootDropsEnabled: 0 })).toEqual({});
      expect(await setOf({ noiseWarnings: true, deepFocusBonus: 500 })).toEqual({
        noiseWarnings: true,
        deepFocusBonus: 200,
      });
    });

    it('should clamp the game numbers to their ranges', async () => {
      expect(
        await setOf({
          hpGraceHours: 1,
          hpLossPerDay: 99,
          streakFreezesPerMonth: 5,
          rewardWeightEffort: 150,
          rewardWeightFocus: -3,
        }),
      ).toEqual({
        hpGraceHours: 12,
        hpLossPerDay: 25,
        streakFreezesPerMonth: 2,
        rewardWeightEffort: 150,
        rewardWeightFocus: 0,
      });
    });

    it('should accept only a known variable reward tier', async () => {
      for (const tier of VARIABLE_REWARD_TIERS) {
        expect(await setOf({ variableRewardsTier: tier })).toEqual({ variableRewardsTier: tier });
      }
      expect(await setOf({ variableRewardsTier: 'jackpot' })).toEqual({});
    });
  });

  describe('settings.updated event', () => {
    const make = (stored: Record<string, unknown> | null) => {
      const model = {
        findOne: jest.fn().mockResolvedValue(stored),
        create: jest.fn((doc: object) => Promise.resolve(doc)),
        findOneAndUpdate: jest.fn().mockResolvedValue({}),
      };
      const emitter = { emit: jest.fn() };
      return { model, emitter, service: new SettingsService(model as any, busOver(emitter)) };
    };

    it('should announce only the game switches that really changed', async () => {
      const { emitter, service } = make({ gamificationPaused: true, penaltiesEnabled: true });
      await service.updateSettings('u1', {
        gamificationPaused: false,
        penaltiesEnabled: true,
        wipLimit: 4,
      });
      expect(emitter.emit).toHaveBeenCalledTimes(1);
      const [name, event] = emitter.emit.mock.calls[0];
      expect(name).toBe('settings.updated');
      expect(event).toMatchObject({ userId: 'u1', changed: { gamificationPaused: false } });
    });

    it('should stay quiet when the whole form is saved with the same values', async () => {
      const { emitter, service } = make({ gamificationPaused: false, gentleMode: false });
      await service.updateSettings('u1', { gamificationPaused: false, gentleMode: false });
      expect(emitter.emit).not.toHaveBeenCalled();
      // sem campo do jogo no PATCH, também não há o que avisar
      await service.updateSettings('u1', { wipLimit: 2 });
      expect(emitter.emit).not.toHaveBeenCalled();
    });

    it('should compare with the defaults when the user has no settings yet', async () => {
      const { emitter, service } = make(null);
      await service.updateSettings('u1', { gentleMode: true });
      expect(emitter.emit.mock.calls[0][1].changed).toEqual({ gentleMode: true });
    });
  });

  describe('UpdateSettingsDto', () => {
    const errorsOf = async (plain: object) =>
      (await validate(plainToInstance(UpdateSettingsDto, plain))).map((e) => e.property).sort();

    it('should accept the game fields', async () => {
      expect(
        await errorsOf({
          gamificationEnabled: true,
          gamificationPaused: false,
          penaltiesEnabled: true,
          gentleMode: false,
          hpGraceHours: 48,
          hpLossPerDay: 5,
          variableRewardsTier: 'medium',
          streakFreezesPerMonth: 1,
          rewardWeightEffort: 100,
          rewardWeightFocus: 100,
        }),
      ).toEqual([]);
    });

    it('should reject wrong types and unknown tiers', async () => {
      expect(
        await errorsOf({
          gamificationPaused: 'yes',
          hpGraceHours: 1.5,
          variableRewardsTier: 'jackpot',
        }),
      ).toEqual(['gamificationPaused', 'hpGraceHours', 'variableRewardsTier']);
    });
  });
});
