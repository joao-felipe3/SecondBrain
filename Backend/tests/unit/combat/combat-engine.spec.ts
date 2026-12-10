import * as crypto from 'node:crypto';
import {
  ADVENTURER_CLASS,
  GUARDIAN_CLASS,
  MAGE_CLASS,
  ROGUE_CLASS,
} from '../../../src/gamification/rules/character-classes';
import {
  computeBossRegen,
  computeCombatDps,
  effectiveFlowThresholdMinutes,
  evaluateFsmState,
} from '../../../src/combat/rules/combat-fsm.util';
import { verifyGithubHmac256 } from '../../../src/combat/github-webhook.controller';
import { CriticalStrikeService } from '../../../src/combat/services/critical-strike.service';
import type { CombatRealtimeBus } from '../../../src/combat/services/combat-realtime.bus';

function makeEntityDoc(overrides: Partial<Record<string, unknown>> = {}) {
  const doc: Record<string, unknown> = {
    _id: 'ent-1',
    userId: 'default-user',
    taskId: '65f000000000000000000001',
    projectId: 'proj-1',
    kind: 'boss',
    narrativeTitle: 'Dragão da Arquitetura',
    monsterType: 'boss',
    maxHp: 1000,
    currentHp: 1000,
    status: 'active',
    save: jest.fn(async () => doc),
    ...overrides,
  };
  return doc;
}

describe('Combat FSM & CriticalStrike (Fase 10, Fatia 3)', () => {
  describe('FSM transitions, DPS by class & energy, REGEN', () => {
    it('transits IDLE -> CHARGING -> FLOW_STATE -> INTERRUPTED', () => {
      expect(evaluateFsmState({ active: false, elapsedFocusMinutes: 0 })).toBe('IDLE');
      expect(
        evaluateFsmState({
          active: true,
          elapsedFocusMinutes: 10,
          characterClass: ADVENTURER_CLASS,
          energyLevel: 60,
        }),
      ).toBe('CHARGING');
      expect(
        evaluateFsmState({
          active: true,
          elapsedFocusMinutes: 16,
          characterClass: ADVENTURER_CLASS,
          energyLevel: 60,
        }),
      ).toBe('FLOW_STATE');
      expect(
        evaluateFsmState({
          active: true,
          interrupted: true,
          elapsedFocusMinutes: 25,
          characterClass: ADVENTURER_CLASS,
        }),
      ).toBe('INTERRUPTED');
    });

    it('couples CharacterClass and EnergyReader to flow threshold and DPS', () => {
      // Mago entra em Flow aos 12 min com energia normal, mas energia baixa (<40) sobe o limiar
      expect(effectiveFlowThresholdMinutes(MAGE_CLASS, 60)).toBe(12);
      expect(effectiveFlowThresholdMinutes(MAGE_CLASS, 30)).toBe(16);

      expect(computeCombatDps('IDLE', ADVENTURER_CLASS, 60)).toBe(0);
      expect(computeCombatDps('INTERRUPTED', MAGE_CLASS, 60)).toBe(0);
      expect(computeCombatDps('CHARGING', ADVENTURER_CLASS, 60)).toBe(1);
      expect(computeCombatDps('FLOW_STATE', ADVENTURER_CLASS, 60)).toBe(5);
      // Ladino bate mais forte em CHARGING; Mago bate mais forte em FLOW_STATE
      expect(computeCombatDps('CHARGING', ROGUE_CLASS, 60)).toBeGreaterThan(
        computeCombatDps('CHARGING', ADVENTURER_CLASS, 60),
      );
      expect(computeCombatDps('FLOW_STATE', MAGE_CLASS, 60)).toBeGreaterThan(
        computeCombatDps('FLOW_STATE', ADVENTURER_CLASS, 60),
      );
    });

    it('applies REGEN only after > 10 min in INTERRUPTED and respects Guardian resistance', () => {
      const baseTime = new Date('2026-12-10T10:00:00Z');
      // 8 min: sem regen
      const withinGrace = computeBossRegen({
        currentHp: 500,
        maxHp: 1000,
        interruptedAt: baseTime,
        now: new Date(baseTime.getTime() + 8 * 60_000),
        characterClass: ADVENTURER_CLASS,
      });
      expect(withinGrace.applied).toBe(false);
      expect(withinGrace.nextHp).toBe(500);

      // 1 hora inativa: +5% de Max_HP = +50 HP para Aventureiro
      const oneHour = computeBossRegen({
        currentHp: 500,
        maxHp: 1000,
        interruptedAt: baseTime,
        now: new Date(baseTime.getTime() + 60 * 60_000),
        characterClass: ADVENTURER_CLASS,
      });
      expect(oneHour.applied).toBe(true);
      expect(oneHour.nextHp).toBe(550);

      // Guardião tem resistência a regen
      const guardianOneHour = computeBossRegen({
        currentHp: 500,
        maxHp: 1000,
        interruptedAt: baseTime,
        now: new Date(baseTime.getTime() + 60 * 60_000),
        characterClass: GUARDIAN_CLASS,
      });
      expect(guardianOneHour.regenAmount).toBeLessThan(oneHour.regenAmount);
    });
  });

  describe('CriticalStrikeService & GitHub HMAC-SHA256', () => {
    function buildService(options: {
      entities?: Array<Record<string, unknown>>;
      projects?: Array<Record<string, unknown>>;
      logs?: Array<Record<string, unknown>>;
    }) {
      const logs = options.logs ?? [];
      const entities = options.entities ?? [makeEntityDoc()];
      const strikeLogModel = {
        findOne: jest.fn((query: Record<string, unknown>) => ({
          lean: () => ({
            exec: async () =>
              logs.find((l) => {
                if (query.triggerKey && l.triggerKey !== query.triggerKey) return false;
                if (query.entityId && l.entityId !== query.entityId) return false;
                const createdFilter = query.createdAt as { $gte?: Date } | undefined;
                if (createdFilter?.$gte && new Date(l.createdAt as Date) < createdFilter.$gte) {
                  return false;
                }
                return true;
              }) ?? null,
          }),
        })),
        create: jest.fn(async (doc: Record<string, unknown>) => {
          logs.push(doc);
          return doc;
        }),
      };

      const entityModel = {
        findById: jest.fn((id: string) => ({
          exec: async () => entities.find((e) => e._id === id) ?? null,
        })),
        findOne: jest.fn((query: Record<string, unknown>) => ({
          exec: async () =>
            entities.find((e) => {
              if (query.taskId && typeof query.taskId === 'string' && e.taskId !== query.taskId) {
                return false;
              }
              const taskIn = (query.taskId as { $in?: string[] } | undefined)?.$in;
              if (taskIn && !taskIn.includes(String(e.taskId))) return false;
              const projIn = (query.projectId as { $in?: string[] } | undefined)?.$in;
              if (projIn && !projIn.includes(String(e.projectId))) return false;
              if (query.kind && e.kind !== query.kind) return false;
              if (query.status && e.status !== query.status) return false;
              return true;
            }) ?? null,
        })),
      };

      const sessionModel = {
        findOne: jest.fn(() => ({ lean: () => ({ exec: async () => null }) })),
      };

      const projects = {
        find: jest.fn(async () => options.projects ?? []),
      };

      const realtime = {
        emitCriticalStrike: jest.fn(),
        emitState: jest.fn(),
        emitDamage: jest.fn(),
        emitInterrupted: jest.fn(),
      } as unknown as CombatRealtimeBus;

      const service = new CriticalStrikeService(
        strikeLogModel as never,
        entityModel as never,
        sessionModel as never,
        projects as never,
        realtime,
      );

      return { service, entities, logs, realtime };
    }

    it('applies -20% Max_HP on checklist step and enforces 10-min cooldown + idempotency', async () => {
      const entity = makeEntityDoc({ maxHp: 1000, currentHp: 1000 });
      const { service, realtime } = buildService({ entities: [entity] });
      const t0 = new Date('2026-12-10T12:00:00Z');

      const first = await service.triggerChecklistStep('default-user', {
        taskId: '65f000000000000000000001',
        stepId: 'step-1',
        now: t0,
      });
      expect(first.applied).toBe(true);
      expect(first.damage).toBe(200);
      expect(entity.currentHp).toBe(800);
      expect(realtime.emitCriticalStrike).toHaveBeenCalledTimes(1);

      // Idempotência pela mesma chave
      const dup = await service.triggerChecklistStep('default-user', {
        taskId: '65f000000000000000000001',
        stepId: 'step-1',
        now: new Date(t0.getTime() + 15 * 60_000),
      });
      expect(dup).toEqual({ applied: false, reason: 'duplicate' });

      // Cooldown de 10 min para outro passo no mesmo boss
      const cooldown = await service.triggerChecklistStep('default-user', {
        taskId: '65f000000000000000000001',
        stepId: 'step-2',
        now: new Date(t0.getTime() + 5 * 60_000),
      });
      expect(cooldown).toEqual({ applied: false, reason: 'cooldown' });
    });

    it('applies critical strike on clean Maker block and rejects interrupted ones', async () => {
      const entity = makeEntityDoc({ maxHp: 500, currentHp: 500 });
      const { service } = buildService({ entities: [entity] });

      const dirty = await service.triggerCleanMakerBlock('default-user', {
        sessionId: 'sess-1',
        taskId: '65f000000000000000000001',
        interruptionCount: 2,
      });
      expect(dirty).toEqual({ applied: false, reason: 'not-clean' });

      const clean = await service.triggerCleanMakerBlock('default-user', {
        sessionId: 'sess-2',
        taskId: '65f000000000000000000001',
        interruptionCount: 0,
      });
      expect(clean.applied).toBe(true);
      expect(clean.damage).toBe(100);
      expect(entity.currentHp).toBe(400);
    });

    it('validates HMAC-SHA256 and isolates GitHub push target to linked githubRepo project', async () => {
      const secret = 'super-secret';
      const body = JSON.stringify({ after: 'abc123', repository: { full_name: 'org/app' } });
      const sig = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
      expect(verifyGithubHmac256(body, sig, secret)).toBe(true);
      expect(verifyGithubHmac256(body, 'sha256=deadbeef', secret)).toBe(false);

      const otherProjectBoss = makeEntityDoc({
        _id: 'ent-other',
        projectId: 'proj-idiomas',
        taskId: '65f000000000000000000099',
        maxHp: 1000,
        currentHp: 1000,
      });
      const linkedBoss = makeEntityDoc({
        _id: 'ent-linked',
        projectId: 'proj-code',
        taskId: '65f000000000000000000002',
        maxHp: 1000,
        currentHp: 1000,
      });
      const { service } = buildService({
        entities: [otherProjectBoss, linkedBoss],
        projects: [
          { id: 'proj-idiomas', userId: 'default-user', githubRepo: undefined },
          { id: 'proj-code', userId: 'default-user', githubRepo: 'org/app' },
        ],
      });

      const unlinked = await service.triggerGithubPush({
        repoFullName: 'org/unknown',
        commitSha: 'sha-1',
        deliveryId: 'del-1',
      });
      expect(unlinked).toEqual({ applied: false, reason: 'repo-not-linked' });
      expect(otherProjectBoss.currentHp).toBe(1000);

      const hit = await service.triggerGithubPush({
        repoFullName: 'org/app',
        commitSha: 'sha-2',
        deliveryId: 'del-2',
        commitMessage: 'feat: close 65f000000000000000000002',
      });
      expect(hit.applied).toBe(true);
      expect(hit.entityId).toBe('ent-linked');
      expect(linkedBoss.currentHp).toBe(800);
      expect(otherProjectBoss.currentHp).toBe(1000);
    });
  });
});
