import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { levelForXp } from '../rules/reward-rules.util';
import {
  SKILL_TREE_CATALOG,
  SKILL_TREE_VERSION,
  computeSkillEvidence,
  findSkillNode,
  meetsEvidence,
  type SkillEvidenceSummary,
  type SkillNodeDefinition,
} from '../rules/skill-tree.catalog';
import { GameLedgerService } from './game-ledger.service';

export interface SkillNodeView extends SkillNodeDefinition {
  unlocked: boolean;
  prereqMet: boolean;
  evidenceMet: boolean;
  canUnlock: boolean;
}

export interface SkillTreeSnapshot {
  version: number;
  level: number;
  totalPoints: number;
  availablePoints: number;
  unlockedSkillIds: string[];
  evidence: SkillEvidenceSummary;
  nodes: SkillNodeView[];
}

@Injectable()
export class SkillTreeService {
  constructor(private readonly ledger: GameLedgerService) {}

  async getSkillTree(userId: string): Promise<SkillTreeSnapshot> {
    const [state, entries] = await Promise.all([
      this.ledger.getState(userId),
      this.ledger.evidenceEntries(userId),
    ]);

    const level = Math.max(1, levelForXp(Number(state.xp ?? 0)));
    const unlockedSkillIds = Array.isArray(state.extra?.unlockedSkillIds)
      ? (state.extra.unlockedSkillIds as string[])
      : [];
    const unlockedSet = new Set(unlockedSkillIds);
    const totalPoints = level;
    const availablePoints = Math.max(0, totalPoints - unlockedSkillIds.length);
    const evidence = computeSkillEvidence(
      entries as Array<{ kind?: string; dayKey?: string; meta?: Record<string, unknown> }>,
    );

    const nodes: SkillNodeView[] = SKILL_TREE_CATALOG.map((node) => {
      const unlocked = unlockedSet.has(node.id);
      const prereqMet = !node.requires || unlockedSet.has(node.requires);
      const evidenceMet = meetsEvidence(evidence, node.evidence);
      const canUnlock = !unlocked && prereqMet && evidenceMet && availablePoints >= 1;
      return {
        ...node,
        unlocked,
        prereqMet,
        evidenceMet,
        canUnlock,
      };
    });

    return {
      version: SKILL_TREE_VERSION,
      level,
      totalPoints,
      availablePoints,
      unlockedSkillIds,
      evidence,
      nodes,
    };
  }

  async unlockSkill(userId: string, skillId: string): Promise<SkillTreeSnapshot> {
    const node = findSkillNode(skillId);
    if (!node) {
      throw new NotFoundException(`Habilidade "${skillId}" não encontrada no catálogo.`);
    }

    const snapshot = await this.getSkillTree(userId);
    const view = snapshot.nodes.find((n) => n.id === skillId)!;

    if (view.unlocked) {
      throw new BadRequestException('Habilidade já desbloqueada.');
    }
    if (!view.prereqMet) {
      throw new BadRequestException('Pré-requisito de ramo ainda não desbloqueado.');
    }
    if (!view.evidenceMet) {
      throw new BadRequestException('Evidência real insuficiente no livro-razão.');
    }
    if (snapshot.availablePoints < 1) {
      throw new BadRequestException('Nenhum Ponto de Habilidade disponível.');
    }

    const nextIds = [...snapshot.unlockedSkillIds, skillId];
    await this.ledger.setExtra(userId, { unlockedSkillIds: nextIds });
    return this.getSkillTree(userId);
  }
}
