export type AgentRunStatus =
  | 'running'
  /** a cadeia terminou: o rascunho espera a aprovação */
  | 'ready'
  /** uma etapa reprovou nas três execuções: o usuário decide */
  | 'needs_attention'
  /** o teto de chamadas acabou no meio: dá para continuar com um orçamento novo */
  | 'budget_exhausted'
  | 'failed'
  /** o servidor reiniciou durante a execução */
  | 'interrupted'
  | 'approved'
  | 'discarded';

/** Execuções que ainda ocupam o projeto: só uma por vez. */
export const OPEN_STATUSES: readonly AgentRunStatus[] = [
  'running',
  'ready',
  'needs_attention',
  'budget_exhausted',
  'interrupted',
  // falhou, mas o rascunho até ali vale: dá para tentar de novo ou descartar
  'failed',
];

export const isOpenStatus = (status: AgentRunStatus): boolean => OPEN_STATUSES.includes(status);

export type AgentStepStatus = 'pending' | 'running' | 'done' | 'skipped' | 'needs_attention' | 'failed';

export interface AgentStepState {
  id: string;
  status: AgentStepStatus;
  /** execuções feitas desta etapa (a primeira mais até 2 repetições) */
  attempts: number;
  /** o que o verificador reprovou na última execução; volta ao modelo como instrução */
  violations: string[];
  /** achados de uma etapa que só informa (riscos, calibração) */
  notes: string[];
  error?: string;
}

export interface AgentRunData {
  id: string;
  projectId: string;
  status: AgentRunStatus;
  /** respostas e escolhas que iniciaram a execução */
  input: Record<string, unknown>;
  steps: AgentStepState[];
  /** saída de cada etapa, por id; nada disto está no projeto antes da aprovação */
  draft: Record<string, unknown>;
  /** o que já foi gravado no projeto pela aprovação: 'smart', 'wbs', 'journey', 'waves', 'risk:<índice>' */
  applied: string[];
  /** gasto acumulado em todas as retomadas */
  spent: { calls: number; searches: number };
  limits: { maxCalls: number; maxSearches: number };
  createdAt?: Date;
}

export interface AgentStepContext {
  projectId: string;
  input: Record<string, unknown>;
  /** saídas das etapas anteriores */
  draft: Record<string, unknown>;
  /** violações da execução anterior desta etapa (vazio na primeira) */
  feedback: string[];
}

/** Uma etapa da cadeia: um adaptador fino sobre um serviço que já existe. Não grava nada no projeto. */
export interface AgentStep {
  id: string;
  /** só informa: os achados viram notas e nunca reprovam nem repetem a etapa */
  advisory?: boolean;
  /** false: repetir não muda nada (conta determinística); a reprovação vai direto ao usuário. Padrão: true */
  retryable?: boolean;
  /** false: a etapa não roda nesta execução (opcional escolhido pelo usuário) e fica `skipped` */
  enabled?(ctx: AgentStepContext): boolean | Promise<boolean>;
  run(ctx: AgentStepContext): Promise<unknown>;
  /** código determinístico, sem IA; devolve o que está errado (vazio quando passou) */
  verify?(output: unknown, ctx: AgentStepContext): Promise<string[]> | string[];
  /** grava no projeto o resultado da etapa; só a aprovação chama, depois que a WBS foi gravada */
  apply?(ctx: AgentStepContext): Promise<void>;
}

/**
 * Encaixa na cadeia uma etapa que mora em outro módulo (a rastreabilidade depende de projetos, não o contrário), logo
 * depois da etapa `after`.
 */
export function insertAgentStep(steps: AgentStep[], step: AgentStep, after: string): void {
  if (steps.some((s) => s.id === step.id)) return;
  const index = steps.findIndex((s) => s.id === after);
  steps.splice(index < 0 ? steps.length : index + 1, 0, step);
}

/** Provedor da lista de etapas, na ordem em que rodam. */
export const AGENT_STEPS = Symbol('AGENT_STEPS');

export const MAX_STEP_RETRIES = 2;
export const DEFAULT_AGENT_LIMITS = { maxCalls: 35, maxSearches: 16 } as const;
