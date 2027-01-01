export type TutorTone = 'socratic' | 'direct' | 'practical' | 'gentle';
export type StudyComplexity = 'beginner' | 'intermediate' | 'advanced';
export type TrackStatus = 'active' | 'paused' | 'completed' | 'archived';
export type StudyModuleKind = 'warmup' | 'core' | 'practice';
export type StudyModuleStatus = 'pending' | 'in_progress' | 'completed';
export type PrerequisiteStatus = 'known' | 'needs-warmup' | 'skipped';
export type RoadmapSource = 'manual' | 'rule' | 'ai';
export type StudyResourceKind = 'article' | 'docs' | 'video' | 'course' | 'other';
export type StudyResourceSource = 'manual' | 'curation' | 'deep-research';
export type StudySummaryDepth = 'eli10' | 'practical' | 'deep';
export type DeepResearchState = 'idle' | 'running' | 'completed' | 'failed';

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
}

export interface StudyPrerequisite {
  id: string;
  topic: string;
  reason: string;
  status: PrerequisiteStatus;
  warmupModuleId: string | null;
}

export interface StudyResource {
  id: string;
  title: string;
  url: string;
  kind: StudyResourceKind;
  note: string;
  source: StudyResourceSource;
  addedAt: string;
}

export interface StudySummary {
  id: string;
  depth: StudySummaryDepth;
  summary: string;
  analogy: string;
  keyPoints: string[];
  checkQuestion: string;
  source: 'ai' | 'rule';
  generatedAt: string;
}

export interface StudyDeepResearchSource {
  title: string;
  url: string;
  mentions: number;
}

export interface StudyDeepResearch {
  status: DeepResearchState;
  taskId: string | null;
  model: string | null;
  startedAt: string | null;
  completedAt: string | null;
  report: string;
  sources: StudyDeepResearchSource[];
  error: string | null;
}

export interface DeepResearchStatus {
  available: boolean;
  model: string | null;
  estimatedUsd: number;
  remainingUsd: number;
  reason?: string;
}

export interface StudyModule {
  id: string;
  order: number;
  title: string;
  summary: string;
  kind: StudyModuleKind;
  estimatedMinutes: number;
  status: StudyModuleStatus;
  objectives: string[];
  resources: StudyResource[];
  summaries: StudySummary[];
  quickNotes?: string;
  completedAt: string | null;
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

export interface StudyTrack {
  id: string;
  title: string;
  topic: string;
  goal: string;
  currentBackground: string;
  weeklyHours: number;
  projectId: string | null;
  status: TrackStatus;
  tutor: TutorConfig;
  privacy: StudyPrivacy;
  prerequisites: StudyPrerequisite[];
  modules: StudyModule[];
  deepResearch: StudyDeepResearch | null;
  roadmapSource: RoadmapSource;
  lastPlannedAt: string | null;
  summary: StudyTrackSummary;
  createdAt?: string;
  updatedAt?: string;
}

export interface TutorMessage {
  id: string;
  trackId: string;
  moduleId: string | null;
  role: 'user' | 'tutor';
  content: string;
  basis: string[];
  followUpSuggestions: string[];
  links: { title: string; url: string }[];
  usedWeb: boolean;
  usedAi: boolean;
  createdAt?: string;
}

export interface StudyTrackPayload {
  title: string;
  topic: string;
  goal?: string;
  currentBackground?: string;
  weeklyHours?: number;
  projectId?: string | null;
  status?: TrackStatus;
  tutor?: Partial<TutorConfig>;
  privacy?: Partial<StudyPrivacy>;
}

export interface AddStudyModulePayload {
  title: string;
  summary?: string;
  kind?: StudyModuleKind;
  estimatedMinutes?: number;
  objectives?: string[];
}

export interface UpdateStudyModulePayload {
  title?: string;
  summary?: string;
  kind?: StudyModuleKind;
  estimatedMinutes?: number;
  status?: StudyModuleStatus;
  objectives?: string[];
}

export interface AddStudyResourcePayload {
  title: string;
  url: string;
  kind?: StudyResourceKind;
  note?: string;
}

export interface PlanStudyTrackResponse {
  track: StudyTrack;
  usedAi: boolean;
  fallbackReason?: string;
}

export interface CurateModuleResponse {
  track: StudyTrack;
  addedCount: number;
  guideNote: string;
  model: string;
}

export interface GenerateSummaryResponse {
  track: StudyTrack;
  summary: StudySummary;
  usedAi: boolean;
  fallbackReason?: string;
}

export interface AskTutorResponse {
  userMessage: TutorMessage;
  tutorMessage: TutorMessage;
}

export const TUTOR_TONE_LABELS: Record<TutorTone, string> = {
  socratic: 'Socrático (perguntas guiadas)',
  direct: 'Direto ao ponto',
  practical: 'Prático (exemplos e mão na massa)',
  gentle: 'Acolhedor e gradual',
};

export const COMPLEXITY_LABELS: Record<StudyComplexity, string> = {
  beginner: 'Iniciante',
  intermediate: 'Intermediário',
  advanced: 'Avançado',
};

export const MODULE_KIND_LABELS: Record<StudyModuleKind, string> = {
  warmup: 'Aquecimento',
  core: 'Base',
  practice: 'Prática',
};

export const MODULE_STATUS_LABELS: Record<StudyModuleStatus, string> = {
  pending: 'Pendente',
  in_progress: 'Estudando',
  completed: 'Concluído',
};

export const PREREQUISITE_STATUS_LABELS: Record<PrerequisiteStatus, string> = {
  'needs-warmup': 'Aquecimento',
  known: 'Já domino',
  skipped: 'Pular',
};

export const SUMMARY_DEPTH_LABELS: Record<StudySummaryDepth, string> = {
  eli10: 'Como para 10 anos (ELI10)',
  practical: 'Prático',
  deep: 'Aprofundado',
};

export const RESOURCE_KIND_LABELS: Record<StudyResourceKind, string> = {
  docs: 'Docs',
  article: 'Artigo',
  video: 'Vídeo',
  course: 'Curso',
  other: 'Link',
};

export const CHAT_BASIS_LABELS: Record<string, string> = {
  trilha: 'Trilha',
  modulo: 'Módulo',
  pesquisa: 'Pesquisa Profunda',
  web: 'Busca Web',
  geral: 'Conhecimento geral',
};

/** Onde a pessoa está no roteiro: o módulo em andamento ou o primeiro por concluir (-1 com tudo concluído). */
export function currentModuleIndex(modules: ReadonlyArray<Pick<StudyModule, 'status'>>): number {
  const doing = modules.findIndex((mod) => mod.status === 'in_progress');
  return doing >= 0 ? doing : modules.findIndex((mod) => mod.status !== 'completed');
}

export function formatStudyDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}min`;
}

export function formatUsd(value: number): string {
  return `US$ ${value.toFixed(2).replace('.', ',')}`;
}
