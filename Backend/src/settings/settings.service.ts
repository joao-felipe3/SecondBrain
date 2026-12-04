import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Settings } from './settings.schema';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import {
  PRODUCTIVITY_LIMITS,
  SETTINGS_DEFAULTS,
  type ProductivityNumericKey,
} from './settings.defaults';

const PRODUCTIVITY_NUMERIC_KEYS = Object.keys(PRODUCTIVITY_LIMITS) as ProductivityNumericKey[];

/** Arredonda e limita o valor à faixa do campo; `undefined` quando não é um número finito. */
export function clampSetting(key: ProductivityNumericKey, value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const { min, max } = PRODUCTIVITY_LIMITS[key];
  return Math.min(max, Math.max(min, Math.round(value)));
}

@Injectable()
export class SettingsService {
  constructor(@InjectModel(Settings.name) private settingsModel: Model<Settings>) {}

  async getSettings(userId: string): Promise<Settings> {
    let settings = await this.settingsModel.findOne({ userId });
    if (!settings) {
      settings = await this.settingsModel.create({ userId, ...SETTINGS_DEFAULTS });
    }
    return settings;
  }

  async updateSettings(userId: string, updateDto: UpdateSettingsDto): Promise<Settings> {
    const sanitizedUpdate: Record<string, unknown> = {};
    if (typeof updateDto?.silenceNotifications === 'boolean') {
      sanitizedUpdate.silenceNotifications = updateDto.silenceNotifications;
    }
    if (typeof updateDto?.darkMode === 'boolean') {
      sanitizedUpdate.darkMode = updateDto.darkMode;
    }
    if (typeof updateDto?.soundEnabled === 'boolean') {
      sanitizedUpdate.soundEnabled = updateDto.soundEnabled;
    }
    if (typeof updateDto?.notificationTimeBeforeDueMinutes === 'number') {
      sanitizedUpdate.notificationTimeBeforeDueMinutes = updateDto.notificationTimeBeforeDueMinutes;
    }
    for (const key of PRODUCTIVITY_NUMERIC_KEYS) {
      const value = clampSetting(key, updateDto?.[key]);
      if (value !== undefined) sanitizedUpdate[key] = value;
    }
    if (typeof updateDto?.notifyDeadline === 'boolean') {
      sanitizedUpdate.notifyDeadline = updateDto.notifyDeadline;
    }
    if (typeof updateDto?.notifyIdle === 'boolean') {
      sanitizedUpdate.notifyIdle = updateDto.notifyIdle;
    }
    if (updateDto?.lastWeeklyReviewAt === null) {
      sanitizedUpdate.lastWeeklyReviewAt = null;
    } else if (typeof updateDto?.lastWeeklyReviewAt === 'string') {
      const date = new Date(updateDto.lastWeeklyReviewAt);
      if (!Number.isNaN(date.getTime())) sanitizedUpdate.lastWeeklyReviewAt = date;
    }

    const settings = await this.settingsModel.findOneAndUpdate(
      { userId: String(userId) },
      { $set: sanitizedUpdate },
      {
        new: true,
        upsert: true,
      },
    );
    return settings;
  }

  async toggleSilenceNotifications(userId: string): Promise<Settings> {
    const current = await this.getSettings(userId);
    return this.updateSettings(userId, {
      silenceNotifications: !current.silenceNotifications,
    });
  }

  async isSilenced(userId: string): Promise<boolean> {
    const settings = await this.getSettings(userId);
    return settings.silenceNotifications;
  }
}
