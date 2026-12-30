export type ProficiencyTier = 'novice' | 'apprentice' | 'practitioner' | 'master';

export interface ModuleProficiency {
  id: string;
  order: number;
  title: string;
  kind: 'warmup' | 'core' | 'practice';
  status: 'pending' | 'in_progress' | 'completed';
  proficiency: number;
  tier: ProficiencyTier;
  loggedMinutes: number;
  estimatedMinutes: number;
  flashcardsCount: number;
  matureCount: number;
  quizScore: number | null;
}

export interface TrackMasteryTotals {
  modulesCompleted: number;
  totalModules: number;
  studyMinutes: number;
  studyDays: number;
  flashcardsTotal: number;
  flashcardsMature: number;
  quizzesGraded: number;
  averageQuizScore: number | null;
}

export interface SkillTreeNodeSummary {
  id: string;
  branch: 'focus' | 'execution' | 'consistency';
  branchLabel: string;
  name: string;
  description: string;
  unlocked: boolean;
  canUnlock: boolean;
}

export interface TrackProgress {
  trackId: string;
  trackTitle: string;
  overallProficiency: number;
  tier: ProficiencyTier;
  tierLabel: string;
  totals: TrackMasteryTotals;
  modules: ModuleProficiency[];
  skillTree: {
    level: number;
    availablePoints: number;
    unlockedCount: number;
    totalCount: number;
    nodes: SkillTreeNodeSummary[];
  };
}

export interface ProficiencyAssessment {
  overallScore: number;
  levelLabel: string;
  strengths: string[];
  gaps: string[];
  nextStep: string;
  usedAi: boolean;
  fallbackReason?: string;
}

export interface MarkdownExportPayload {
  filename: string;
  markdown: string;
  trackCount: number;
}

export const PROFICIENCY_TIER_LABELS: Record<ProficiencyTier, string> = {
  novice: 'Iniciante',
  apprentice: 'Aprendiz',
  practitioner: 'Praticante',
  master: 'Domínio',
};
