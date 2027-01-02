import { randomUUID } from 'crypto';
import type { StudyResourceData, StudySummaryData } from './academy-study.rules';

export const TUTOR_TONES = ['socratic', 'direct', 'practical', 'gentle'] as const;
export type TutorTone = (typeof TUTOR_TONES)[number];

export const STUDY_COMPLEXITIES = ['beginner', 'intermediate', 'advanced'] as const;
export type StudyComplexity = (typeof STUDY_COMPLEXITIES)[number];

export const TRACK_STATUSES = ['active', 'paused', 'completed', 'archived'] as const;
export type TrackStatus = (typeof TRACK_STATUSES)[number];

export const MODULE_KINDS = ['warmup', 'core', 'practice'] as const;
export type StudyModuleKind = (typeof MODULE_KINDS)[number];

export const MODULE_STATUSES = ['pending', 'in_progress', 'completed'] as const;
export type StudyModuleStatus = (typeof MODULE_STATUSES)[number];

export const PREREQUISITE_STATUSES = ['known', 'needs-warmup', 'skipped'] as const;
export type PrerequisiteStatus = (typeof PREREQUISITE_STATUSES)[number];

export const ROADMAP_SOURCES = ['manual', 'rule', 'ai'] as const;
export type RoadmapSource = (typeof ROADMAP_SOURCES)[number];

export interface TutorConfig {
  name: string;
  tone: TutorTone;
  complexity: StudyComplexity;
}

export interface StudyPrivacy {
  allowAi: boolean;
  shareBackground: boolean;
  shareStudyHistory: boolean;
  allowWebResearch: boolean;
  /** As notas ligadas à trilha, menos as particulares, podem virar material da IA (item 16). */
  useMyNotes: boolean;
}

export interface StudyPrerequisiteData {
  id: string;
  topic: string;
  reason: string;
  status: PrerequisiteStatus;
  warmupModuleId: string | null;
}

/** A tarefa ou o pacote do projeto que um módulo acompanha, como estava quando foram ligados (Fase 18, item 28). */
export interface ModuleLink {
  taskId: string | null;
  packageId: string | null;
  title: string;
  minutes: number;
}

export interface StudyModuleData {
  id: string;
  order: number;
  title: string;
  summary: string;
  kind: StudyModuleKind;
  estimatedMinutes: number;
  status: StudyModuleStatus;
  objectives: string[];
  resources: StudyResourceData[];
  summaries: StudySummaryData[];
  quickNotes?: string;
  completedAt: Date | null;
  link?: ModuleLink | null;
}

export interface StudyTrackSummary {
  totalModules: number;
  completedModules: number;
  warmupCount: number;
  needsWarmupCount: number;
  totalEstimatedMinutes: number;
  remainingMinutes: number;
  progressPercent: number;
  resourcesCount: number;
  summariesCount: number;
}

export interface PlannedPrerequisite {
  topic: string;
  reason: string;
  needsWarmup: boolean;
  warmupTitle?: string;
  warmupMinutes?: number;
}

export interface PlannedModule {
  title: string;
  summary: string;
  kind: StudyModuleKind;
  estimatedMinutes: number;
  objectives: string[];
}

export interface StudyPlanDraft {
  prerequisites: PlannedPrerequisite[];
  modules: PlannedModule[];
}

export const DEFAULT_TUTOR_CONFIG: TutorConfig = {
  name: 'Mentor da Academia',
  tone: 'practical',
  complexity: 'intermediate',
};

/** Privacidade conservadora por padrão: histórico e busca web só entram com aceite explícito (Item 15). */
export const DEFAULT_STUDY_PRIVACY: StudyPrivacy = {
  allowAi: true,
  shareBackground: true,
  shareStudyHistory: false,
  allowWebResearch: false,
  useMyNotes: false,
};

export function makeAcademyId(prefix: 'mod' | 'pre'): string {
  return `${prefix}-${randomUUID().slice(0, 10)}`;
}

/** O teto de módulos numa trilha: um plano grande tem dezenas de pacotes. */
export const MAX_TRACK_MODULES = 120;
/** Um módulo ligado traz a estimativa do projeto, que vai de um capítulo curto a um pacote de muitas horas. */
export const MODULE_MINUTES = { min: 5, max: 6000 } as const;

export function clampLinkedMinutes(value: number): number {
  if (!Number.isFinite(value)) return 45;
  return Math.max(MODULE_MINUTES.min, Math.min(MODULE_MINUTES.max, Math.round(value)));
}

/** O que a pessoa digita ou a IA propõe. */
export function clampMinutes(value: number): number {
  if (!Number.isFinite(value)) return 45;
  return Math.max(15, Math.min(360, Math.round(value)));
}

export function cleanObjectives(list: readonly string[] | undefined): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const trimmed = String(item ?? '')
      .trim()
      .slice(0, 160);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= 6) break;
  }
  return out;
}

export function reindexModules(modules: StudyModuleData[]): StudyModuleData[] {
  return modules.map((mod, index) => ({
    ...mod,
    order: index,
    estimatedMinutes: clampLinkedMinutes(mod.estimatedMinutes),
    objectives: cleanObjectives(mod.objectives),
    resources: mod.resources ?? [],
    summaries: mod.summaries ?? [],
  }));
}

/**
 * Filtra os dados da trilha antes de montar qualquer prompt para a IA (Item 15).
 * Garante que base pessoal e histórico concluído nunca vazem quando desligados.
 */
export function sanitizeContextForAi(input: {
  topic: string;
  goal: string;
  currentBackground: string;
  weeklyHours: number;
  tutor: TutorConfig;
  privacy: StudyPrivacy;
  completedModuleTitles: string[];
}): {
  topic: string;
  goal: string;
  background: string;
  weeklyHours: number;
  tone: TutorTone;
  complexity: StudyComplexity;
  completedHistory: string[];
} {
  return {
    topic: input.topic.trim(),
    goal: input.goal.trim(),
    background: input.privacy.shareBackground ? input.currentBackground.trim() : '',
    weeklyHours: Math.max(1, Math.min(60, Math.round(input.weeklyHours || 4))),
    tone: input.tutor.tone,
    complexity: input.tutor.complexity,
    completedHistory: input.privacy.shareStudyHistory ? input.completedModuleTitles.slice(0, 20) : [],
  };
}

/**
 * Constrói pré-requisitos + aquecimento + roadmap sequencial sem depender de LLM (plano B local).
 */
export function buildFallbackPlan(input: {
  topic: string;
  goal: string;
  currentBackground: string;
  complexity: StudyComplexity;
  weeklyHours: number;
}): StudyPlanDraft {
  const topic = input.topic.trim() || 'Tema de estudo';
  const bg = input.currentBackground.trim();
  const hasPriorBase = bg.length >= 25;
  const baseUnit = input.complexity === 'beginner' ? 40 : input.complexity === 'advanced' ? 60 : 50;

  const prerequisites: PlannedPrerequisite[] = [
    {
      topic: `Vocabulário e mapa mental de ${topic}`,
      reason: 'Ajuda a reconhecer os termos-chave antes de mergulhar em detalhes.',
      needsWarmup: !hasPriorBase || input.complexity === 'beginner',
      warmupTitle: `Aquecimento: vocabulário essencial de ${topic}`,
      warmupMinutes: 30,
    },
    {
      topic: `Ferramentas e ambiente de prática para ${topic}`,
      reason: 'Ter onde testar ideias evita ficar só na leitura passiva.',
      needsWarmup: !hasPriorBase,
      warmupTitle: `Aquecimento: preparar ambiente e primeiro teste em ${topic}`,
      warmupMinutes: 25,
    },
  ];

  const coreModules: PlannedModule[] = [
    {
      title: `Fundamentos de ${topic}`,
      summary: `Entender os pilares conceituais de ${topic} e como eles se conectam no dia a dia.`,
      kind: 'core',
      estimatedMinutes: baseUnit,
      objectives: [
        `Explicar em voz alta o papel de ${topic}`,
        'Listar os 3 conceitos centrais sem consultar anotações',
      ],
    },
    {
      title: `Mecânicas principais e padrões em ${topic}`,
      summary: `Aprofundar o funcionamento interno e os padrões mais usados em ${topic}.`,
      kind: 'core',
      estimatedMinutes: clampMinutes(baseUnit + 15),
      objectives: [
        'Comparar dois caminhos comuns e quando usar cada um',
        'Anotar dúvidas e pontos de confusão para revisar',
      ],
    },
    {
      title: `Prática guiada: primeiro exercício de ${topic}`,
      summary: input.goal.trim()
        ? `Aplicar o conhecimento num exercício curto alinhado ao objetivo: ${input.goal.trim().slice(0, 120)}.`
        : `Transformar a teoria de ${topic} em um exercício concreto e verificável.`,
      kind: 'practice',
      estimatedMinutes: clampMinutes(baseUnit + 10),
      objectives: [
        'Concluir um mini-exercício de ponta a ponta',
        'Identificar qual passo gerou mais atrito',
      ],
    },
    {
      title: `Revisão ativa e consolidação de ${topic}`,
      summary: `Revisitar os pontos críticos de ${topic} usando evocação ativa e síntese própria.`,
      kind: 'practice',
      estimatedMinutes: 35,
      objectives: [
        'Resumir os aprendizados em uma página própria',
        'Definir o próximo passo ou aprofundamento',
      ],
    },
  ];

  return { prerequisites, modules: coreModules };
}

/** Materializa um `StudyPlanDraft` em pré-requisitos e módulos prontos para persistir. */
export function materializeStudyPlan(
  draft: StudyPlanDraft,
  kept: readonly StudyModuleData[] = [],
): {
  prerequisites: StudyPrerequisiteData[];
  modules: StudyModuleData[];
} {
  const warmupModules: StudyModuleData[] = [];
  const prerequisites: StudyPrerequisiteData[] = draft.prerequisites.slice(0, 8).map((item) => {
    const preId = makeAcademyId('pre');
    let warmupModuleId: string | null = null;

    if (item.needsWarmup) {
      const modId = makeAcademyId('mod');
      warmupModuleId = modId;
      warmupModules.push({
        id: modId,
        order: 0,
        title: (item.warmupTitle?.trim() || `Aquecimento: ${item.topic}`).slice(0, 140),
        summary: item.reason.trim().slice(0, 320),
        kind: 'warmup',
        estimatedMinutes: clampMinutes(item.warmupMinutes ?? 30),
        status: 'pending',
        objectives: [`Cobrir a base necessária em: ${item.topic.trim().slice(0, 110)}`],
        resources: [],
        summaries: [],
        completedAt: null,
      });
    }

    return {
      id: preId,
      topic: item.topic.trim().slice(0, 120),
      reason: item.reason.trim().slice(0, 260),
      status: item.needsWarmup ? 'needs-warmup' : 'known',
      warmupModuleId,
    };
  });

  const plannedModules: StudyModuleData[] = draft.modules.slice(0, 14).map((mod) => ({
    id: makeAcademyId('mod'),
    order: 0,
    title: mod.title.trim().slice(0, 140),
    summary: mod.summary.trim().slice(0, 360),
    kind: mod.kind,
    estimatedMinutes: clampMinutes(mod.estimatedMinutes),
    status: 'pending',
    objectives: cleanObjectives(mod.objectives),
    resources: [],
    summaries: [],
    completedAt: null,
  }));

  // Os módulos guardados continuam com o mesmo id (cartões, quizzes e sessões apontam para ele):
  // os concluídos vêm primeiro; um em aberto com o mesmo título ocupa o lugar do novo; os demais ficam.
  const titleKey = (mod: StudyModuleData) => mod.title.trim().toLowerCase();
  const completed = kept.filter((mod) => mod.status === 'completed');
  const open = kept.filter((mod) => mod.status !== 'completed');
  const completedByTitle = new Map(completed.map((mod) => [titleKey(mod), mod]));
  const openByTitle = new Map(open.map((mod) => [titleKey(mod), mod]));
  const replacedIds = new Map<string, string>();
  const reused = new Set<string>();

  const fresh = [...warmupModules, ...plannedModules].flatMap((mod) => {
    const done = completedByTitle.get(titleKey(mod));
    if (done) {
      replacedIds.set(mod.id, done.id);
      return [];
    }
    const old = openByTitle.get(titleKey(mod));
    if (!old || reused.has(old.id)) return [mod];
    reused.add(old.id);
    replacedIds.set(mod.id, old.id);
    return [old];
  });
  const leftovers = open.filter((mod) => !reused.has(mod.id));

  return {
    prerequisites: prerequisites.map((pre) => ({
      ...pre,
      warmupModuleId: pre.warmupModuleId
        ? (replacedIds.get(pre.warmupModuleId) ?? pre.warmupModuleId)
        : null,
    })),
    modules: reindexModules([...completed, ...leftovers, ...fresh]),
  };
}

/** Há algo da pessoa no módulo? `linkedIds`: módulos com cartão, quiz ou sessão registrada. */
export function hasStudyWork(mod: StudyModuleData, linkedIds: ReadonlySet<string>): boolean {
  return (
    mod.status !== 'pending' ||
    Boolean(mod.resources?.length) ||
    Boolean(mod.summaries?.length) ||
    Boolean(mod.quickNotes?.trim()) ||
    linkedIds.has(mod.id)
  );
}

export function summarizeStudyTrack(
  modules: readonly StudyModuleData[],
  prerequisites: readonly StudyPrerequisiteData[],
): StudyTrackSummary {
  const totalModules = modules.length;
  let completedModules = 0;
  let warmupCount = 0;
  let totalEstimatedMinutes = 0;
  let remainingMinutes = 0;
  let resourcesCount = 0;
  let summariesCount = 0;

  for (const mod of modules) {
    totalEstimatedMinutes += mod.estimatedMinutes;
    resourcesCount += mod.resources?.length ?? 0;
    summariesCount += mod.summaries?.length ?? 0;
    if (mod.kind === 'warmup') warmupCount++;
    if (mod.status === 'completed') completedModules++;
    else remainingMinutes += mod.estimatedMinutes;
  }

  const needsWarmupCount = prerequisites.filter((p) => p.status === 'needs-warmup').length;
  const progressPercent = totalModules > 0 ? Math.round((completedModules / totalModules) * 100) : 0;

  return {
    totalModules,
    completedModules,
    warmupCount,
    needsWarmupCount,
    totalEstimatedMinutes,
    remainingMinutes,
    progressPercent,
    resourcesCount,
    summariesCount,
  };
}
