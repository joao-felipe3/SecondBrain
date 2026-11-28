export interface ValidationResult {
  valid: boolean;
  reason?: string;
  suggestion?: string;
}

export interface BudgetValidationSummary {
  budgetHours: number;
  totalLeafHours: number;
  overBudget: boolean;
  /** A WBS cobre menos de 90% do esforço necessário (faltam pacotes) */
  underBudget?: boolean;
  deltaHours: number;
  utilizationPct: number;
  weeklyHours?: number;
  weeksAvailable?: number;
}

export interface BufferEntry<T> {
  value: T;
  exp: number;
  projectId: string;
  createdAt: number;
}
