import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import {
  isCharacterClassId,
  resolveCharacterClass,
  type CharacterClass,
} from '../../gamification/rules/character-classes';
import { CharacterService } from '../../gamification/services/character.service';
import { interruptionCauseKey } from '../../gamification/rules/vitals';
import { EnergyReaderService } from '../../gamification/services/energy-reader.service';
import { computeMaxHp, hpAfterDamage } from '../../rpg/rules/rpg-generator.util';
import { RpgEntity } from '../../rpg/schemas/rpg-entity.schema';
import { BossGateService } from '../../rpg/services/boss-gate.service';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import {
  computeBossRegen,
  computeCombatDps,
  effectiveFlowThresholdMinutes,
  energyInterruptionRisk,
  evaluateFsmState,
  type CombatFsmState,
} from '../rules/combat-fsm.util';
import { CombatSession } from '../schemas/combat-session.schema';
import { CombatRealtimeBus } from './combat-realtime.bus';
import { RogueliteService } from './roguelite.service';

/**
 * Teto do tempo creditado de uma vez. A tela manda um tick a cada 15 s (até ~60 s com a aba escondida): um intervalo
 * maior significa app fechado, e esse tempo não vira dano.
 */
export const MAX_TICK_SECONDS = 150;
/** Motivo das interrupções que vêm do Guardião do OS (Fase 13). */
export const GUARDIAN_REASON = 'guardian';
/** A pessoa registrar à mão, logo depois do Guardião, conta como a mesma distração. */
export const SAME_DISTRACTION_MS = 2 * 60_000;

interface HeroContext {
  characterClass: CharacterClass;
  energyLevel: number;
  skills: string[];
  today: string;
}

export interface StartCombatInput {
  taskId: string;
  projectId?: string | null;
  focusKind?: 'focus' | 'maker' | 'sprint';
  now?: Date;
}

export interface CombatSnapshot {
  userId: string;
  taskId: string | null;
  projectId: string | null;
  entityId: string | null;
  state: CombatFsmState;
  dps: number;
  flowThresholdMinutes: number;
  energyLevel: number;
  energyRisk: string;
  focusedSeconds: number;
  damageDealt: number;
  interruptionCount: number;
  /** dia em que o Escudo de Concentração já segurou uma interrupção (a tela mostra o momento) */
  shieldUsedDay: string | null;
  shieldUses: number;
  focusKind: 'focus' | 'maker' | 'sprint' | null;
  startedAt: string | null;
  interruptedAt: string | null;
  gate: { locked: boolean; reasons: string[] };
  entity: {
    id: string;
    taskId: string;
    narrativeTitle: string;
    kind: string;
    monsterType: string;
    maxHp: number;
    currentHp: number;
    status: string;
  } | null;
}

@Injectable()
export class CombatService {
  private readonly logger = new Logger(CombatService.name);

  constructor(
    @InjectModel(CombatSession.name) private readonly sessionModel: Model<CombatSession>,
    @InjectModel(RpgEntity.name) private readonly entityModel: Model<RpgEntity>,
    private readonly characterService: CharacterService,
    private readonly energyReader: EnergyReaderService,
    private readonly realtime: CombatRealtimeBus,
    private readonly bossGate: BossGateService,
    private readonly roguelite: RogueliteService,
    @Optional() private readonly tasks?: TaskRepository,
  ) {}

  private async resolveContext(userId: string): Promise<HeroContext> {
    const [modState, energy] = await Promise.all([
      this.characterService.modifierState(userId).catch(() => null),
      this.energyReader.read(userId).catch(() => ({ level: 60 })),
    ]);
    const classId =
      modState && isCharacterClassId(modState.characterClass) ? modState.characterClass : undefined;
    return {
      characterClass: resolveCharacterClass(classId),
      energyLevel: energy.level,
      skills: modState?.unlockedSkillIds ?? [],
      today: modState?.today ?? new Date().toISOString().slice(0, 10),
    };
  }

  private async ensureSession(userId: string): Promise<CombatSession> {
    const existing = await this.sessionModel.findOne({ userId }).exec();
    if (existing) return existing;
    try {
      return await this.sessionModel.create({ userId: userId || DEFAULT_USER_ID, state: 'IDLE' });
    } catch (error) {
      // A tela pede o estado enquanto o foco inicia o combate: no primeiro uso, as duas tentam criar.
      if ((error as { code?: number }).code !== 11000) throw error;
      const created = await this.sessionModel.findOne({ userId }).exec();
      if (!created) throw error;
      return created;
    }
  }

  private async findEntityForSession(session: CombatSession): Promise<RpgEntity | null> {
    if (session.entityId) {
      const byId = await this.entityModel.findById(session.entityId).exec();
      if (byId) return byId;
    }
    if (session.taskId) {
      return this.entityModel.findOne({ taskId: session.taskId }).exec();
    }
    return null;
  }

  private toSnapshot(
    session: CombatSession,
    entity: RpgEntity | null,
    ctx: HeroContext,
  ): CombatSnapshot {
    const { characterClass, energyLevel, skills } = ctx;
    const dps = computeCombatDps(session.state, characterClass, energyLevel, skills);
    return {
      userId: session.userId,
      taskId: session.taskId ?? null,
      projectId: session.projectId ?? null,
      entityId: session.entityId ?? null,
      state: session.state,
      dps,
      flowThresholdMinutes: effectiveFlowThresholdMinutes(characterClass, energyLevel, skills),
      energyLevel,
      energyRisk: energyInterruptionRisk(energyLevel),
      focusedSeconds: session.focusedSeconds,
      damageDealt: session.damageDealt,
      interruptionCount: session.interruptionCount,
      shieldUsedDay: session.shieldUsedDay ?? null,
      shieldUses: session.shieldUses ?? 0,
      focusKind: session.focusKind ?? null,
      startedAt: session.startedAt ? session.startedAt.toISOString() : null,
      interruptedAt: session.interruptedAt ? session.interruptedAt.toISOString() : null,
      gate: { locked: Boolean(session.gateLocked), reasons: [...(session.gateReasons ?? [])] },
      entity: entity
        ? {
            id: String(entity._id),
            taskId: entity.taskId,
            narrativeTitle: entity.narrativeTitle,
            kind: entity.kind,
            monsterType: entity.monsterType,
            maxHp: entity.maxHp,
            currentHp: entity.currentHp,
            status: entity.status,
          }
        : null,
    };
  }

  private broadcast(userId: string, snapshot: CombatSnapshot): CombatSnapshot {
    this.realtime.emitState(userId, snapshot as unknown as Record<string, unknown>);
    return snapshot;
  }

  /** Sessão, contexto do herói e inimigo: o que toda ação do combate precisa. */
  private async load(userId: string) {
    const [session, ctx] = await Promise.all([this.ensureSession(userId), this.resolveContext(userId)]);
    const entity = await this.findEntityForSession(session);
    return { session, ctx, entity };
  }

  private fsmFor(session: CombatSession, ctx: HeroContext): CombatFsmState {
    return evaluateFsmState({
      active: true,
      elapsedFocusMinutes: session.focusedSeconds / 60,
      characterClass: ctx.characterClass,
      energyLevel: ctx.energyLevel,
      unlockedSkillIds: ctx.skills,
    });
  }

  /** Credita o foco desde o último tick e aplica o dano no chefe (se o portão estiver aberto). */
  private async accrue(
    session: CombatSession,
    entity: RpgEntity | null,
    ctx: HeroContext,
    now: Date,
  ): Promise<void> {
    if (session.state !== 'CHARGING' && session.state !== 'FLOW_STATE') return;
    const lastMs = session.lastTickAt ? session.lastTickAt.getTime() : now.getTime();
    const deltaSec = Math.min(MAX_TICK_SECONDS, Math.max(0, (now.getTime() - lastMs) / 1000));
    session.focusedSeconds += Math.round(deltaSec);
    session.lastTickAt = now;
    session.state = this.fsmFor(session, ctx);
    const dps = computeCombatDps(session.state, ctx.characterClass, ctx.energyLevel, ctx.skills);
    session.lastDps = dps;

    const damage = session.gateLocked ? 0 : Math.max(0, Math.round(dps * deltaSec));
    if (!damage || !entity || entity.status !== 'active') return;
    session.damageDealt += damage;
    entity.currentHp = hpAfterDamage(entity.currentHp, damage);
    await entity.save();
    this.realtime.emitDamage(session.userId, {
      userId: session.userId,
      taskId: session.taskId,
      entityId: session.entityId,
      damage,
      dps,
      state: session.state,
      currentHp: entity.currentHp,
      maxHp: entity.maxHp,
    });
  }

  private async regen(
    session: CombatSession,
    entity: RpgEntity | null,
    characterClass: CharacterClass,
    now: Date,
  ): Promise<boolean> {
    if (!entity || entity.status !== 'active') return false;
    const regen = computeBossRegen({
      currentHp: entity.currentHp,
      maxHp: entity.maxHp,
      interruptedAt: session.interruptedAt,
      now,
      characterClass,
    });
    if (!regen.applied) return false;
    entity.currentHp = regen.nextHp;
    await entity.save();
    return true;
  }

  /**
   * Ajusta a vida do inimigo ao plano atual da tarefa, guardando a proporção já perdida. Com a tarefa ainda aberta, um
   * inimigo caído (tarefa reaberta, ou derrotado pelo tempo de foco antes da vida nova) se levanta inteiro.
   */
  private async fitToTask(entity: RpgEntity): Promise<void> {
    const task = await this.tasks?.findById(entity.taskId).catch(() => null);
    if (!task || task.isConcluded || task.status === 'done') return;
    const maxHp = computeMaxHp(
      { difficulty: task.difficult, pomodorosPlanned: task.pomodorosPlanned },
      entity.kind,
    );
    const fallen = entity.status === 'defeated';
    if (!fallen && entity.maxHp === maxHp) return;
    entity.currentHp = fallen
      ? maxHp
      : Math.max(1, Math.round((entity.currentHp / entity.maxHp) * maxHp));
    entity.maxHp = maxHp;
    entity.status = 'active';
    await entity.save();
  }

  async getState(userId: string = DEFAULT_USER_ID): Promise<CombatSnapshot> {
    const { session, ctx, entity } = await this.load(userId);
    return this.toSnapshot(session, entity, ctx);
  }

  async startCombat(userId: string = DEFAULT_USER_ID, input: StartCombatInput): Promise<CombatSnapshot> {
    const now = input.now ?? new Date();
    const [session, entity, ctx] = await Promise.all([
      this.ensureSession(userId),
      this.entityModel.findOne({ taskId: String(input.taskId) }).exec(),
      this.resolveContext(userId),
    ]);

    if (entity) await this.fitToTask(entity);

    // o portão trava só o enfrentamento na arena: o foco e a tarefa seguem normalmente
    const gate =
      entity?.kind === 'boss'
        ? await this.bossGate.evaluate(userId, entity.taskId, entity.gates, now)
        : null;

    if (
      session.interruptedAt &&
      session.taskId === input.taskId &&
      entity &&
      entity.status === 'active'
    ) {
      await this.regen(session, entity, ctx.characterClass, now);
    }

    session.taskId = input.taskId;
    session.projectId = input.projectId ?? entity?.projectId ?? null;
    session.entityId = entity ? String(entity._id) : null;
    session.gateLocked = gate ? !gate.unlocked : false;
    session.gateReasons = gate?.reasons ?? [];
    session.state = 'CHARGING';
    session.startedAt = now;
    session.lastTickAt = now;
    session.interruptedAt = null;
    session.focusedSeconds = 0;
    session.damageDealt = 0;
    session.interruptionCount = 0;
    session.distractionsSettledAt = now;
    session.guardianBrokeAt = null;
    session.focusKind = input.focusKind ?? 'focus';
    session.lastDps = computeCombatDps('CHARGING', ctx.characterClass, ctx.energyLevel, ctx.skills);
    await session.save();
    await this.characterService.setCombatActive(userId, true);

    return this.broadcast(userId, this.toSnapshot(session, entity, ctx));
  }

  async tickCombat(userId: string = DEFAULT_USER_ID, now: Date = new Date()): Promise<CombatSnapshot> {
    const { session, ctx, entity } = await this.load(userId);
    if (session.state === 'IDLE') return this.toSnapshot(session, entity, ctx);

    if (session.state === 'INTERRUPTED') {
      if (await this.regen(session, entity, ctx.characterClass, now)) session.interruptedAt = now;
      session.lastTickAt = now;
    } else {
      await this.accrue(session, entity, ctx, now);
    }
    await session.save();
    return this.broadcast(userId, this.toSnapshot(session, entity, ctx));
  }

  /**
   * O Guardião viu uma distração durante o foco. Só quebra o combate se ela começou neste trecho de foco e ainda não
   * foi resolvida por outro caminho (registro da pessoa, Escudo ou pausa). Devolve se chegou ao combate.
   */
  async breakByDistraction(userId: string, startedAt: Date, now: Date = new Date()): Promise<boolean> {
    const session = await this.sessionModel
      .findOne({ userId: String(userId) })
      .lean()
      .exec();
    if (!session || (session.state !== 'CHARGING' && session.state !== 'FLOW_STATE')) return false;
    // o app fechado no meio do foco deixa a sessão aberta: sem batida recente, não há foco para quebrar
    const lastTick = session.lastTickAt?.getTime() ?? 0;
    if (now.getTime() - lastTick > MAX_TICK_SECONDS * 1000) return false;
    const focusingSince = session.distractionsSettledAt ?? session.startedAt;
    if (!focusingSince || startedAt < focusingSince) return false;
    await this.interruptCombat(userId, GUARDIAN_REASON, now);
    return true;
  }

  /** O Guardião viu alguma distração no foco que começou em `startedAt`? O Bloco Maker assim não é limpo. */
  async distractedSince(userId: string, startedAt: Date): Promise<boolean> {
    const found = await this.sessionModel.exists({
      userId: String(userId),
      guardianBrokeAt: { $gte: startedAt },
    });
    return Boolean(found);
  }

  async interruptCombat(
    userId: string = DEFAULT_USER_ID,
    reason = 'manual',
    now: Date = new Date(),
  ): Promise<CombatSnapshot> {
    const { session, ctx, entity } = await this.load(userId);
    if (session.state === 'IDLE') return this.toSnapshot(session, entity, ctx);

    // pausar o relógio não é falta: só interrupção registrada ou quebra de combo custa Sanidade
    const byGuardian = reason === GUARDIAN_REASON;
    const alreadyCounted =
      !byGuardian &&
      Boolean(session.guardianBrokeAt) &&
      !session.guardianBreakMatched &&
      now.getTime() - session.guardianBrokeAt!.getTime() <= SAME_DISTRACTION_MS;
    const penalizing = session.state !== 'INTERRUPTED' && reason !== 'pause' && !alreadyCounted;
    if (byGuardian) {
      session.guardianBrokeAt = now;
      session.guardianBreakMatched = false;
    } else if (alreadyCounted && reason !== 'pause') {
      session.guardianBreakMatched = true;
    }
    await this.accrue(session, entity, ctx, now);

    // sessão gravada antes da contagem: o dia marcado vale um uso
    const usesToday = session.shieldUsedDay === ctx.today ? session.shieldUses || 1 : 0;
    const shieldLimit = ctx.skills.includes('focus_second_wind') ? 2 : 1;

    if (
      penalizing &&
      reason !== 'combo-breaker' &&
      ctx.skills.includes('focus_interruption_shield') &&
      usesToday < shieldLimit
    ) {
      session.shieldUsedDay = ctx.today;
      session.shieldUses = usesToday + 1;
      session.distractionsSettledAt = now;
      await session.save();
      return this.broadcast(userId, this.toSnapshot(session, entity, ctx));
    }

    const causeKey = interruptionCauseKey(session);
    session.state = 'INTERRUPTED';
    session.interruptedAt = session.interruptedAt ?? now;
    session.lastTickAt = now;
    session.lastDps = 0;
    session.interruptionCount += 1;
    await session.save();

    let current = entity;
    if (penalizing) {
      // único lugar que cobra Sanidade por interrupção, venha ela do app ou do Guardião (ADR-023)
      await this.characterService.drainSanity(userId, ctx.characterClass.interruptionSanityDrain, {
        source: 'app',
        cause: byGuardian ? 'distraction' : 'interruption',
        causeKey,
      });
      const retreat = await this.roguelite.evaluateAndRetreat(userId, now);
      if (retreat.triggered) current = await this.findEntityForSession(session);
    }

    this.realtime.emitInterrupted(userId, {
      userId,
      taskId: session.taskId,
      entityId: session.entityId,
      reason,
      interruptionCount: session.interruptionCount,
      at: now.toISOString(),
    });
    this.logger.debug(`Combat interrupted for ${userId}: ${reason}`);
    return this.broadcast(userId, this.toSnapshot(session, current, ctx));
  }

  async resumeCombat(userId: string = DEFAULT_USER_ID, now: Date = new Date()): Promise<CombatSnapshot> {
    const { session, ctx, entity } = await this.load(userId);
    if (session.state === 'IDLE') return this.toSnapshot(session, entity, ctx);

    if (session.state === 'INTERRUPTED') {
      await this.regen(session, entity, ctx.characterClass, now);
      session.interruptedAt = null;
      session.state = this.fsmFor(session, ctx);
      session.lastDps = computeCombatDps(session.state, ctx.characterClass, ctx.energyLevel, ctx.skills);
    }
    // o tempo parado (pausa) não conta como foco
    session.lastTickAt = now;
    session.distractionsSettledAt = now;
    await session.save();
    return this.broadcast(userId, this.toSnapshot(session, entity, ctx));
  }

  async finishCombat(
    userId: string = DEFAULT_USER_ID,
    opts?: { completed?: boolean; now?: Date },
  ): Promise<CombatSnapshot> {
    const now = opts?.now ?? new Date();
    const { session, ctx, entity } = await this.load(userId);
    await this.accrue(session, entity, ctx, now);

    // `completed` é a tarefa real concluída, não o fim de um pomodoro
    if (opts?.completed && entity && entity.status === 'active') {
      entity.currentHp = 0;
      entity.status = 'defeated';
      await entity.save();
    }

    session.state = 'IDLE';
    session.lastDps = 0;
    session.startedAt = null;
    session.lastTickAt = null;
    session.interruptedAt = !opts?.completed && entity && entity.status === 'active' ? now : null;
    await session.save();
    await this.characterService.setCombatActive(userId, false);

    return this.broadcast(userId, this.toSnapshot(session, entity, ctx));
  }

  /** Derrota a entidade RPG de uma tarefa concluída mesmo fora do combate/foco ativo. */
  async defeatEntityForTask(userId: string = DEFAULT_USER_ID, taskId: string): Promise<boolean> {
    if (!taskId) return false;
    const res = await this.entityModel
      .updateOne({ userId, taskId, status: 'active' }, { $set: { currentHp: 0, status: 'defeated' } })
      .exec();
    return res.modifiedCount > 0;
  }

  /** Utilitário da habilidade `exec_tactical_break`: decompõe missão em 3 micro-passos táticos. */
  async tacticalBreak(
    userId: string = DEFAULT_USER_ID,
    taskId?: string,
  ): Promise<{ applied: boolean; reason?: string; taskId?: string; steps?: string[] }> {
    const modState = await this.characterService.modifierState(userId).catch(() => null);
    if (!modState?.unlockedSkillIds?.includes('exec_tactical_break')) {
      return { applied: false, reason: 'skill-locked' };
    }
    const session = await this.sessionModel.findOne({ userId }).lean().exec();
    const targetTaskId = taskId?.trim() || session?.taskId || '';
    if (!targetTaskId || !this.tasks) {
      return { applied: false, reason: 'task-not-found' };
    }
    const task = await this.tasks.findById(targetTaskId);
    if (!task) {
      return { applied: false, reason: 'task-not-found' };
    }

    const existing = Array.isArray(task.checklist) ? task.checklist : [];
    if (existing.length > 0) {
      const normalized = existing.map((entry, idx) =>
        typeof entry === 'string'
          ? { id: `chk-${idx}`, item: entry, completed: false, order: idx }
          : { ...entry, order: entry.order ?? idx },
      );
      const pending = normalized.filter((e) => !e.completed);
      const alreadyHasTactical = normalized.some((e) => e.item.startsWith('[Tático]'));
      if (pending.length > 0 && !alreadyHasTactical) {
        const micro = {
          id: `tactical-${Date.now()}`,
          item: `[Tático] Destravar 5 min em: ${pending[0].item}`,
          completed: false,
          order: 0,
        };
        const nextList = [micro, ...normalized].map((e, i) => ({ ...e, order: i }));
        await this.tasks.update(targetTaskId, { checklist: nextList });
        return {
          applied: true,
          taskId: targetTaskId,
          steps: nextList
            .filter((e) => !e.completed)
            .slice(0, 4)
            .map((e) => e.item),
        };
      }
      return {
        applied: true,
        taskId: targetTaskId,
        steps: (pending.length ? pending : normalized).slice(0, 4).map((e) => e.item),
      };
    }

    const descParts = String(task.description ?? '')
      .split(/[\n;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 6)
      .slice(0, 2);
    const planned = Number(task.pomodorosPlanned ?? 0);
    const blockHint = planned > 1 ? '1 bloco de 25 min' : '1 sprint de 5 min';
    const steps =
      descParts.length >= 2
        ? [
            `Preparar ${blockHint} para: ${descParts[0]}`,
            `Avançar na etapa: ${descParts[1]}`,
            `Validar entrega de "${task.name}"`,
          ]
        : [
            `Abrir "${task.name}" e fazer ${blockHint} na parte mais clara`,
            descParts[0]
              ? `Executar ponto-chave: ${descParts[0]}`
              : `Concluir o núcleo principal de "${task.name}"`,
            `Revisar critérios e fechar "${task.name}"`,
          ];
    await this.tasks.update(targetTaskId, {
      checklist: steps.map((item, idx) => ({
        id: `tactical-${Date.now()}-${idx}`,
        item,
        completed: false,
        order: idx,
      })),
    });
    return { applied: true, taskId: targetTaskId, steps };
  }
}
