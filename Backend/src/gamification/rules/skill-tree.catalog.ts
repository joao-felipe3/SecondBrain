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
    description: 'Reduz em 2 minutos o limiar para entrar em FLOW_STATE durante o foco.',
    evidence: { minDeepQuests: 3 },
  },
  {
    id: 'focus_interruption_shield',
    branch: 'focus',
    branchLabel: 'Foco',
    name: 'Escudo de Concentração',
    description: 'Absorve a 1ª interrupção leve do dia sem derrubar o combate para INTERRUPTED.',
    requires: 'focus_quick_flow',
    evidence: { minMakerBlocks: 2 },
  },
  {
    id: 'focus_deep_mastery',
    branch: 'focus',
    branchLabel: 'Foco',
    name: 'Maestria Profunda',
    description: '+10% de XP ao concluir Quests profundas ou Blocos Maker.',
    requires: 'focus_interruption_shield',
    evidence: { minDeepQuests: 8, minMakerBlocks: 5 },
  },
  {
    id: 'focus_second_wind',
    branch: 'focus',
    branchLabel: 'Foco',
    name: 'Segundo Fôlego',
    description: 'O Escudo de Concentração absorve 2 interrupções por dia.',
    requires: 'focus_deep_mastery',
    evidence: { minDeepQuests: 30, minMakerBlocks: 20 },
  },

  // Ramo: Execução
  {
    id: 'exec_anchor_extend',
    branch: 'execution',
    branchLabel: 'Execução',
    name: 'Eco da Âncora',
    description: '+10% de XP em tarefas concluídas dentro do Combo de Âncora.',
    evidence: { minDeepQuests: 2 },
  },
  {
    id: 'exec_tactical_break',
    branch: 'execution',
    branchLabel: 'Execução',
    name: 'Decomposição Tática',
    description: 'Aumenta o dano de CRITICAL_STRIKE em +5% do Max_HP do Boss.',
    requires: 'exec_anchor_extend',
    evidence: { minDeepQuests: 5 },
  },
  {
    id: 'exec_blitz_opener',
    branch: 'execution',
    branchLabel: 'Execução',
    name: 'Abertura Relâmpago',
    description: '+15% de DPS enquanto estiver na fase de aquecimento (CHARGING).',
    requires: 'exec_tactical_break',
    evidence: { minDeepQuests: 10 },
  },
  {
    id: 'exec_long_anchor',
    branch: 'execution',
    branchLabel: 'Execução',
    name: 'Âncora Longa',
    description: 'A janela do Combo de Âncora ganha 10 minutos.',
    requires: 'exec_blitz_opener',
    evidence: { minDeepQuests: 40 },
  },

  // Ramo: Consistência
  {
    id: 'cons_extra_freeze',
    branch: 'consistency',
    branchLabel: 'Consistência',
    name: 'Reserva de Inverno',
    description: 'Concede +1 congelamento de streak adicional por mês.',
    evidence: { minActiveDays: 7 },
  },
  {
    id: 'cons_threat_radar',
    branch: 'consistency',
    branchLabel: 'Consistência',
    name: 'Radar de Ameaça',
    description: 'Prioriza automaticamente tarefas com alto Threat_Level no Plano do Dia.',
    requires: 'cons_extra_freeze',
    evidence: { minActiveDays: 14, minDeepQuests: 4 },
  },
  {
    id: 'cons_steady_aura',
    branch: 'consistency',
    branchLabel: 'Consistência',
    name: 'Aura Inabalável',
    description: '+10% de XP quando o streak atual for de 7 ou mais dias.',
    requires: 'cons_threat_radar',
    evidence: { minActiveDays: 21 },
  },
  {
    id: 'cons_deep_roots',
    branch: 'consistency',
    branchLabel: 'Consistência',
    name: 'Raízes Fundas',
    description: 'Concede +1 congelamento de streak por mês, somado ao da Reserva de Inverno.',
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
