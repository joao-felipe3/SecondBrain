import { mergeProgressSources } from '../progress/rules/progress-sources';
import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DomainEventBus, DomainEvents, SettingsUpdatedEvent } from '../shared/events';
import { Model } from 'mongoose';
import { Settings } from './settings.schema';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import {
  ANCHOR_NOTICES,
  COGNITIVE_MODULE_KEYS,
  DEFAULT_LEARNED_PREFERENCES,
  DEFAULT_TASKS_VIEWS,
  EMA_QUESTION_KEYS,
  GAME_BOOLEAN_KEYS,
  MONITORING_BOOLEAN_KEYS,
  NOTICE_BOOLEAN_KEYS,
  PRODUCTIVITY_LIMITS,
  VARIABLE_REWARD_TIERS,
  SAVED_VIEWS_LIMITS,
  SAVED_VIEW_FILTER_KEYS,
  SAVED_VIEW_SORT_DIRECTIONS,
  SAVED_VIEW_SORT_KEYS,
  SETTINGS_DEFAULTS,
  type EmaQuestionKey,
  type EnabledModulesMap,
  type LearnedPreferences,
  type ProductivityNumericKey,
  type SavedView,
} from './settings.defaults';
import { sanitizeLearningReward } from './learning-reward';
import { sanitizeMutedSuggestions } from './muted-suggestions';

const PRODUCTIVITY_NUMERIC_KEYS = Object.keys(PRODUCTIVITY_LIMITS) as ProductivityNumericKey[];

/** Campos cuja mudança é avisada (`settings.updated`): ligar, pausar e penalidades do jogo. */
export const WATCHED_SETTING_KEYS = [
  'gamificationEnabled',
  'gamificationPaused',
  'penaltiesEnabled',
  'gentleMode',
] as const;

/**
 * O limite de IA do Quick Add (que saiu do app) também ligava o "Explicar com IA": quem o deixou em 0 continua com a
 * IA do plano desligada até escolher de novo.
 */
export function keepPlanAiChoice<T extends Settings | null>(settings: T): T {
  if (
    settings?.$isDefault?.('dayPlanAiEnabled') &&
    (settings.get('quickAddAiMaxPerDay') as unknown) === 0
  ) {
    settings.dayPlanAiEnabled = false;
  }
  return settings;
}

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

export function sanitizeEnabledModules(
  input: unknown,
  current?: Partial<EnabledModulesMap>,
): EnabledModulesMap | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
  const raw = input as Record<string, unknown>;
  const base: EnabledModulesMap = { ...SETTINGS_DEFAULTS.enabledModules, ...current };
  let changed = false;
  for (const key of COGNITIVE_MODULE_KEYS) {
    if (typeof raw[key] === 'boolean') {
      base[key] = raw[key];
      changed = true;
    }
  }
  return changed ? base : undefined;
}

const FORBIDDEN_TAG_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function safeTagKey(raw: string): string {
  const key = raw.trim().toLowerCase().slice(0, 40);
  if (!key || FORBIDDEN_TAG_KEYS.has(key)) return '';
  return key;
}

export function sanitizeLearnedPreferences(
  input: unknown,
  current?: Partial<LearnedPreferences>,
): LearnedPreferences | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
  const raw = input as Record<string, unknown>;
  const multipliersMap = new Map<string, number>();

  if (current?.tagMultipliers && typeof current.tagMultipliers === 'object') {
    for (const [k, v] of Object.entries(current.tagMultipliers)) {
      const key = safeTagKey(k);
      if (key && typeof v === 'number' && Number.isFinite(v)) {
        multipliersMap.set(key, v);
      }
    }
  }

  if (
    raw.tagMultipliers &&
    typeof raw.tagMultipliers === 'object' &&
    !Array.isArray(raw.tagMultipliers)
  ) {
    let added = 0;
    for (const [rawKey, rawVal] of Object.entries(raw.tagMultipliers as Record<string, unknown>)) {
      const key = safeTagKey(rawKey);
      if (!key) continue;
      const num = Number(rawVal);
      if (!Number.isFinite(num)) continue;
      multipliersMap.set(key, Math.min(5, Math.max(0.25, Number(num.toFixed(2)))));
      added += 1;
      if (added >= 30) break;
    }
  }
  const baseMultipliers: Record<string, number> = Object.fromEntries(multipliersMap);

  let peakHour = current?.peakHour ?? null;
  if (raw.peakHour === null) {
    peakHour = null;
  } else if (
    typeof raw.peakHour === 'number' &&
    Number.isInteger(raw.peakHour) &&
    raw.peakHour >= 0 &&
    raw.peakHour <= 23
  ) {
    peakHour = raw.peakHour;
  }

  let preferredFocusMinutes = current?.preferredFocusMinutes ?? null;
  if (raw.preferredFocusMinutes === null) {
    preferredFocusMinutes = null;
  } else if (
    typeof raw.preferredFocusMinutes === 'number' &&
    Number.isFinite(raw.preferredFocusMinutes)
  ) {
    preferredFocusMinutes = Math.min(180, Math.max(5, Math.round(raw.preferredFocusMinutes)));
  }

  return {
    tagMultipliers: baseMultipliers,
    peakHour,
    preferredFocusMinutes,
    updatedAt: new Date().toISOString(),
  };
}

@Injectable()
export class SettingsService {
  private readonly creating = new Map<string, Promise<Settings>>();

  constructor(
    @InjectModel(Settings.name) private settingsModel: Model<Settings>,
    @Optional() private readonly events?: DomainEventBus,
  ) {}

  async getSettings(userId: string): Promise<Settings> {
    return keepPlanAiChoice(await this.settingsModel.findOne({ userId })) ?? this.createOnce(userId);
  }

  /** No primeiro uso vários pedidos chegam juntos: só um cria, e os outros esperam por ele. */
  private createOnce(userId: string): Promise<Settings> {
    const running = this.creating.get(userId);
    if (running) return running;
    const job = (async () =>
      // de novo: outro pedido pode ter acabado de criar entre a leitura e aqui
      (await this.settingsModel.findOne({ userId })) ??
      (await this.settingsModel.create({ userId, ...SETTINGS_DEFAULTS })))().finally(() =>
      this.creating.delete(userId),
    );
    this.creating.set(userId, job);
    return job;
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
    if (typeof updateDto?.dayPlanAiEnabled === 'boolean') {
      sanitizedUpdate.dayPlanAiEnabled = updateDto.dayPlanAiEnabled;
    }
    for (const key of NOTICE_BOOLEAN_KEYS) {
      if (typeof updateDto?.[key] === 'boolean') sanitizedUpdate[key] = updateDto[key];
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
    await this.applyNestedSettings(String(userId), updateDto, sanitizedUpdate);
    const notifyAnchors = ANCHOR_NOTICES.find((v) => v === updateDto?.notifyAnchors);
    if (notifyAnchors) sanitizedUpdate.notifyAnchors = notifyAnchors;
    const defaultView = DEFAULT_TASKS_VIEWS.find((v) => v === updateDto?.defaultTasksView);
    if (defaultView) sanitizedUpdate.defaultTasksView = defaultView;
    if (typeof updateDto?.microCelebrationEnabled === 'boolean') {
      sanitizedUpdate.microCelebrationEnabled = updateDto.microCelebrationEnabled;
    }
    if (Array.isArray(updateDto?.breakBlockedDomains)) {
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const raw of updateDto.breakBlockedDomains) {
        if (typeof raw !== 'string') continue;
        const withoutProto = raw
          .trim()
          .toLowerCase()
          .replace(/^https?:\/\//, '');
        const slashIdx = withoutProto.indexOf('/');
        const domain = (slashIdx >= 0 ? withoutProto.slice(0, slashIdx) : withoutProto).slice(0, 80);
        if (!domain || seen.has(domain)) continue;
        seen.add(domain);
        cleaned.push(domain);
        if (cleaned.length >= 30) break;
      }
      sanitizedUpdate.breakBlockedDomains = cleaned;
    }
    if (Array.isArray(updateDto?.mutedSuggestions)) {
      sanitizedUpdate.mutedSuggestions = sanitizeMutedSuggestions(updateDto.mutedSuggestions);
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
    // garante que o documento existe: um `upsert` simultâneo criaria outro
    const before = await this.getSettings(String(userId));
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
    return keepPlanAiChoice(settings);
  }

  private async applyNestedSettings(
    userId: string,
    updateDto: UpdateSettingsDto,
    target: Record<string, unknown>,
  ): Promise<void> {
    const needsCurrent =
      updateDto?.enabledModules !== undefined ||
      updateDto?.progressSources !== undefined ||
      updateDto?.learnedPreferences !== undefined ||
      updateDto?.learningReward !== undefined;
    if (!needsCurrent) return;
    const current = await this.settingsModel.findOne({ userId }).lean();
    if (updateDto?.enabledModules !== undefined) {
      const modules = sanitizeEnabledModules(updateDto.enabledModules, current?.enabledModules);
      if (modules) target.enabledModules = modules;
    }
    if (updateDto?.progressSources !== undefined) {
      const sources = mergeProgressSources(updateDto.progressSources, current?.progressSources);
      if (sources) target.progressSources = sources;
    }
    if (updateDto?.learnedPreferences !== undefined) {
      const learned = sanitizeLearnedPreferences(
        updateDto.learnedPreferences,
        current?.learnedPreferences,
      );
      if (learned) target.learnedPreferences = learned;
    }
    if (updateDto?.learningReward !== undefined) {
      const reward = sanitizeLearningReward(updateDto.learningReward, current?.learningReward);
      if (reward) target.learningReward = reward;
    }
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

  async dismissSuggestion(userId: string, rawKey: string, cooldownHours = 24): Promise<Date> {
    const key = String(rawKey || '')
      .trim()
      .slice(0, 64);
    const hours = Math.min(24 * 30, Math.max(1, Math.round(Number(cooldownHours) || 24)));
    const until = new Date(Date.now() + hours * 3600_000);
    const now = new Date();

    const current = await this.getSettings(userId);
    const kept = (current.dismissedSuggestions ?? []).filter(
      (entry) => entry && entry.key !== key && new Date(entry.until) > now,
    );
    const next = [...kept.slice(-49), { key, until }];

    await this.settingsModel.findOneAndUpdate(
      { userId: String(userId) },
      { $set: { dismissedSuggestions: next } },
      { returnDocument: 'after', upsert: true },
    );
    return until;
  }

  async applyLearnedPreference(
    userId: string,
    patch: {
      tag?: string;
      multiplier?: number;
      peakHour?: number | null;
      preferredFocusMinutes?: number | null;
    },
  ): Promise<LearnedPreferences> {
    const current = await this.getSettings(userId);
    const base: LearnedPreferences = {
      tagMultipliers: { ...(current.learnedPreferences?.tagMultipliers ?? {}) },
      peakHour: current.learnedPreferences?.peakHour ?? null,
      preferredFocusMinutes: current.learnedPreferences?.preferredFocusMinutes ?? null,
      updatedAt: new Date().toISOString(),
    };

    const tag = typeof patch.tag === 'string' ? safeTagKey(patch.tag) : '';
    if (tag && typeof patch.multiplier === 'number' && Number.isFinite(patch.multiplier)) {
      const nextMap = new Map<string, number>();
      for (const [k, v] of Object.entries(base.tagMultipliers)) {
        const safeK = safeTagKey(k);
        if (safeK && typeof v === 'number' && Number.isFinite(v)) nextMap.set(safeK, v);
      }
      nextMap.set(tag, Math.min(5, Math.max(0.25, Number(patch.multiplier.toFixed(2)))));
      base.tagMultipliers = Object.fromEntries(nextMap);
    }
    if (patch.peakHour === null) {
      base.peakHour = null;
    } else if (
      typeof patch.peakHour === 'number' &&
      Number.isInteger(patch.peakHour) &&
      patch.peakHour >= 0 &&
      patch.peakHour <= 23
    ) {
      base.peakHour = patch.peakHour;
    }
    if (patch.preferredFocusMinutes === null) {
      base.preferredFocusMinutes = null;
    } else if (
      typeof patch.preferredFocusMinutes === 'number' &&
      Number.isFinite(patch.preferredFocusMinutes)
    ) {
      base.preferredFocusMinutes = Math.min(180, Math.max(5, Math.round(patch.preferredFocusMinutes)));
    }

    await this.settingsModel.findOneAndUpdate(
      { userId: String(userId) },
      { $set: { learnedPreferences: base } },
      { returnDocument: 'after', upsert: true },
    );
    return base;
  }

  async resetLearnedPreferences(userId: string): Promise<LearnedPreferences> {
    const clean: LearnedPreferences = {
      ...DEFAULT_LEARNED_PREFERENCES,
      tagMultipliers: {},
    };
    await this.getSettings(String(userId));
    await this.settingsModel.findOneAndUpdate(
      { userId: String(userId) },
      { $set: { learnedPreferences: clean } },
      { returnDocument: 'after', upsert: true },
    );
    return clean;
  }
}
