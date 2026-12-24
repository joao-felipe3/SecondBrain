import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { PomodoroSession } from '../pomodoro/pomodoro-session.schema';
import { requireAiValue } from '../ai/guardrails/validated-generation';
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
import { evenLines, localBardLyrics, usableLyrics } from './bard-song';
import { BardSongService } from './bard-song.service';
import { memoryText, milestoneReached } from './milestone-memory';
import { BardSong } from './schemas/bard-song.schema';
import { ChronicleEntry } from './schemas/chronicle-entry.schema';

export interface ProjectEndingInput {
  projectId: string;
  projectName?: string;
  endingChoice: 'triumph' | 'wisdom' | 'legacy';
  customNote?: string;
}

/** o Bardo escreve uma crônica por semana */
const BARD_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** pedidos pagos ao Lyria por crônica: um erro passageiro tem mais uma chance, e só */
export const MAX_SONG_ATTEMPTS = 2;

/** o nome de cada região e de onde a relíquia vem */
const REGIONS: Record<string, { name: string; from: string }> = {
  forest: { name: 'Floresta do Sino Calado', from: 'da Floresta do Sino Calado' },
  mines: { name: 'Minas da Veia Partida', from: 'das Minas da Veia Partida' },
  swamp: { name: 'Pântano das Promessas', from: 'do Pântano das Promessas' },
  ruins: { name: 'Ruínas do Coro Mudo', from: 'das Ruínas do Coro Mudo' },
  salao: { name: 'Salão Vazio', from: 'do Salão Vazio' },
};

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
    @Optional() private readonly songs?: BardSongService,
    @Optional() @InjectModel(BardSong.name) private readonly songModel?: Model<BardSong>,
    @Optional() private readonly taskRepository?: TaskRepository,
    @Optional() private readonly projectRepository?: ProjectRepository,
    @Optional()
    @InjectModel(PomodoroSession.name)
    private readonly sessionModel?: Model<PomodoroSession>,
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
    const cutoff = new Date(now.getTime() - BARD_WEEK_MS);
    const existingWeekly = await this.entryModel
      .findOne({ userId, kind: 'bard-weekly', createdAt: { $gte: cutoff } })
      .lean()
      .exec();
    if (existingWeekly && (existingWeekly as { kind?: string }).kind === 'bard-weekly') {
      // a crônica da semana já existe; se ficou sem canto (antes do Lyria ou erro), tenta cantá-la
      return this.withSong(existingWeekly);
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
      `Chama atual: ${currentStreakDays} dias (recorde: ${bestStreakDays}).`,
      realmSummaries.length ? `Reinos ativos: ${realmSummaries.join(', ')}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    let generationSource: 'ai' | 'local' = 'local';
    let highlight = victories[0] ?? `${currentStreakDays} dias de consistência`;
    let lyrics: string[] | null = null;

    if (this.gemini) {
      try {
        const raw = await this.gemini.generateContent(promptText, {
          promptId: 'chronicles.bard-weekly',
          responseMimeType: 'application/json',
        });
        const parsed = requireAiValue('chronicles.bard-weekly', JSON.parse(raw));
        title = parsed.title;
        body = `${parsed.narrative}\n\nDestaque: ${parsed.highlight}`;
        highlight = parsed.highlight;
        lyrics = usableLyrics(parsed.lyrics);
        generationSource = 'ai';
      } catch {
        // Fallback determinístico local já preenchido acima
      }
    }

    const entry = await this.entryModel.create({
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
        lyrics: lyrics ?? localBardLyrics(currentStreakDays, victories.length),
      },
    });
    return this.withSong(entry);
  }

  /**
   * Canta a crônica no Lyria (pago) e guarda o MP3 em `bard_songs`; a letra com os tempos vai para `metadata.song`.
   * Sem canto (desligado, sem créditos, filtro do modelo), a crônica volta como está: o texto não depende do som.
   */
  private async withSong(entry: ChronicleEntry): Promise<ChronicleEntry> {
    const meta = entry.metadata ?? {};
    if (!this.songs?.enabled() || !this.songModel || meta.song) return entry;
    const lyrics =
      usableLyrics(meta.lyrics) ??
      localBardLyrics(Number(meta.currentStreakDays ?? 0), Number(meta.victoriesCount ?? 0));
    // reserva a tentativa ANTES do pedido pago e de forma atômica: dois cliques juntos não cobram duas vezes
    const claimed = await this.entryModel
      .findOneAndUpdate(
        {
          _id: entry._id,
          'metadata.song': { $exists: false },
          $or: [
            { 'metadata.songAttempts': { $exists: false } },
            { 'metadata.songAttempts': { $lt: MAX_SONG_ATTEMPTS } },
          ],
        },
        { $inc: { 'metadata.songAttempts': 1 }, $set: { 'metadata.lyrics': lyrics } },
      )
      .exec();
    if (!claimed) return entry;

    const song = await this.songs.compose(lyrics);
    if (song) {
      const entryId = String(entry._id);
      await this.songModel
        .updateOne(
          { entryId },
          { $set: { userId: entry.userId, audio: song.audio, mime: song.mime, aiModel: song.model } },
          { upsert: true },
        )
        .exec();
      const lines = song.lines.length ? song.lines : evenLines(lyrics);
      await this.entryModel
        .updateOne(
          { _id: entry._id },
          { $set: { 'metadata.song': { lines, mime: song.mime, model: song.model } } },
        )
        .exec();
    }
    return ((await this.entryModel.findById(entry._id).lean().exec()) as ChronicleEntry | null) ?? entry;
  }

  /** O MP3 do canto de uma crônica do Bardo, ou `null` se ela ainda não foi cantada. */
  async getBardSong(userId: string, entryId: string): Promise<{ audio: Buffer; mime: string } | null> {
    if (!this.songModel) return null;
    const song = await this.songModel.findOne({ userId, entryId }).select('audio mime').exec();
    return song ? { audio: song.audio, mime: song.mime } : null;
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
      title: `${REGIONS[ending.region].name}: ${ending.title}`,
      body: ending.story,
      generationSource: 'local',
      metadata,
    });
    await this.entryModel.create({
      userId,
      kind: 'relic',
      title: `Relíquia: ${ending.relic}`,
      body: `Trazida ${REGIONS[ending.region].from}.`,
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
        taskName: input.taskName,
        entityKind: entity?.kind ?? null,
        monsterType: entity?.monsterType ?? null,
      },
    });
  }

  /** A cada 5 níveis, uma memória do que foi feito desde a anterior, contada dos dados (sem IA). */
  async recordMilestone(
    userId: string,
    fromLevel: number,
    toLevel: number,
    now: Date = new Date(),
  ): Promise<ChronicleEntry | null> {
    const level = milestoneReached(fromLevel, toLevel);
    if (!level) return null;
    const told = await this.entryModel
      .findOne({ userId, kind: 'milestone', 'metadata.level': level })
      .lean()
      .exec();
    if (told) return null;

    const previous = await this.entryModel
      .findOne({ userId, kind: 'milestone' })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    const since = previous?.createdAt ? new Date(previous.createdAt) : new Date(0);
    const [victories, sessions, projects] = await Promise.all([
      this.entryModel
        .find({ userId, kind: 'victory', createdAt: { $gt: since } })
        .sort({ createdAt: -1 })
        .lean()
        .exec(),
      this.sessionModel
        ? this.sessionModel
            .find({ userId, kind: { $in: ['focus', 'sprint', 'maker'] }, startedAt: { $gt: since } })
            .select('actualSeconds')
            .lean()
            .exec()
        : Promise.resolve([]),
      this.projectRepository ? this.projectRepository.find({}) : Promise.resolve([]),
    ]);

    const names = new Map(
      (projects as unknown as Array<{ _id?: unknown; id?: string; name?: string }>).map((p) => [
        String(p.id ?? p._id),
        p.name,
      ]),
    );
    const counts = new Map<string, number>();
    for (const v of victories) {
      const name = v.projectId ? names.get(String(v.projectId)) : undefined;
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const seconds = sessions.reduce((sum, s) => sum + Math.max(0, Number(s.actualSeconds) || 0), 0);
    const facts = {
      level,
      previousLevel: previous ? Number(previous.metadata?.level) : null,
      days: previous
        ? Math.max(1, Math.round((now.getTime() - since.getTime()) / (24 * 60 * 60 * 1000)))
        : null,
      missions: victories.length,
      focusMinutes: Math.round(seconds / 60),
      projects: [...counts]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3),
      highlights: victories.slice(0, 3).map((v) => {
        const name = v.metadata?.taskName;
        return typeof name === 'string' ? name : v.title.replace(/^Vitória: /, '');
      }),
    };

    return this.entryModel.create({
      userId,
      kind: 'milestone',
      title: `Memória do nível ${level}`,
      body: memoryText(facts),
      generationSource: 'local',
      metadata: facts,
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
