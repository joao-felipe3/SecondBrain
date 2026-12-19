import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PROMPT_CATALOG } from '../ai/registry/prompt-catalog';
import { GeminiExecutorService } from '../ai/services/core/gemini-executor.service';
import type { GameSettings } from '../gamification/game-settings.types';
import { ConsistencyService } from '../gamification/services/consistency.service';
import { RealmLore } from '../rpg/schemas/realm-lore.schema';
import { RpgEntity } from '../rpg/schemas/rpg-entity.schema';
import { SettingsService } from '../settings/settings.service';
import type { RegionEnding } from '../shared/events';
import { DEFAULT_USER_ID } from '../shared/user/default-user';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { ProjectRepository } from '../projects/repositories/project.repository';
import { ChronicleEntry } from './schemas/chronicle-entry.schema';

export interface MentorSceneInput {
  learned: string;
  adjustment: string;
  targetCapacityMinutes?: number;
  weightPreset?: 'keep' | 'deadline' | 'balanced' | 'deep-work';
  force?: boolean;
}

export interface ProjectEndingInput {
  projectId: string;
  projectName?: string;
  endingChoice: 'triumph' | 'wisdom' | 'legacy';
  customNote?: string;
}

const MENTOR_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class ChroniclesService {
  constructor(
    @InjectModel(ChronicleEntry.name)
    private readonly entryModel: Model<ChronicleEntry>,
    @InjectModel(RealmLore.name)
    private readonly realmModel: Model<RealmLore>,
    @InjectModel(RpgEntity.name)
    private readonly entityModel: Model<RpgEntity>,
    private readonly consistency: ConsistencyService,
    private readonly settingsService: SettingsService,
    @Optional() private readonly gemini?: GeminiExecutorService,
    @Optional() private readonly taskRepository?: TaskRepository,
    @Optional() private readonly projectRepository?: ProjectRepository,
  ) {}

  async listEntries(
    userId: string = DEFAULT_USER_ID,
    limit = 30,
    filter?: { kind?: string; projectId?: string },
  ) {
    const safe = Math.min(100, Math.max(1, Number(limit) || 30));
    const query: Record<string, unknown> = { userId };
    if (filter?.kind?.trim()) query.kind = filter.kind.trim();
    if (filter?.projectId?.trim()) query.projectId = filter.projectId.trim();
    const entries = await this.entryModel.find(query).sort({ createdAt: -1 }).limit(safe).lean().exec();
    const latestBard = entries.find((e) => e.kind === 'bard-weekly') ?? null;
    return {
      entries,
      hasRecentBardChronicle: Boolean(latestBard),
      latestBardTitle: latestBard?.title ?? null,
    };
  }

  async generateBardWeekly(
    userId: string = DEFAULT_USER_ID,
    now: Date = new Date(),
  ): Promise<ChronicleEntry> {
    const cutoff = new Date(now.getTime() - MENTOR_WEEK_MS);
    const existingWeekly = await this.entryModel
      .findOne({ userId, kind: 'bard-weekly', createdAt: { $gte: cutoff } })
      .lean()
      .exec();
    if (existingWeekly && (existingWeekly as { kind?: string }).kind === 'bard-weekly') {
      return existingWeekly;
    }

    const [realms, defeated, settings] = await Promise.all([
      this.realmModel.find({ userId }).limit(5).lean().exec(),
      this.entityModel
        .find({ userId, status: 'defeated', updatedAt: { $gte: cutoff } })
        .sort({ updatedAt: -1 })
        .limit(8)
        .lean()
        .exec(),
      this.settingsService.getSettings(userId).catch(() => null),
    ]);

    const streakSnap = await this.consistency.settleStreak(
      userId,
      (settings ?? {}) as unknown as GameSettings,
      now,
    );
    const currentStreakDays = streakSnap.current ?? 0;
    const bestStreakDays = streakSnap.best ?? 0;
    const realmSummaries = realms.map((r) => `${r.realmName} (${r.faction})`);
    const victories = defeated.map((e) => e.narrativeTitle);

    const promptDef = PROMPT_CATALOG['chronicles.bard-weekly'];
    const promptText = promptDef.build({
      realmSummaries,
      victories,
      currentStreakDays,
      bestStreakDays,
    });

    let title = `Crônica da Semana (${currentStreakDays} dias de chama)`;
    let body = [
      victories.length
        ? `Esta semana tombou: ${victories.slice(0, 4).join(', ')}.`
        : 'Passos silenciosos mantiveram a forja acesa esta semana.',
      `Streak atual: ${currentStreakDays} dias (recorde: ${bestStreakDays}).`,
      realmSummaries.length ? `Reinos ativos: ${realmSummaries.join(', ')}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    let generationSource: 'ai' | 'local' = 'local';
    let highlight = victories[0] ?? `${currentStreakDays} dias de consistência`;

    if (this.gemini) {
      try {
        const raw = await this.gemini.generateContent(promptText, {
          promptId: 'chronicles.bard-weekly',
          responseMimeType: 'application/json',
        });
        const parsed = promptDef.output.parse(JSON.parse(raw));
        title = parsed.title;
        body = `${parsed.narrative}\n\nDestaque: ${parsed.highlight}`;
        highlight = parsed.highlight;
        generationSource = 'ai';
      } catch {
        // Fallback determinístico local já preenchido acima
      }
    }

    return this.entryModel.create({
      userId,
      kind: 'bard-weekly',
      title,
      body,
      generationSource,
      metadata: {
        currentStreakDays,
        bestStreakDays,
        victoriesCount: victories.length,
        highlight,
      },
    });
  }

  async recordMentorScene(
    userId: string = DEFAULT_USER_ID,
    input: MentorSceneInput,
    now: Date = new Date(),
  ): Promise<{ entry: ChronicleEntry; updatedSettings: Record<string, unknown> }> {
    if (!input.force) {
      const cutoff = new Date(now.getTime() - MENTOR_WEEK_MS);
      const recent = await this.entryModel
        .findOne({ userId, kind: 'mentor-note', createdAt: { $gte: cutoff } })
        .lean()
        .exec();
      if (recent) {
        throw new BadRequestException('A Cena com o Mestre já foi realizada nesta semana.');
      }
    }

    const patch: Record<string, unknown> = {};
    if (
      typeof input.targetCapacityMinutes === 'number' &&
      Number.isFinite(input.targetCapacityMinutes)
    ) {
      patch.dailyCapacityMinutes = Math.min(1440, Math.max(30, Math.round(input.targetCapacityMinutes)));
    }
    if (input.weightPreset === 'deadline') {
      patch.planWeightDeadline = 140;
      patch.planWeightPriority = 110;
    } else if (input.weightPreset === 'deep-work') {
      patch.planWeightDeadline = 90;
      patch.planWeightWave = 140;
    } else if (input.weightPreset === 'balanced') {
      patch.planWeightDeadline = 100;
      patch.planWeightPriority = 100;
      patch.planWeightWave = 100;
    }

    if (Object.keys(patch).length > 0) {
      await this.settingsService.updateSettings(userId, patch);
    }

    const entry = await this.entryModel.create({
      userId,
      kind: 'mentor-note',
      title: 'Conselho do Mestre da Guilda',
      body: `Aprendizado: ${input.learned.trim()}\nAjuste: ${input.adjustment.trim()}`,
      generationSource: 'local',
      metadata: {
        weightPreset: input.weightPreset ?? null,
        targetCapacityMinutes: patch.dailyCapacityMinutes ?? null,
      },
    });

    return { entry, updatedSettings: patch };
  }

  async recordProjectEnding(
    userId: string = DEFAULT_USER_ID,
    input: ProjectEndingInput,
  ): Promise<{ epilogue: ChronicleEntry; relic: ChronicleEntry }> {
    const existingEpilogue = await this.entryModel
      .findOne({ userId: String(userId), kind: 'epilogue', projectId: String(input.projectId) })
      .lean()
      .exec();
    if (existingEpilogue && (existingEpilogue as { kind?: string }).kind === 'epilogue') {
      throw new BadRequestException('O desfecho narrativo deste projeto já foi selado.');
    }

    const labelMap: Record<ProjectEndingInput['endingChoice'], { title: string; relic: string }> = {
      triumph: { title: 'Epílogo de Triunfo', relic: 'Estandarte da Conquista' },
      wisdom: { title: 'Epílogo da Sabedoria', relic: 'Tomo da Clareza' },
      legacy: { title: 'Epílogo do Legado', relic: 'Selo da Guilda Eterna' },
    };
    const chosen = labelMap[input.endingChoice] ?? labelMap.triumph;
    const projLabel = input.projectName || input.projectId;

    const epilogue = await this.entryModel.create({
      userId,
      kind: 'epilogue',
      projectId: input.projectId,
      title: `${chosen.title}: ${projLabel}`,
      body: input.customNote?.trim() || `O projeto "${projLabel}" foi concluído com honra na guilda.`,
      generationSource: 'local',
      metadata: { endingChoice: input.endingChoice },
    });

    const relic = await this.entryModel.create({
      userId,
      kind: 'relic',
      projectId: input.projectId,
      title: `Relíquia Forjada: ${chosen.relic}`,
      body: `Concedida pela conclusão de "${projLabel}".`,
      generationSource: 'local',
      metadata: { relicName: chosen.relic, endingChoice: input.endingChoice },
    });

    return { epilogue, relic };
  }

  /** O final de uma região da aventura vira um epílogo e uma relíquia, uma vez só por região. */
  async recordRegionEnding(userId: string, ending: RegionEnding): Promise<void> {
    const told = await this.entryModel
      .findOne({ userId: String(userId), 'metadata.region': ending.region })
      .lean()
      .exec();
    if (told) return;

    const metadata = { region: ending.region, endingId: ending.endingId, relicName: ending.relic };
    await this.entryModel.create({
      userId,
      kind: 'epilogue',
      title: `Floresta do Sino Calado: ${ending.title}`,
      body: ending.story,
      generationSource: 'local',
      metadata,
    });
    await this.entryModel.create({
      userId,
      kind: 'relic',
      title: `Relíquia: ${ending.relic}`,
      body: 'Trazida da Floresta do Sino Calado.',
      generationSource: 'local',
      metadata,
    });
  }

  /** Registra vitória no Diário quando uma missão é concluída (Fase 10, item 30). */
  async recordVictory(
    userId: string = DEFAULT_USER_ID,
    input: { taskId: string; taskName: string; projectId?: string },
  ): Promise<ChronicleEntry | null> {
    if (!input.taskId) return null;
    const existing = await this.entryModel
      .findOne({ userId, kind: 'victory', 'metadata.taskId': input.taskId })
      .lean()
      .exec();
    if (existing) return existing;

    const entity = await this.entityModel.findOne({ userId, taskId: input.taskId }).lean().exec();
    const monster = entity?.monsterName
      ? `${entity.monsterName} (${entity.narrativeTitle})`
      : input.taskName;

    return this.entryModel.create({
      userId,
      kind: 'victory',
      projectId: input.projectId ?? entity?.projectId ?? null,
      title: `Vitória: ${entity?.narrativeTitle ?? input.taskName}`,
      body: `Missão "${input.taskName}" concluída — ${monster} derrotado.`,
      generationSource: 'local',
      metadata: {
        taskId: input.taskId,
        entityKind: entity?.kind ?? null,
        monsterType: entity?.monsterType ?? null,
      },
    });
  }

  /** Diário / Valor Armazenado (Fase 12, itens 7 e 13): progresso recente + linha do tempo unificada. */
  async getTimeline(userId: string = DEFAULT_USER_ID, limit = 25, now: Date = new Date()) {
    const safeLimit = Math.min(80, Math.max(1, Number(limit) || 25));
    const [entries, completedTasks, projects, settings] = await Promise.all([
      this.entryModel.find({ userId }).sort({ createdAt: -1 }).limit(safeLimit).lean().exec(),
      this.taskRepository
        ? this.taskRepository.find({ concluded: true }, { sort: [['statusUpdatedAt', -1]], limit: 50 })
        : Promise.resolve([]),
      this.projectRepository ? this.projectRepository.find({}) : Promise.resolve([]),
      this.settingsService.getSettings(userId).catch(() => null),
    ]);

    const streakSnap = await this.consistency.settleStreak(
      userId,
      (settings ?? {}) as unknown as GameSettings,
      now,
    );

    const projectNameById = new Map<string, string>();
    for (const p of projects) {
      const pid = String(
        (p as unknown as { id?: string; _id?: string }).id ??
          (p as unknown as { _id?: string })._id ??
          '',
      );
      const pname = String(
        (p as unknown as { name?: string; title?: string }).name ??
          (p as unknown as { title?: string }).title ??
          '',
      );
      if (pid && pname) projectNameById.set(pid, pname);
    }

    const sevenDaysAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const fourteenDaysAgoMs = now.getTime() - 14 * 24 * 60 * 60 * 1000;
    let completedLast7Days = 0;
    const projectCounts = new Map<string, number>();

    const taskTimeline = completedTasks.map((t) => {
      const occurredAt = new Date(t.statusUpdatedAt ?? t.createdAt ?? now);
      const ms = occurredAt.getTime();
      if (ms >= sevenDaysAgoMs) completedLast7Days += 1;
      const pid = t.project ? String(t.project) : '';
      if (pid && ms >= fourteenDaysAgoMs) {
        projectCounts.set(pid, (projectCounts.get(pid) ?? 0) + 1);
      }
      const pname = pid ? projectNameById.get(pid) : undefined;
      return {
        id: `task:${String(t.id || t._id)}`,
        kind: 'task-victory' as const,
        title: t.name,
        subtitle: pname || 'Missão cumprida',
        projectId: pid || null,
        occurredAt: occurredAt.toISOString(),
      };
    });

    const entryTimeline = entries.map((e) => ({
      id: `chronicle:${String((e as unknown as { _id?: string })._id ?? '')}`,
      kind: e.kind,
      title: e.title,
      subtitle: e.body,
      projectId: e.projectId ?? null,
      occurredAt: new Date(e.createdAt ?? now).toISOString(),
    }));

    const timeline = [...entryTimeline, ...taskTimeline]
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
      .slice(0, safeLimit);

    const advancingProjects = Array.from(projectCounts.entries())
      .map(([projectId, completedCount]) => ({
        projectId,
        projectName: projectNameById.get(projectId) || 'Projeto',
        completedCount,
      }))
      .sort((a, b) => b.completedCount - a.completedCount)
      .slice(0, 6);

    return {
      progressSummary: {
        currentStreakDays: streakSnap.current ?? 0,
        bestStreakDays: streakSnap.best ?? 0,
        completedLast7Days,
        totalCompletedRecent: completedTasks.length,
        advancingProjects,
      },
      timeline,
    };
  }

  /** Registra uma nota rápida no Diário (ex.: conversão da Caixa de Descarga — Fase 12, item 26). */
  async createQuickNote(
    userId: string = DEFAULT_USER_ID,
    input: {
      title: string;
      body: string;
      projectId?: string | null;
      metadata?: Record<string, unknown>;
    },
  ): Promise<ChronicleEntry> {
    return this.entryModel.create({
      userId,
      kind: 'mentor-note',
      generationSource: 'local',
      title: input.title.trim().slice(0, 140) || 'Nota rápida',
      body: input.body.trim(),
      projectId: input.projectId ?? null,
      metadata: input.metadata ?? {},
    });
  }
}
