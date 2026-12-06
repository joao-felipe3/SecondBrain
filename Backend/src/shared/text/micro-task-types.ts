/**
 * Tipos de micro-tarefa no fluxo de trabalho de uma folha. Moram em `shared/` porque os prompts da IA (que não importam
 * o domínio, Fase 7, B-03) e o domínio usam a mesma normalização.
 */

/**
 * Normalize micro-task type to valid enum value
 */
export function normalizeMicroTaskType(value?: string): string {
  const v = String(value || '')
    .toLowerCase()
    .trim();
  if (['prepare', 'practice', 'produce', 'review', 'test', 'consolidate'].includes(v)) return v;
  return 'practice';
}

/**
 * Normalize workflow types into an array matching the total count
 */
export function normalizeWorkflowTypes(types: string[], total: number): string[] {
  if (!types || !types.length) return Array.from({ length: total }, () => 'practice');
  if (types.length === total) return types.map((t) => normalizeMicroTaskType(t));

  // Distribute types evenly across total
  const normalized = types.map((t) => normalizeMicroTaskType(t));
  const result: string[] = [];
  for (let i = 0; i < total; i++) {
    result.push(normalized[i % normalized.length]);
  }
  return result;
}
