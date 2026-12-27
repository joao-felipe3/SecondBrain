export const SKILL_TREE_VERSION = 2;

export type SkillBranch = 'focus' | 'execution' | 'consistency';

export interface SkillEvidenceRequirement {
  minDeepQuests?: number;
  minMakerBlocks?: number;
  minActiveDays?: number;
}

export interface SkillNodeDefinition {
  id: string;
  branch: SkillBranch;
  branchLabel: string;
  name: string;
  description: string;
  requires?: string;
  evidence: SkillEvidenceRequirement;
}

export interface SkillEvidenceSummary {
  deepQuests: number;
  makerBlocks: number;
  activeDays: number;
}

export const SKILL_TREE_CATALOG: readonly SkillNodeDefinition[] = [
  // Ramo: Foco
  {
    id: 'focus_quick_flow',
    branch: 'focus',
    branchLabel: 'Foco',
    name: 'Fluxo Acelerado',
    description: 'No foco, o Fluxo começa 2 minutos antes. É nele que o herói bate mais forte.',
    evidence: { minDeepQuests: 3 },
  },
  {
    id: 'focus_interruption_shield',
    branch: 'focus',
    branchLabel: 'Foco',
    name: 'Escudo de Concentração',
    description: 'A primeira interrupção do dia no foco não para o combate nem custa Sanidade.',
    requires: 'focus_quick_flow',
    evidence: { minMakerBlocks: 2 },
  },
  {
    id: 'focus_deep_mastery',
    branch: 'focus',
    branchLabel: 'Foco',
    name: 'Maestria Profunda',
    description: 'Tarefas difíceis ou longas e Blocos Maker rendem 10% a mais de XP.',
    requires: 'focus_interruption_shield',
    evidence: { minDeepQuests: 8, minMakerBlocks: 5 },
  },
  {
    id: 'focus_second_wind',
    branch: 'focus',
    branchLabel: 'Foco',
    name: 'Segundo Fôlego',
    description: 'O Escudo de Concentração passa a segurar 2 interrupções por dia.',
    requires: 'focus_deep_mastery',
    evidence: { minDeepQuests: 30, minMakerBlocks: 20 },
  },

  // Ramo: Execução
  {
    id: 'exec_anchor_extend',
    branch: 'execution',
    branchLabel: 'Execução',
    name: 'Eco da Âncora',
    description:
      'Tarefas feitas no Combo, logo depois de uma âncora da rotina, rendem 10% a mais de XP.',
    evidence: { minDeepQuests: 2 },
  },
  {
    id: 'exec_tactical_break',
    branch: 'execution',
    branchLabel: 'Execução',
    name: 'Decomposição Tática',
    description:
      'O golpe crítico tira 25% da vida do inimigo, em vez de 20%, e volta na metade do tempo. No foco, aparece o botão “Decompor missão”.',
    requires: 'exec_anchor_extend',
    evidence: { minDeepQuests: 5 },
  },
  {
    id: 'exec_blitz_opener',
    branch: 'execution',
    branchLabel: 'Execução',
    name: 'Abertura Relâmpago',
    description: 'Nos primeiros minutos do foco, antes do Fluxo, o herói bate 15% mais forte.',
    requires: 'exec_tactical_break',
    evidence: { minDeepQuests: 10 },
  },
  {
    id: 'exec_long_anchor',
    branch: 'execution',
    branchLabel: 'Execução',
    name: 'Âncora Longa',
    description: 'O Combo depois de uma âncora dura 10 minutos a mais.',
    requires: 'exec_blitz_opener',
    evidence: { minDeepQuests: 40 },
  },

  // Ramo: Consistência
  {
    id: 'cons_extra_freeze',
    branch: 'consistency',
    branchLabel: 'Consistência',
    name: 'Reserva de Inverno',
    description: 'Mais 1 congelamento por mês: um dia sem ação não quebra a sua sequência.',
    evidence: { minActiveDays: 7 },
  },
  {
    id: 'cons_threat_radar',
    branch: 'consistency',
    branchLabel: 'Consistência',
    name: 'Radar de Ameaça',
    description: 'O plano do dia puxa para cima as tarefas atrasadas e as que vencem até amanhã.',
    requires: 'cons_extra_freeze',
    evidence: { minActiveDays: 14, minDeepQuests: 4 },
  },
  {
    id: 'cons_steady_aura',
    branch: 'consistency',
    branchLabel: 'Consistência',
    name: 'Aura Inabalável',
    description: 'Com 7 dias seguidos ou mais, cada tarefa concluída rende 10% a mais de XP.',
    requires: 'cons_threat_radar',
    evidence: { minActiveDays: 21 },
  },
  {
    id: 'cons_deep_roots',
    branch: 'consistency',
    branchLabel: 'Consistência',
    name: 'Raízes Fundas',
    description: 'Mais 1 congelamento por mês, somado ao da Reserva de Inverno.',
    requires: 'cons_steady_aura',
    evidence: { minActiveDays: 90 },
  },
] as const;

export function findSkillNode(skillId: string): SkillNodeDefinition | undefined {
  return SKILL_TREE_CATALOG.find((n) => n.id === skillId);
}

/**
 * Extrai evidência real dos dias com ação do livro-razão (anti-grind), pelos campos que o `GameEventsListener` grava:
 * - Micro-tarefas triviais (dificuldade < 3 e < 3 pomodoros) e upkeeps NÃO contam como Quests profundas.
 */
export function computeSkillEvidence(
  entries: Array<{ kind?: string; dayKey?: string; meta?: Record<string, unknown> }>,
): SkillEvidenceSummary {
  let deepQuests = 0;
  let makerBlocks = 0;
  const activeDays = new Set<string>();

  for (const entry of entries) {
    const meta = entry.meta ?? {};
    if (entry.dayKey) activeDays.add(entry.dayKey);
    if (entry.kind === 'task-completed') {
      const taskKind = typeof meta.taskKind === 'string' ? meta.taskKind : 'quest';
      const difficulty = Number(meta.difficulty ?? 0);
      const pomodoros = Number(meta.pomodorosDid ?? 0);
      if (taskKind !== 'upkeep' && (difficulty >= 3 || pomodoros >= 3)) {
        deepQuests += 1;
      }
    } else if (
      entry.kind === 'focus-session' &&
      meta.sessionKind === 'maker' &&
      meta.completed === true
    ) {
      makerBlocks += 1;
    }
  }

  return {
    deepQuests,
    makerBlocks,
    activeDays: activeDays.size,
  };
}

export function meetsEvidence(evidence: SkillEvidenceSummary, req: SkillEvidenceRequirement): boolean {
  if (req.minDeepQuests && evidence.deepQuests < req.minDeepQuests) return false;
  if (req.minMakerBlocks && evidence.makerBlocks < req.minMakerBlocks) return false;
  if (req.minActiveDays && evidence.activeDays < req.minActiveDays) return false;
  return true;
}
