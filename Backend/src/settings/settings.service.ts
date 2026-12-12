import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DomainEventBus, DomainEvents, SettingsUpdatedEvent } from '../shared/events';
import { Model } from 'mongoose';
import { Settings } from './settings.schema';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import {
  EMA_QUESTION_KEYS,
  GAME_BOOLEAN_KEYS,
  MONITORING_BOOLEAN_KEYS,
  PRODUCTIVITY_LIMITS,
  VARIABLE_REWARD_TIERS,
  SAVED_VIEWS_LIMITS,
  SAVED_VIEW_FILTER_KEYS,
  SAVED_VIEW_SORT_DIRECTIONS,
  SAVED_VIEW_SORT_KEYS,
  SETTINGS_DEFAULTS,
  type EmaQuestionKey,
  type ProductivityNumericKey,
  type SavedView,
} from './settings.defaults';

const PRODUCTIVITY_NUMERIC_KEYS = Object.keys(PRODUCTIVITY_LIMITS) as ProductivityNumericKey[];

/** Campos cuja mudança é avisada (`settings.updated`): ligar, pausar e penalidades do jogo. */
export const WATCHED_SETTING_KEYS = [
  'gamificationEnabled',
  'gamificationPaused',
  'penaltiesEnabled',
  'gentleMode',
] as const;

/** Arredonda e limita o valor à faixa do campo; `undefined` quando não é um número finito. */
export function clampSetting(key: ProductivityNumericKey, value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const { min, max } = PRODUCTIVITY_LIMITS[key];
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Deixa só visões bem formadas: nome (1 a 40 caracteres, sem repetir), id, filtros conhecidos e ordenação válida.
 * Itens que não servem são descartados em silêncio, e a lista é cortada em 20.
 */
export function sanitizeSavedViews(input: unknown): SavedView[] {
  if (!Array.isArray(input)) return [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const views: SavedView[] = [];

  for (const raw of input as unknown[]) {
    if (views.length >= SAVED_VIEWS_LIMITS.maxViews) break;
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as { id?: unknown; name?: unknown; filters?: unknown; sort?: unknown };

    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!name || name.length > SAVED_VIEWS_LIMITS.maxNameLength) continue;
    if (!id || id.length > SAVED_VIEWS_LIMITS.maxIdLength) continue;
    if (seenIds.has(id) || seenNames.has(name.toLowerCase())) continue;

    const rawFilters = (item.filters && typeof item.filters === 'object' ? item.filters : {}) as Record<
      string,
      unknown
    >;
    const filters: SavedView['filters'] = {};
    for (const key of SAVED_VIEW_FILTER_KEYS) {
      const value = rawFilters[key];
      if (typeof value === 'string' && value && value.length <= SAVED_VIEWS_LIMITS.maxFilterLength) {
        filters[key] = value;
      }
    }

    const rawSort = (item.sort && typeof item.sort === 'object' ? item.sort : {}) as {
      key?: unknown;
      direction?: unknown;
    };
    const sortKey = SAVED_VIEW_SORT_KEYS.find((key) => key === rawSort.key) ?? '';
    const direction = SAVED_VIEW_SORT_DIRECTIONS.find((dir) => dir === rawSort.direction) ?? 'asc';

    seenIds.add(id);
    seenNames.add(name.toLowerCase());
    views.push({ id, name, filters, sort: { key: sortKey, direction } });
  }
  return views;
}

export function sanitizeEmaQuestions(input: unknown): EmaQuestionKey[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const picked: EmaQuestionKey[] = [];
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const match = EMA_QUESTION_KEYS.find((k) => k === item);
    if (match && !picked.includes(match)) picked.push(match);
    if (picked.length === 2) break;
  }
  return picked.length === 2 ? picked : undefined;
}

@Injectable()
export class SettingsService {
  constructor(
    @InjectModel(Settings.name) private settingsModel: Model<Settings>,
    @Optional() private readonly events?: DomainEventBus,
  ) {}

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
    if (typeof updateDto?.minimalToday === 'boolean') {
      sanitizedUpdate.minimalToday = updateDto.minimalToday;
    }
    if (typeof updateDto?.notifyDeadline === 'boolean') {
      sanitizedUpdate.notifyDeadline = updateDto.notifyDeadline;
    }
    if (typeof updateDto?.notifyIdle === 'boolean') {
      sanitizedUpdate.notifyIdle = updateDto.notifyIdle;
    }
    if (typeof updateDto?.notifyShutdown === 'boolean') {
      sanitizedUpdate.notifyShutdown = updateDto.notifyShutdown;
    }
    for (const key of GAME_BOOLEAN_KEYS) {
      if (typeof updateDto?.[key] === 'boolean') sanitizedUpdate[key] = updateDto[key];
    }
    for (const key of MONITORING_BOOLEAN_KEYS) {
      if (typeof updateDto?.[key] === 'boolean') sanitizedUpdate[key] = updateDto[key];
    }
    if (updateDto?.emaQuestions !== undefined) {
      const ema = sanitizeEmaQuestions(updateDto.emaQuestions);
      if (ema) sanitizedUpdate.emaQuestions = ema;
    }
    const tier = VARIABLE_REWARD_TIERS.find((t) => t === updateDto?.variableRewardsTier);
    if (tier) sanitizedUpdate.variableRewardsTier = tier;
    if (Array.isArray(updateDto?.savedViews)) {
      sanitizedUpdate.savedViews = sanitizeSavedViews(updateDto.savedViews);
    }
    if (updateDto?.lastWeeklyReviewAt === null) {
      sanitizedUpdate.lastWeeklyReviewAt = null;
    } else if (typeof updateDto?.lastWeeklyReviewAt === 'string') {
      const date = new Date(updateDto.lastWeeklyReviewAt);
      if (!Number.isNaN(date.getTime())) sanitizedUpdate.lastWeeklyReviewAt = date;
    }

    const watched = WATCHED_SETTING_KEYS.filter((key) => key in sanitizedUpdate);
    const before =
      this.events && watched.length
        ? await this.settingsModel.findOne({ userId: String(userId) })
        : null;

    const settings = await this.settingsModel.findOneAndUpdate(
      { userId: String(userId) },
      { $set: sanitizedUpdate },
      {
        returnDocument: 'after',
        upsert: true,
      },
    );

    if (this.events && watched.length) {
      const changed: Record<string, unknown> = {};
      for (const key of watched) {
        const previous = before?.[key] ?? SETTINGS_DEFAULTS[key];
        if (previous !== sanitizedUpdate[key]) changed[key] = sanitizedUpdate[key];
      }
      if (Object.keys(changed).length) {
        this.events.publish(
          DomainEvents.SettingsUpdated,
          new SettingsUpdatedEvent(String(userId), changed),
        );
      }
    }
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
