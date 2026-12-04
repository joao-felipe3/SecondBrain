// "Começar em 2 minutos": o passo de até 2 minutos do sprint. Se a tarefa já tem um passo pendente, é ele; se não, um
// passo novo entra no começo do checklist. Funções puras: quem grava é a tela.

export const DEFAULT_SPRINT_STEP = 'Começar por 2 minutos';
const MAX_STEP_LENGTH = 80;

type ChecklistItem = string | { item?: string; completed?: boolean; [key: string]: unknown };

const textOf = (item: ChecklistItem): string =>
  String(typeof item === 'string' ? item : (item?.item ?? '')).trim();
const isDone = (item: ChecklistItem): boolean => typeof item !== 'string' && Boolean(item?.completed);

/** O primeiro passo ainda pendente do checklist, se houver. */
export function firstPendingStep(checklist: unknown): string | null {
  const list = Array.isArray(checklist) ? (checklist as ChecklistItem[]) : [];
  const found = list.find((item) => !isDone(item) && textOf(item));
  return found ? textOf(found) : null;
}

/** O texto sugerido para o passo do sprint: o primeiro pendente, ou o padrão. */
export const suggestedSprintStep = (checklist: unknown): string =>
  firstPendingStep(checklist) ?? DEFAULT_SPRINT_STEP;

/**
 * O checklist com o passo do sprint no começo, ou `null` quando não há o que gravar (texto vazio, ou o passo já é um
 * dos pendentes). Passos que eram só texto viram objetos, que é o que o servidor espera.
 */
export function checklistWithSprintStep(
  checklist: unknown,
  rawText: string,
): Array<{ item: string; completed: boolean }> | null {
  const text = rawText.trim().slice(0, MAX_STEP_LENGTH);
  if (!text) return null;
  const list = Array.isArray(checklist) ? (checklist as ChecklistItem[]) : [];
  if (list.some((item) => !isDone(item) && textOf(item).toLowerCase() === text.toLowerCase()))
    return null;
  const existing = list.map((item) =>
    typeof item === 'string'
      ? { item, completed: false }
      : ({ ...item, item: textOf(item), completed: Boolean(item?.completed) } as {
          item: string;
          completed: boolean;
        }),
  );
  return [{ item: text, completed: false }, ...existing];
}
