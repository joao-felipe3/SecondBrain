export type CopingKind = 'micro-exercise' | 'worked-example' | 'active-break';
export type CopingUsed = CopingKind | 'none';
export type BlockSeverity = 'none' | 'mild' | 'high';
export type BlockSignalCode =
  'excessive-time' | 'long-session' | 'high-rpe' | 'repeated-sessions' | 'explicit-stuck';

export interface StudyBlockSignal {
  code: BlockSignalCode;
  label: string;
  detail: string;
}

export interface StudyBlockDiagnostics {
  blocked: boolean;
  severity: BlockSeverity;
  signals: StudyBlockSignal[];
  summary: string;
  recommendedKind: CopingKind;
}

export interface CopingIntervention {
  kind: CopingKind;
  title: string;
  durationMinutes: number;
  intro: string;
  steps: string[];
  workedExample: string;
  checkPrompt: string;
  source: 'ai' | 'rule';
}

export interface StudySessionRecord {
  id: string;
  trackId: string;
  moduleId: string;
  moduleTitle: string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  pomodorosCompleted: number;
  rpe: number | null;
  stuckSignal: boolean;
  notes: string;
  copingUsed: CopingUsed;
  createdAt?: string;
}

export interface ModuleStudyState {
  trackId: string;
  moduleId: string;
  quickNotes: string;
  sessions: StudySessionRecord[];
  totalLoggedMinutes: number;
  averageRpe: number | null;
  diagnostics: StudyBlockDiagnostics;
}

export interface LogStudySessionPayload {
  durationMinutes: number;
  pomodorosCompleted?: number;
  rpe?: number | null;
  stuckSignal?: boolean;
  notes?: string;
  copingUsed?: CopingUsed;
  startedAt?: string;
  endedAt?: string;
  /** Quanto o cronômetro rodou: só isso vale XP. */
  timedSeconds?: number;
}

export interface LogStudySessionResponse {
  session: StudySessionRecord;
  state: ModuleStudyState;
}

export interface RequestCopingPayload {
  kind?: CopingKind;
  symptom?: string;
  currentRpe?: number;
}

export interface RequestCopingResponse {
  intervention: CopingIntervention;
  usedAi: boolean;
  fallbackReason?: string;
}

export const COPING_KINDS: readonly CopingKind[] = ['micro-exercise', 'worked-example', 'active-break'];

export const COPING_KIND_LABELS: Record<CopingKind, { icon: string; label: string; hint: string }> = {
  'micro-exercise': {
    icon: '⚡',
    label: 'Micro-exercício de 2 min',
    hint: 'Quebre a inércia com uma micro-vitória imediata',
  },
  'worked-example': {
    icon: '🧩',
    label: 'Analisar exemplo pronto',
    hint: 'Reduza a carga mental com um caso comentado passo a passo',
  },
  'active-break': {
    icon: '🌿',
    label: 'Pausa ativa (5 min)',
    hint: 'Respire, afaste-se da tela e recupere foco sem culpa',
  },
};

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
