/**
 * O que os prompts recebem (Fase 7, B-03). A camada de IA não importa tipos do domínio: declara só os campos que cada
 * prompt lê. Os tipos do domínio (`WBSNodeDto`, `MicroTaskDraft`, `InferenceTask`…) servem aqui pela forma.
 */

/** O pacote (folha) da WBS de que saem as micro-tarefas. */
export interface PromptWbsNode {
  name: string;
  description?: string;
  estimatedHours?: number;
}

/** O projeto da folha: o resumo do objetivo SMART ou, sem ele, a descrição. */
export interface PromptProjectContext {
  description?: string;
  smartObjective?: {
    summary?: string;
  };
}

/** Uma micro-tarefa já gerada, no pedido de correção de monotonia. */
export interface PromptMicroTaskDraft {
  name: string;
  microTaskType?: string;
  themeTag?: string;
  contextTag?: string;
  cognitiveMode?: string;
}

/** Uma tarefa no pedido de dependências. */
export interface PromptInferenceTask {
  id: string;
  name: string;
  microTaskType?: string;
  description?: string;
}

/** Entrada do Gerador de Masmorras (Fase 10, Fatia 2): sem importar o domínio. */
export interface RpgEntityPromptInput {
  taskName: string;
  description?: string;
  difficulty: number;
  pomodorosPlanned: number;
  isBoss: boolean;
  realmName?: string;
  realmFaction?: string;
  realmTone?: string;
}

/** Entrada da Crônica Semanal do Bardo (Fase 10, Fatia 6). */
export interface BardWeeklyPromptInput {
  realmSummaries: string[];
  victories: string[];
  currentStreakDays: number;
  bestStreakDays: number;
}

/** Entrada do conselho da Cena com o Mestre: os números já contados e o que a pessoa escreveu. */
export interface MentorCounselPromptInput {
  stats: {
    focusMinutes: number;
    focusSessions: number;
    interrupted: number;
    tasksDone: number;
    overdue: number;
    streakDays: number;
    victories: number;
  };
  learned: string;
  adjustment: string;
  previousAdjustment: string | null;
  previousOutcome: 'done' | 'partial' | 'not' | null;
  ruleSuggestion: string;
  ruleReason: string;
}

/** Entrada da Classificação de Sinal de Contexto (Fase 11, Fatia 2). */
export interface MonitoringClassifyPromptInput {
  sanitizedText: string;
  appOrSite?: string | null;
  activeTaskName?: string | null;
  activeProjectName?: string | null;
  recentCorrections?: Array<{
    text: string;
    classification: 'productive' | 'neutral' | 'distracted';
  }>;
}

/** Entrada do Template WOOP assistido por IA (Fase 12, Fatia 4 — item 25). */
export interface WoopPromptInput {
  targetType: 'project' | 'task';
  targetName: string;
  targetDescription?: string;
  existingWish?: string;
  existingObstacle?: string;
}
