import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  isCharacterClassId,
  resolveCharacterClass,
  type CharacterClass,
} from '../../gamification/rules/character-classes';
import { CharacterService } from '../../gamification/services/character.service';
import { EnergyReaderService } from '../../gamification/services/energy-reader.service';
import { RpgEntity } from '../../rpg/schemas/rpg-entity.schema';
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
  focusKind: 'focus' | 'maker' | 'sprint' | null;
  startedAt: string | null;
  interruptedAt: string | null;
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
  ) {}

  private async resolveContext(userId: string): Promise<{
    characterClass: CharacterClass;
    energyLevel: number;
  }> {
    const [modState, energy] = await Promise.all([
      this.characterService.modifierState(userId).catch(() => null),
      this.energyReader.read(userId).catch(() => ({ level: 60 })),
    ]);
    const classId =
      modState && isCharacterClassId(modState.characterClass)
        ? modState.characterClass
        : undefined;
    return {
      characterClass: resolveCharacterClass(classId),
      energyLevel: energy.level,
    };
  }

  private async ensureSession(userId: string): Promise<CombatSession> {
    const existing = await this.sessionModel.findOne({ userId }).exec();
    if (existing) return existing;
    return this.sessionModel.create({ userId: userId || DEFAULT_USER_ID, state: 'IDLE' });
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
    characterClass: CharacterClass,
    energyLevel: number,
  ): CombatSnapshot {
    const dps = computeCombatDps(session.state, characterClass, energyLevel);
    return {
      userId: session.userId,
      taskId: session.taskId ?? null,
      projectId: session.projectId ?? null,
      entityId: session.entityId ?? null,
      state: session.state,
      dps,
      flowThresholdMinutes: effectiveFlowThresholdMinutes(characterClass, energyLevel),
      energyLevel,
      energyRisk: energyInterruptionRisk(energyLevel),
      focusedSeconds: session.focusedSeconds,
      damageDealt: session.damageDealt,
      interruptionCount: session.interruptionCount,
      focusKind: session.focusKind ?? null,
      startedAt: session.startedAt ? session.startedAt.toISOString() : null,
      interruptedAt: session.interruptedAt ? session.interruptedAt.toISOString() : null,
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

  async getState(userId: string = DEFAULT_USER_ID): Promise<CombatSnapshot> {
    const [session, { characterClass, energyLevel }] = await Promise.all([
      this.ensureSession(userId),
      this.resolveContext(userId),
    ]);
    const entity = await this.findEntityForSession(session);
    return this.toSnapshot(session, entity, characterClass, energyLevel);
  }

  async startCombat(
    userId: string = DEFAULT_USER_ID,
    input: StartCombatInput,
  ): Promise<CombatSnapshot> {
    const now = input.now ?? new Date();
    const [session, entity, { characterClass, energyLevel }] = await Promise.all([
      this.ensureSession(userId),
      this.entityModel.findOne({ taskId: input.taskId }).exec(),
      this.resolveContext(userId),
    ]);

    session.taskId = input.taskId;
    session.projectId = input.projectId ?? entity?.projectId ?? null;
    session.entityId = entity ? String(entity._id) : null;
    session.state = 'CHARGING';
    session.startedAt = now;
    session.lastTickAt = now;
    session.interruptedAt = null;
    session.focusedSeconds = 0;
    session.damageDealt = 0;
    session.interruptionCount = 0;
    session.focusKind = input.focusKind ?? 'focus';
    session.lastDps = computeCombatDps('CHARGING', characterClass, energyLevel);
    await session.save();

    const snapshot = this.toSnapshot(session, entity, characterClass, energyLevel);
    this.realtime.emitState(userId, snapshot as unknown as Record<string, unknown>);
    return snapshot;
  }

  async tickCombat(
    userId: string = DEFAULT_USER_ID,
    now: Date = new Date(),
  ): Promise<CombatSnapshot> {
    const [session, { characterClass, energyLevel }] = await Promise.all([
      this.ensureSession(userId),
      this.resolveContext(userId),
    ]);
    const entity = await this.findEntityForSession(session);

    if (session.state === 'IDLE') {
      return this.toSnapshot(session, entity, characterClass, energyLevel);
    }

    if (session.state === 'INTERRUPTED') {
      if (entity && entity.status === 'active') {
        const regen = computeBossRegen({
          currentHp: entity.currentHp,
          maxHp: entity.maxHp,
          interruptedAt: session.interruptedAt,
          now,
          characterClass,
        });
        if (regen.applied) {
          entity.currentHp = regen.nextHp;
          await entity.save();
          session.interruptedAt = now;
        }
      }
      session.lastTickAt = now;
      await session.save();
      const snap = this.toSnapshot(session, entity, characterClass, energyLevel);
      this.realtime.emitState(userId, snap as unknown as Record<string, unknown>);
      return snap;
    }

    const lastMs = session.lastTickAt ? session.lastTickAt.getTime() : now.getTime();
    const deltaSec = Math.max(0, (now.getTime() - lastMs) / 1000);
    session.focusedSeconds += Math.round(deltaSec);
    session.lastTickAt = now;

    const nextState = evaluateFsmState({
      active: true,
      elapsedFocusMinutes: session.focusedSeconds / 60,
      characterClass,
      energyLevel,
    });
    const dps = computeCombatDps(nextState, characterClass, energyLevel);
    const damage = Math.max(0, Math.round(dps * deltaSec));

    session.state = nextState;
    session.lastDps = dps;
    session.damageDealt += damage;

    if (entity && entity.status === 'active' && damage > 0) {
      entity.currentHp = Math.max(0, entity.currentHp - damage);
      if (entity.currentHp === 0) {
        entity.status = 'defeated';
      }
      await entity.save();
    }

    await session.save();

    const snap = this.toSnapshot(session, entity, characterClass, energyLevel);
    if (damage > 0) {
      this.realtime.emitDamage(userId, {
        userId,
        taskId: session.taskId,
        entityId: session.entityId,
        damage,
        dps,
        state: nextState,
        currentHp: entity?.currentHp ?? null,
        maxHp: entity?.maxHp ?? null,
      });
    }
    this.realtime.emitState(userId, snap as unknown as Record<string, unknown>);
    return snap;
  }

  async interruptCombat(
    userId: string = DEFAULT_USER_ID,
    reason = 'manual',
    now: Date = new Date(),
  ): Promise<CombatSnapshot> {
    const [session, { characterClass, energyLevel }] = await Promise.all([
      this.ensureSession(userId),
      this.resolveContext(userId),
    ]);
    const entity = await this.findEntityForSession(session);

    if (session.state !== 'IDLE') {
      session.state = 'INTERRUPTED';
      session.interruptedAt = session.interruptedAt ?? now;
      session.lastTickAt = now;
      session.lastDps = 0;
      session.interruptionCount += 1;
      await session.save();
    }

    const snap = this.toSnapshot(session, entity, characterClass, energyLevel);
    this.realtime.emitInterrupted(userId, {
      userId,
      taskId: session.taskId,
      entityId: session.entityId,
      reason,
      interruptionCount: session.interruptionCount,
      at: now.toISOString(),
    });
    this.realtime.emitState(userId, snap as unknown as Record<string, unknown>);
    this.logger.debug(`Combat interrupted for ${userId}: ${reason}`);
    return snap;
  }

  async resumeCombat(
    userId: string = DEFAULT_USER_ID,
    now: Date = new Date(),
  ): Promise<CombatSnapshot> {
    const [session, { characterClass, energyLevel }] = await Promise.all([
      this.ensureSession(userId),
      this.resolveContext(userId),
    ]);
    const entity = await this.findEntityForSession(session);

    if (session.state === 'INTERRUPTED') {
      if (entity && entity.status === 'active') {
        const regen = computeBossRegen({
          currentHp: entity.currentHp,
          maxHp: entity.maxHp,
          interruptedAt: session.interruptedAt,
          now,
          characterClass,
        });
        if (regen.applied) {
          entity.currentHp = regen.nextHp;
          await entity.save();
        }
      }
      session.interruptedAt = null;
      session.lastTickAt = now;
      session.state = evaluateFsmState({
        active: true,
        elapsedFocusMinutes: session.focusedSeconds / 60,
        characterClass,
        energyLevel,
      });
      session.lastDps = computeCombatDps(session.state, characterClass, energyLevel);
      await session.save();
    }

    const snap = this.toSnapshot(session, entity, characterClass, energyLevel);
    this.realtime.emitState(userId, snap as unknown as Record<string, unknown>);
    return snap;
  }

  async finishCombat(
    userId: string = DEFAULT_USER_ID,
    opts?: { completed?: boolean; now?: Date },
  ): Promise<CombatSnapshot> {
    const now = opts?.now ?? new Date();
    const [session, { characterClass, energyLevel }] = await Promise.all([
      this.ensureSession(userId),
      this.resolveContext(userId),
    ]);
    const entity = await this.findEntityForSession(session);

    if (opts?.completed && entity && entity.status === 'active') {
      entity.currentHp = 0;
      entity.status = 'defeated';
      await entity.save();
    }

    session.state = 'IDLE';
    session.lastDps = 0;
    session.startedAt = null;
    session.lastTickAt = null;
    session.interruptedAt = null;
    await session.save();

    const snap = this.toSnapshot(session, entity, characterClass, energyLevel);
    this.realtime.emitState(userId, snap as unknown as Record<string, unknown>);
    return snap;
  }
}
