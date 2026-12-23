// Vínculos de uma tarefa com os lugares onde o trabalho dela acontece (Fase 15A, item 1). Espelha
// `Backend/src/progress/rules/link.util.ts`.
export type LinkKind = 'repo' | 'folder' | 'document' | 'event' | 'site' | 'app';

export interface LinkTarget {
  kind: LinkKind;
  value: string;
  branch: string;
  label: string | null;
}
export interface LinkView extends LinkTarget {
  id: string;
}
export interface LinkSuggestion extends LinkTarget {
  reason: string;
}
export interface TaskLinksView {
  links: LinkView[];
  suggestions: LinkSuggestion[];
  /** O horário reservado de cada bloco da rotina vinculado. */
  plans?: BlockPlan[];
  progress?: ProgressEstimate;
  sources?: SourceRule[];
}
/** O confirmado e o que ainda espera resposta, sem misturar. */
export interface ProgressEstimate {
  plannedMinutes: number;
  confirmedMinutes: number;
  waitingMinutes: number;
  waitingSteps: number;
}
export interface SourceRule {
  source: string;
  name: string;
  automatic: boolean;
  muted: boolean;
}
export interface BlockPlan {
  linkId: string;
  startsAt: string;
  endsAt: string;
  done: boolean;
}

export function duration(minutes: number): string {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

const percent = (part: number, whole: number) => Math.min(100, Math.round((part / whole) * 100));

/** O progresso em números para a barra e o texto; `null` quando não há o que comparar. */
export function estimateOf(progress: ProgressEstimate | undefined) {
  if (!progress?.plannedMinutes || (!progress.waitingMinutes && !progress.waitingSteps)) return null;
  const { plannedMinutes, confirmedMinutes, waitingMinutes, waitingSteps } = progress;
  const confirmed = percent(confirmedMinutes, plannedMinutes);
  const estimated = percent(confirmedMinutes + waitingMinutes, plannedMinutes);
  const waiting = [
    waitingMinutes ? duration(waitingMinutes) : '',
    waitingSteps ? `${waitingSteps} ${waitingSteps === 1 ? 'passo' : 'passos'}` : '',
  ].filter(Boolean);
  return {
    confirmed,
    estimated,
    text: `Confirmado: ${duration(confirmedMinutes)} de ${duration(plannedMinutes)} (${confirmed}%). Estimado: ${estimated}%, com ${waiting.join(' e ')} esperando a sua resposta no “Encerrar o dia”.`,
  };
}

/** "Planejado: hoje, 19:00 às 21:00", no relógio de quem usa. */
export function planText(plan: BlockPlan, now: Date = new Date()): string {
  const [start, end] = [new Date(plan.startsAt), new Date(plan.endsAt)];
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(start) - midnight(now)) / 86_400_000);
  const day =
    days === 0
      ? 'hoje'
      : days === 1
        ? 'amanhã'
        : days === -1
          ? 'ontem'
          : start.toLocaleDateString('pt-BR', { weekday: 'long' });
  const time = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${plan.done ? 'Feito' : 'Planejado'}: ${day}, ${time(start)} às ${time(end)}`;
}

export const LINK_KIND_OPTIONS: ReadonlyArray<{
  id: LinkKind;
  icon: string;
  label: string;
  placeholder: string;
}> = [
  { id: 'folder', icon: '📁', label: 'Pasta', placeholder: 'C:\\Projetos\\MeuApp' },
  { id: 'repo', icon: '🐙', label: 'Repositório', placeholder: 'dono/repositorio' },
  { id: 'site', icon: '🌐', label: 'Site', placeholder: 'exemplo.com' },
  { id: 'app', icon: '🖥️', label: 'Programa', placeholder: 'blender.exe' },
  { id: 'document', icon: '📄', label: 'Documento', placeholder: 'C:\\Textos\\capitulo-1.docx' },
  { id: 'event', icon: '🕰️', label: 'Bloco da rotina', placeholder: '' },
];

export const linkOption = (kind: LinkKind) => LINK_KIND_OPTIONS.find((option) => option.id === kind)!;

export const linkKey = (link: LinkTarget): string => `${link.kind}:${link.value}:${link.branch}`;

export const linkText = (link: LinkTarget): string => {
  const name = link.label ?? link.value;
  return link.branch ? `${name} (${link.branch})` : name;
};

export const SUGGEST_PROBLEM: Record<string, string> = {
  'daily-limit': 'O limite de sugestões de hoje acabou.',
  credits: 'A IA está sem créditos agora.',
  'rate-limit': 'A IA está ocupada. Tente de novo em instantes.',
  'ai-error': 'A IA não conseguiu sugerir agora.',
  'no-candidates':
    'Ainda não há de onde escolher: a IA só sugere lugares que o app já conhece. Adicione o primeiro à mão.',
};
