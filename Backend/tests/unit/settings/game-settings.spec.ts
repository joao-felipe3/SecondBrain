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

// Configurações da gamificação (Fase 6, seção 3.11 do plano).

describe('game settings', () => {
  it('should ship with the game on, not paused, light penalties on and luck off', () => {
    expect(SETTINGS_DEFAULTS).toMatchObject({
      gamificationEnabled: true,
      gamificationPaused: false,
      penaltiesEnabled: true,
      gentleMode: false,
      variableRewardsTier: 'off',
    });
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
    const model = { findOneAndUpdate: jest.fn().mockResolvedValue({}) };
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
      expect(await setOf({ gamificationPaused: 'yes', gentleMode: 1 })).toEqual({});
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
