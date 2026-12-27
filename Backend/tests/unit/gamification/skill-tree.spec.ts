import {
  computeCombatDps,
  effectiveFlowThresholdMinutes,
} from '../../../src/combat/rules/combat-fsm.util';
import { ADVENTURER_CLASS } from '../../../src/gamification/rules/character-classes';
import { activeModifiers } from '../../../src/gamification/rules/active-modifiers';
import { applyModifiers } from '../../../src/gamification/rules/reward-modifiers';
import {
  computeSkillEvidence,
  SKILL_TREE_CATALOG,
} from '../../../src/gamification/rules/skill-tree.catalog';
import { SkillTreeService } from '../../../src/gamification/services/skill-tree.service';
import { scoreTask } from '../../../src/projects/services/planning/day-plan.util';

describe('Skill Tree por Evidência (Fase 10, Fatia 5)', () => {
  it('describes every skill in plain words, without the names used in the code', () => {
    for (const { description } of SKILL_TREE_CATALOG) {
      expect(description).not.toMatch(/_|\b(?:CHARGING|INTERRUPTED|DPS|Boss|Quests?|streak)\b/);
    }
  });

  it('enforces anti-grind: trivial micro-tasks and upkeeps do not count as deepQuests', () => {
    const evidence = computeSkillEvidence([
      // Micro-tarefa trivial (dificuldade 1, pomodoros 1) -> NÃO conta
      {
        kind: 'task-completed',
        dayKey: '2026-12-01',
        meta: { taskKind: 'quest', difficulty: 1, pomodorosDid: 1 },
      },
      // Upkeep mesmo com dificuldade 4 -> NÃO conta
      {
        kind: 'task-completed',
        dayKey: '2026-12-02',
        meta: { taskKind: 'upkeep', difficulty: 4, pomodorosDid: 4 },
      },
      // Quest profunda (dificuldade 3) -> CONTA
      {
        kind: 'task-completed',
        dayKey: '2026-12-03',
        meta: { taskKind: 'quest', difficulty: 3, pomodorosDid: 1 },
      },
      // Bloco Maker completo -> CONTA
      { kind: 'focus-session', dayKey: '2026-12-03', meta: { sessionKind: 'maker', completed: true } },
    ]);

    expect(evidence.deepQuests).toBe(1);
    expect(evidence.makerBlocks).toBe(1);
    expect(evidence.activeDays).toBe(3);
  });

  it('validates prerequisites, evidence, and level skill points on unlock', async () => {
    let extra: Record<string, unknown> = { unlockedSkillIds: [] };
    const entries = [
      { kind: 'task-completed', dayKey: '2026-12-01', meta: { taskKind: 'quest', difficulty: 3 } },
      { kind: 'task-completed', dayKey: '2026-12-02', meta: { taskKind: 'quest', difficulty: 4 } },
      { kind: 'task-completed', dayKey: '2026-12-03', meta: { taskKind: 'quest', difficulty: 3 } },
      { kind: 'focus-session', dayKey: '2026-12-03', meta: { sessionKind: 'maker', completed: true } },
      { kind: 'focus-session', dayKey: '2026-12-04', meta: { sessionKind: 'maker', completed: true } },
    ];
    const ledger = {
      getState: jest.fn(async () => ({ xp: 500, extra })),
      evidenceEntries: jest.fn(async () => entries),
      setExtra: jest.fn(async (_u: string, patch: Record<string, unknown>) => {
        extra = { ...extra, ...patch };
      }),
    };

    const service = new SkillTreeService(ledger as never);
    const initial = await service.getSkillTree('default-user');
    expect(initial.level).toBeGreaterThanOrEqual(2);
    expect(initial.availablePoints).toBe(initial.level);

    // Tentar desbloquear nó 2 do ramo sem o pré-requisito falha
    await expect(service.unlockSkill('default-user', 'focus_interruption_shield')).rejects.toThrow(
      /Pré-requisito/,
    );

    // Desbloquear nó 1 (focus_quick_flow) funciona com 3 deepQuests
    const afterFirst = await service.unlockSkill('default-user', 'focus_quick_flow');
    expect(afterFirst.unlockedSkillIds).toContain('focus_quick_flow');
    expect(afterFirst.availablePoints).toBe(initial.totalPoints - 1);

    // Agora nó 2 (focus_interruption_shield) desbloqueia com 2 makerBlocks
    const afterSecond = await service.unlockSkill('default-user', 'focus_interruption_shield');
    expect(afterSecond.unlockedSkillIds).toEqual(['focus_quick_flow', 'focus_interruption_shield']);
  });

  it('applies real bonuses in CombatFsm, activeModifiers, and day-plan Threat Radar', () => {
    // CombatFsm: focus_quick_flow reduz limiar de 16 -> 14; exec_blitz_opener dá +15% DPS em CHARGING
    expect(effectiveFlowThresholdMinutes(ADVENTURER_CLASS, 60, ['focus_quick_flow'])).toBe(14);
    expect(computeCombatDps('CHARGING', ADVENTURER_CLASS, 60, ['exec_blitz_opener'])).toBe(1.15);

    // activeModifiers: focus_deep_mastery dá +10% XP em Maker completo
    const mods = activeModifiers({ deepFocusBonus: 0 }, { unlockedSkillIds: ['focus_deep_mastery'] });
    const out = applyModifiers(
      { xp: 100, coins: 20, hp: 0, explanation: [] },
      {
        source: 'focus-session',
        dayKey: '2026-12-10',
        seed: 'test-seed',
        facts: { kind: 'maker', completed: true },
      },
      mods,
    );
    expect(out.reward.xp).toBe(110);

    // day-plan: cons_threat_radar aumenta score de tarefa vencendo hoje
    const task = { id: 't-1', name: 'Urgente', deadline: '2026-12-10T18:00:00Z' };
    const baseScore = scoreTask(task, {
      today: '2026-12-10',
      tzOffsetMinutes: 0,
      capacityMinutes: 240,
    }).score;
    const radarScore = scoreTask(task, {
      today: '2026-12-10',
      tzOffsetMinutes: 0,
      capacityMinutes: 240,
      threatRadar: true,
    }).score;
    expect(radarScore).toBeGreaterThan(baseScore);
  });
});
