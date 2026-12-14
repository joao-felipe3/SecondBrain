import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { CharacterService } from '../../gamification/services/character.service';
import { RpgEntity } from '../../rpg/schemas/rpg-entity.schema';
import { BossGateService } from '../../rpg/services/boss-gate.service';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { CombatSession } from '../schemas/combat-session.schema';
import { CriticalStrikeLog, type CriticalStrikeSource } from '../schemas/critical-strike-log.schema';
import { CombatRealtimeBus } from './combat-realtime.bus';

export const CRITICAL_STRIKE_COOLDOWN_MS = 10 * 60 * 1000;
export const CRITICAL_STRIKE_HP_FRACTION = 0.2;
/** Bônus do nó "Decomposição Tática". */
export const TACTICAL_BREAK_BONUS = 0.05;

export interface CriticalStrikeResult {
  applied: boolean;
  reason?:
    'duplicate' | 'cooldown' | 'no-active-target' | 'not-clean' | 'repo-not-linked' | 'gate-locked';
  damage?: number;
  entityId?: string;
  taskId?: string;
  currentHp?: number;
  maxHp?: number;
  defeated?: boolean;
}

export interface GithubPushInput {
  userId?: string;
  repoFullName: string;
  deliveryId?: string;
  commitSha: string;
  branch?: string;
  commitMessage?: string;
  now?: Date;
}

@Injectable()
export class CriticalStrikeService {
  constructor(
    @InjectModel(CriticalStrikeLog.name)
    private readonly strikeLogModel: Model<CriticalStrikeLog>,
    @InjectModel(RpgEntity.name) private readonly entityModel: Model<RpgEntity>,
    @InjectModel(CombatSession.name) private readonly sessionModel: Model<CombatSession>,
    private readonly projects: ProjectRepository,
    private readonly realtime: CombatRealtimeBus,
    private readonly character?: CharacterService,
    private readonly bossGate?: BossGateService,
  ) {}

  async applyCriticalStrike(params: {
    userId?: string;
    entityId: string;
    triggerKey: string;
    source: CriticalStrikeSource;
    now?: Date;
  }): Promise<CriticalStrikeResult> {
    const userId = params.userId || DEFAULT_USER_ID;
    const now = params.now ?? new Date();

    const dup = await this.strikeLogModel
      .findOne({ userId, triggerKey: params.triggerKey })
      .lean()
      .exec();
    if (dup) {
      return { applied: false, reason: 'duplicate' };
    }

    const skills = (await this.character?.modifierState(userId, now))?.unlockedSkillIds ?? [];
    const hasTacticalBreak = skills.includes('exec_tactical_break');
    const cooldownMs = hasTacticalBreak
      ? Math.round(CRITICAL_STRIKE_COOLDOWN_MS * 0.5)
      : CRITICAL_STRIKE_COOLDOWN_MS;
    const cutoff = new Date(now.getTime() - cooldownMs);
    const recent = await this.strikeLogModel
      .findOne({
        userId,
        entityId: params.entityId,
        createdAt: { $gte: cutoff },
      })
      .lean()
      .exec();
    if (recent) {
      return { applied: false, reason: 'cooldown' };
    }

    const entity = await this.entityModel.findById(params.entityId).exec();
    if (!entity || entity.status !== 'active') {
      return { applied: false, reason: 'no-active-target' };
    }

    if (entity.kind === 'boss' && this.bossGate) {
      const gate = await this.bossGate.evaluate(userId, entity.taskId, entity.gates, now);
      if (!gate.unlocked) return { applied: false, reason: 'gate-locked' };
    }

    const bonus = hasTacticalBreak ? TACTICAL_BREAK_BONUS : 0;
    const damage = Math.max(1, Math.round(entity.maxHp * (CRITICAL_STRIKE_HP_FRACTION + bonus)));
    entity.currentHp = Math.max(0, entity.currentHp - damage);
    if (entity.currentHp === 0) {
      entity.status = 'defeated';
    }
    await entity.save();

    await this.strikeLogModel.create({
      userId,
      entityId: String(entity._id),
      taskId: entity.taskId,
      triggerKey: params.triggerKey,
      source: params.source,
      damage,
      createdAt: now,
    });

    const payload = {
      userId,
      entityId: String(entity._id),
      taskId: entity.taskId,
      source: params.source,
      damage,
      currentHp: entity.currentHp,
      maxHp: entity.maxHp,
      defeated: entity.status === 'defeated',
    };
    this.realtime.emitCriticalStrike(userId, payload);

    return {
      applied: true,
      damage,
      entityId: String(entity._id),
      taskId: entity.taskId,
      currentHp: entity.currentHp,
      maxHp: entity.maxHp,
      defeated: entity.status === 'defeated',
    };
  }

  /** Gatilho universal 1: concluir um passo-chave do checklist durante o foco. */
  async triggerChecklistStep(
    userId: string = DEFAULT_USER_ID,
    params: { taskId: string; stepId: string; now?: Date },
  ): Promise<CriticalStrikeResult> {
    const entity = await this.resolveActiveEntity(userId, params.taskId);
    if (!entity) return { applied: false, reason: 'no-active-target' };
    return this.applyCriticalStrike({
      userId,
      entityId: String(entity._id),
      triggerKey: `checklist:${params.taskId}:${params.stepId}`,
      source: 'checklist-step',
      now: params.now,
    });
  }

  /** Gatilho universal 2: concluir um Bloco Maker sem interrupções. */
  async triggerCleanMakerBlock(
    userId: string = DEFAULT_USER_ID,
    params: { sessionId: string; taskId?: string | null; interruptionCount?: number; now?: Date },
  ): Promise<CriticalStrikeResult> {
    if ((params.interruptionCount ?? 0) > 0) {
      return { applied: false, reason: 'not-clean' };
    }
    const entity = await this.resolveActiveEntity(userId, params.taskId ?? undefined);
    if (!entity) return { applied: false, reason: 'no-active-target' };
    return this.applyCriticalStrike({
      userId,
      entityId: String(entity._id),
      triggerKey: `maker:${params.sessionId}`,
      source: 'maker-clean',
      now: params.now,
    });
  }

  /**
   * Conector opcional GitHub: resolve alvo apenas nos projetos vinculados a `githubRepo`,
   * nunca acertando combate ativo de outro projeto.
   */
  async triggerGithubPush(input: GithubPushInput): Promise<CriticalStrikeResult> {
    const normalizedRepo = input.repoFullName.trim().toLowerCase();
    const allProjects = await this.projects.find({});
    const linked = allProjects.filter(
      (p) => (p.githubRepo ?? '').trim().toLowerCase() === normalizedRepo,
    );
    if (linked.length === 0) {
      return { applied: false, reason: 'repo-not-linked' };
    }

    const projectIds = linked.map((p) => p.id);
    const userId = input.userId || linked[0].userId || DEFAULT_USER_ID;

    // 1. Tenta extrair taskId citado em commitMessage ou branch (ex: #65f... ou task:65f...)
    const text = `${input.branch ?? ''} ${input.commitMessage ?? ''}`;
    const idMatches = text.match(/[a-f0-9]{24}/gi) ?? [];
    let target: RpgEntity | null = null;
    if (idMatches.length > 0) {
      target = await this.entityModel
        .findOne({
          projectId: { $in: projectIds },
          taskId: { $in: idMatches },
          status: 'active',
        })
        .exec();
    }

    // 2. Fallback estrito: Boss aberto (ou encontro ativo) do(s) projeto(s) vinculado(s)
    if (!target) {
      target =
        (await this.entityModel
          .findOne({ projectId: { $in: projectIds }, kind: 'boss', status: 'active' })
          .exec()) ??
        (await this.entityModel.findOne({ projectId: { $in: projectIds }, status: 'active' }).exec());
    }

    if (!target) {
      return { applied: false, reason: 'no-active-target' };
    }

    const delivery = input.deliveryId || 'nodelivery';
    return this.applyCriticalStrike({
      userId,
      entityId: String(target._id),
      triggerKey: `github:${delivery}:${input.commitSha}`,
      source: 'github-push',
      now: input.now,
    });
  }

  private async resolveActiveEntity(userId: string, taskId?: string): Promise<RpgEntity | null> {
    if (taskId) {
      const direct = await this.entityModel.findOne({ taskId: String(taskId), status: 'active' }).exec();
      if (direct) return direct;
    }
    const session = await this.sessionModel.findOne({ userId }).lean().exec();
    if (session?.entityId) {
      const fromSession = await this.entityModel
        .findOne({ _id: session.entityId, status: 'active' })
        .exec();
      if (fromSession) return fromSession;
    }
    return null;
  }
}
