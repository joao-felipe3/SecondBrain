import { Injectable, Logger, NotFoundException, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { buildRpgEntityPrompt } from '../../ai/prompts/rpg/rpg-entity.prompts';
import {
  generateValidated,
  parseAiOutput,
  type TextGenerator,
} from '../../ai/guardrails/validated-generation';
import { getPrompt } from '../../ai/registry/prompt-registry';
import { GeminiExecutorService } from '../../ai/services/core/gemini-executor.service';
import { runsBackgroundWork } from '../../config/env';
import { SettingsService } from '../../settings/settings.service';
import { SETTINGS_DEFAULTS } from '../../settings/settings.defaults';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import {
  RPG_GENERATION_VERSION,
  buildBossGates,
  classifyEntityKind,
  computeMaxHp,
  generateProceduralEntity,
  type RpgTaskInput,
} from '../rules/rpg-generator.util';
import { RealmLore } from '../schemas/realm-lore.schema';
import { RpgEntity } from '../schemas/rpg-entity.schema';
import { RpgGenerationJob } from '../schemas/rpg-generation-job.schema';

export interface EnqueueOptions {
  forceAi?: boolean;
  proceduralOnly?: boolean;
  defer?: boolean;
}

const BACKOFF_BASE_MS = 1000;

@Injectable()
export class RpgQueueService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RpgQueueService.name);

  constructor(
    @InjectModel(RpgEntity.name) private readonly entities: Model<RpgEntity>,
    @InjectModel(RealmLore.name) private readonly realms: Model<RealmLore>,
    @InjectModel(RpgGenerationJob.name) private readonly jobs: Model<RpgGenerationJob>,
    private readonly settings: SettingsService,
    private readonly tasks: TaskRepository,
    @Optional() private readonly gemini?: GeminiExecutorService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!runsBackgroundWork()) return;
    const res = await this.jobs.updateMany(
      { status: 'running' },
      { $set: { status: 'queued', nextRunAt: new Date() } },
    );
    if (res.modifiedCount > 0) {
      this.logger.warn(`${res.modifiedCount} job(s) RPG retomado(s) após reinício.`);
    }
    if (process.env.NODE_ENV !== 'test') {
      void this.processDueJobs().catch((err) =>
        this.logger.warn(`Falha ao processar fila RPG na subida: ${String(err)}`),
      );
    }
  }

  /** Executa jobs pendentes cujo `nextRunAt` já venceu. */
  async processDueJobs(limit = 10, now: Date = new Date()): Promise<number> {
    const due = await this.jobs
      .find({ status: 'queued', nextRunAt: { $lte: now } })
      .sort({ nextRunAt: 1 })
      .limit(limit)
      .select({ _id: 1 })
      .lean()
      .exec();
    let processed = 0;
    for (const j of due) {
      await this.processJob(String(j._id), now);
      processed += 1;
    }
    return processed;
  }

  /**
   * Enfileira geração da entidade RPG sem bloquear `POST /tasks` (item 1).
   * Upkeeps nunca geram entidade RPG.
   */
  async enqueue(
    userId: string,
    task: RpgTaskInput,
    options: EnqueueOptions = {},
  ): Promise<RpgGenerationJob | null> {
    if (!task?.taskId || task.kind === 'upkeep') return null;
    const version = RPG_GENERATION_VERSION;
    const idempotencyKey = `${userId}:${task.taskId}:v${version}`;
    const payloadSnapshot: RpgTaskInput = {
      taskId: task.taskId,
      name: task.name,
      description: task.description,
      difficulty: task.difficulty ?? 1,
      pomodorosPlanned: task.pomodorosPlanned ?? 1,
      milestoneId: task.milestoneId ?? null,
      rtmRisk: task.rtmRisk === true,
      kind: task.kind ?? 'quest',
      projectId: task.projectId ?? null,
      waveId: task.waveId ?? null,
    };

    const existing = await this.jobs.findOne({ idempotencyKey });
    let job: RpgGenerationJob;
    if (existing) {
      if (options.forceAi) {
        existing.status = 'queued';
        existing.attempts = 0;
        existing.nextRunAt = new Date();
        existing.forceAi = true;
        existing.proceduralOnly = false;
        existing.lastError = null;
        existing.payloadSnapshot = payloadSnapshot as unknown as Record<string, unknown>;
        job = await existing.save();
      } else {
        return existing;
      }
    } else {
      job = await this.jobs.create({
        userId,
        taskId: task.taskId,
        projectId: task.projectId ?? null,
        status: 'queued',
        attempts: 0,
        maxAttempts: 3,
        nextRunAt: new Date(),
        idempotencyKey,
        generationVersion: version,
        forceAi: options.forceAi === true,
        proceduralOnly: options.proceduralOnly === true,
        payloadSnapshot: payloadSnapshot as unknown as Record<string, unknown>,
      });
    }

    if (!options.defer && process.env.NODE_ENV !== 'test') {
      setImmediate(() => {
        void this.processJob(String(job._id)).catch((err) =>
          this.logger.warn(`Falha ao processar job RPG ${String(job._id)}: ${String(err)}`),
        );
      });
    }
    return job;
  }

  async processJob(jobId: string, now: Date = new Date()): Promise<RpgEntity | null> {
    const claimed = await this.jobs.findOneAndUpdate(
      { _id: jobId, status: 'queued' },
      { $set: { status: 'running' } },
      { new: true },
    );
    if (!claimed) return null;

    const task = claimed.payloadSnapshot as unknown as RpgTaskInput;
    const entityKind = classifyEntityKind(task);
    const maxHp = computeMaxHp(task, entityKind);
    const gates = buildBossGates(task, entityKind);

    try {
      const useAi = await this.shouldUseAi(claimed.userId, claimed);
      let narrativeTitle: string;
      let monsterName: string;
      let monsterType: 'goblin' | 'slime' | 'golem' | 'boss';
      let flavorText = '';
      let realmName: string | undefined;
      let realmFaction: string | undefined;
      let realmTone: string | undefined;
      let rawResponse: unknown = null;
      let validatedEntity: Record<string, unknown> = {};
      let generationSource: 'ai' | 'procedural' = 'procedural';

      if (useAi && this.gemini) {
        const realm = task.projectId
          ? await this.realms.findOne({ userId: claimed.userId, projectId: task.projectId }).lean()
          : null;
        const prompt = buildRpgEntityPrompt({
          taskName: task.name,
          description: task.description,
          difficulty: Number(task.difficulty ?? 1),
          pomodorosPlanned: Number(task.pomodorosPlanned ?? 1),
          isBoss: entityKind === 'boss',
          realmName: realm?.realmName,
          realmFaction: realm?.faction,
          realmTone: realm?.tone,
        });

        let capturedRaw = '';
        const capturingGenerator: TextGenerator = {
          generateContent: async (p, opts) => {
            capturedRaw = await this.gemini!.generateContent(p, {
              ...opts,
              promptId: opts?.promptId ?? 'rpg.generate-entity',
            });
            return capturedRaw;
          },
        };
        const out = await generateValidated(capturingGenerator, 'rpg.generate-entity', prompt, {
          responseMimeType: 'application/json',
          temperature: 0.4,
          maxOutputTokens: 1024,
        });

        generationSource = 'ai';
        rawResponse = capturedRaw;
        validatedEntity = out;
        narrativeTitle = out.narrativeTitle;
        monsterName = out.monsterName;
        monsterType = out.monsterType;
        flavorText = out.flavorText ?? '';
        realmName = out.realmName;
        realmFaction = out.realmFaction;
        realmTone = out.realmTone;
      } else {
        const proc = generateProceduralEntity(task, claimed.generationVersion);
        narrativeTitle = proc.narrativeTitle;
        monsterName = proc.monsterName;
        monsterType = proc.monsterType;
        flavorText = proc.flavorText;
        realmFaction = proc.realmFaction;
        realmTone = proc.realmTone;
        validatedEntity = proc as unknown as Record<string, unknown>;
      }

      if (task.projectId) {
        await this.realms.updateOne(
          { userId: claimed.userId, projectId: task.projectId },
          {
            $setOnInsert: {
              userId: claimed.userId,
              projectId: task.projectId,
              realmName: realmName ?? `Reino ${task.projectId.slice(-4)}`,
              faction: realmFaction ?? 'Ordem dos Estrategistas',
              tone: realmTone ?? 'medieval épico',
            },
          },
          { upsert: true },
        );
      }

      const saved = await this.entities.findOneAndUpdate(
        { userId: claimed.userId, taskId: claimed.taskId },
        {
          $set: {
            projectId: task.projectId ?? null,
            waveId: task.waveId ?? null,
            kind: entityKind,
            narrativeTitle,
            monsterName,
            monsterType,
            flavorText,
            maxHp,
            gates,
            generationVersion: claimed.generationVersion,
            generationSource,
            rawResponse,
            validatedEntity,
          },
          $setOnInsert: {
            userId: claimed.userId,
            taskId: claimed.taskId,
            currentHp: maxHp,
            status: 'active',
          },
        },
        { upsert: true, new: true },
      );

      await this.jobs.updateOne(
        { _id: claimed._id },
        { $set: { status: 'succeeded', lastError: null } },
      );
      return saved;
    } catch (error) {
      const nextAttempts = claimed.attempts + 1;
      const msg = error instanceof Error ? error.message : String(error);
      if (nextAttempts < claimed.maxAttempts) {
        const backoffMs = BACKOFF_BASE_MS * Math.pow(2, nextAttempts);
        await this.jobs.updateOne(
          { _id: claimed._id },
          {
            $set: {
              status: 'queued',
              attempts: nextAttempts,
              nextRunAt: new Date(now.getTime() + backoffMs),
              lastError: msg,
            },
          },
        );
        if (process.env.NODE_ENV !== 'test') {
          const timer = setTimeout(() => {
            void this.processJob(String(claimed._id)).catch(() => undefined);
          }, backoffMs);
          timer.unref?.();
        }
      } else {
        // Após 3 falhas, gera entidade procedural local para a tarefa não ficar sem inimigo.
        const proc = generateProceduralEntity(task, claimed.generationVersion);
        const saved = await this.entities.findOneAndUpdate(
          { userId: claimed.userId, taskId: claimed.taskId },
          {
            $set: {
              projectId: task.projectId ?? null,
              waveId: task.waveId ?? null,
              kind: entityKind,
              narrativeTitle: proc.narrativeTitle,
              monsterName: proc.monsterName,
              monsterType: proc.monsterType,
              flavorText: proc.flavorText,
              maxHp,
              gates,
              generationVersion: claimed.generationVersion,
              generationSource: 'procedural',
              rawResponse: null,
              validatedEntity: proc as unknown as Record<string, unknown>,
            },
            $setOnInsert: {
              userId: claimed.userId,
              taskId: claimed.taskId,
              currentHp: maxHp,
              status: 'active',
            },
          },
          { upsert: true, new: true },
        );
        await this.jobs.updateOne(
          { _id: claimed._id },
          {
            $set: {
              status: 'succeeded',
              attempts: nextAttempts,
              lastError: `fallback-procedural: ${msg}`,
            },
          },
        );
        return saved;
      }
      return null;
    }
  }

  /** Replay determinístico (item 5): reexecuta a geração a partir do `payloadSnapshot` e versão gravados. */
  async replay(userId: string, taskId: string): Promise<RpgEntity> {
    const existing = await this.entities.findOne({ userId, taskId });
    if (!existing) throw new NotFoundException('Entidade RPG não encontrada para replay.');

    if (existing.generationSource === 'ai' && typeof existing.rawResponse === 'string') {
      const parsed = parseAiOutput(getPrompt('rpg.generate-entity'), existing.rawResponse);
      if (parsed.ok) {
        existing.narrativeTitle = parsed.value.narrativeTitle;
        existing.monsterName = parsed.value.monsterName;
        existing.monsterType = parsed.value.monsterType;
        existing.flavorText = parsed.value.flavorText ?? '';
        existing.validatedEntity = parsed.value;
        return existing.save();
      }
    }

    const job = await this.jobs.findOne({ userId, taskId }).sort({ createdAt: -1 }).lean();
    const task = (job?.payloadSnapshot as unknown as RpgTaskInput) ?? {
      taskId,
      name: existing.narrativeTitle,
    };
    const proc = generateProceduralEntity(task, existing.generationVersion);
    existing.narrativeTitle = proc.narrativeTitle;
    existing.monsterName = proc.monsterName;
    existing.monsterType = proc.monsterType;
    existing.flavorText = proc.flavorText;
    existing.maxHp = proc.maxHp;
    existing.gates = proc.gates;
    existing.validatedEntity = proc as unknown as Record<string, unknown>;
    return existing.save();
  }

  async conjureWithAi(userId: string, taskId: string): Promise<RpgGenerationJob> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundException('Tarefa não encontrada.');
    const job = await this.enqueue(
      userId,
      {
        taskId: task.id,
        name: task.name,
        description: task.description,
        difficulty: task.difficult,
        pomodorosPlanned: task.pomodorosPlanned,
        milestoneId: task.milestoneId,
        rtmRisk: task.rtmRisk,
        kind: task.kind,
        projectId: task.project,
        waveId: task.waveId,
      },
      { forceAi: true },
    );
    if (!job) throw new NotFoundException('Upkeeps não geram entidade RPG.');
    return job;
  }

  private async shouldUseAi(userId: string, job: RpgGenerationJob): Promise<boolean> {
    if (job.proceduralOnly || !this.gemini) return false;
    if (job.forceAi) return true;
    const settings = await this.settings.getSettings(userId);
    const limit = Number(settings?.rpgAiMaxPerDay ?? SETTINGS_DEFAULTS.rpgAiMaxPerDay);
    if (limit <= 0) return false;

    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const usedToday = await this.entities.countDocuments({
      userId,
      generationSource: 'ai',
      createdAt: { $gte: startOfDay },
    });
    return usedToday < limit;
  }
}
