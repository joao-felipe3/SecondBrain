// Diário de treino (Fase 15B, Fatia 1): os tipos e os textos, sem Vue.

export interface JournalEntry {
  id: string;
  day: string;
  kind: string;
  /** `false`: trabalho sem cronômetro, confirmado depois. */
  timed: boolean;
  task: { id: string; name: string } | null;
  startedAt: string;
  endedAt: string;
  minutes: number;
  completed: boolean;
  interruptions: number;
  switchReason: string | null;
  rpe: number | null;
  quality: number | null;
  ratable: boolean;
  notes?: { progress: string | null; nextStep: string | null; blocker: string | null } | null;
}
export interface JournalPage {
  from: string;
  to: string;
  entries: JournalEntry[];
  next: string | null;
}
export interface TaskStory {
  createdAt: string | null;
  startedAt: string | null;
  concludedAt: string | null;
  plannedMinutes: number;
  minutes: number;
  sessions: number;
  days: number;
  interruptions: number;
  stopped: number;
  pauses: { count: number; minutes: number };
  postponeCount: number;
  postpones: Array<{ at: string; from: string | null; to: string | null }>;
}
export interface JournalDay {
  day: string;
  timed: number;
  confirmed: number;
  entries: JournalEntry[];
}

export const QUALITY_LABELS = ['muito ruim', 'ruim', 'normal', 'boa', 'ótima'] as const;

const KIND_LABELS: Record<string, string> = {
  focus: 'Foco',
  maker: 'Bloco Maker',
  sprint: 'Sprint',
  tracked: 'Sem cronômetro',
};
const SWITCH_LABELS: Record<string, string> = {
  'real-urgency': 'parou por uma urgência',
  blocked: 'parou por travar',
  'energy-dropped': 'parou por falta de energia',
  'external-interruption': 'parou por uma interrupção',
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function duration(minutes: number): string {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** As sessões por dia, na ordem em que vieram, com o tempo medido separado do confirmado. */
export function byDay(entries: readonly JournalEntry[]): JournalDay[] {
  const days: JournalDay[] = [];
  for (const entry of entries) {
    let day = days[days.length - 1];
    if (day?.day !== entry.day) {
      day = { day: entry.day, timed: 0, confirmed: 0, entries: [] };
      days.push(day);
    }
    day.entries.push(entry);
    if (entry.timed) day.timed += entry.minutes;
    else day.confirmed += entry.minutes;
  }
  return days;
}

export function dayTotal(day: JournalDay): string {
  return [
    day.timed ? `${duration(day.timed)} no cronômetro` : '',
    day.confirmed ? `${duration(day.confirmed)} confirmados depois` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** "09:10 às 09:35 · Foco · 25 min · 2 interrupções · esforço 7 de 10" */
export function entryText(entry: JournalEntry): string {
  return [
    `${timeOf(entry.startedAt)} às ${timeOf(entry.endedAt)}`,
    KIND_LABELS[entry.kind] ?? entry.kind,
    duration(entry.minutes),
    entry.interruptions ? plural(entry.interruptions, 'interrupção', 'interrupções') : '',
    entry.switchReason
      ? (SWITCH_LABELS[entry.switchReason] ?? '')
      : entry.timed && !entry.completed
        ? 'parou antes da hora'
        : '',
    entry.rpe ? `esforço ${entry.rpe} de 10` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** O que a pessoa anotou ao terminar a sessão. */
export function noteLines({ notes }: JournalEntry): string[] {
  return [
    notes?.progress ? `Avanço: ${notes.progress}` : '',
    notes?.nextStep ? `Próximo passo: ${notes.nextStep}` : '',
    notes?.blocker ? `Impedimento: ${notes.blocker}` : '',
  ].filter(Boolean);
}

/** A história da tarefa em frases curtas. */
export function storyLines(story: TaskStory): string[] {
  const { pauses, postpones, postponeCount } = story;
  const undated = postponeCount - postpones.length;
  return [
    story.createdAt ? `Criada em ${dateOf(story.createdAt)}.` : '',
    story.startedAt ? `Começou em ${dateOf(story.startedAt)}.` : '',
    story.sessions
      ? `${duration(story.minutes)} em ${plural(story.sessions, 'sessão', 'sessões')} e ${plural(story.days, 'dia', 'dias')}${story.plannedMinutes ? `, com ${duration(story.plannedMinutes)} no plano` : ''}.`
      : '',
    pauses.count
      ? `${plural(pauses.count, 'pausa', 'pausas')} entre sessões, ${duration(pauses.minutes)} ao todo.`
      : '',
    story.interruptions ? `${plural(story.interruptions, 'interrupção', 'interrupções')}.` : '',
    story.stopped
      ? `${plural(story.stopped, 'sessão encerrada', 'sessões encerradas')} antes da hora.`
      : '',
    ...postpones.map(
      ({ at, from, to }) =>
        `Adiada em ${dateOf(at)}${from && to ? `, de ${dateOf(from)} para ${dateOf(to)}` : ''}.`,
    ),
    undated > 0 ? `${plural(undated, 'adiamento', 'adiamentos')} sem data, de antes deste diário.` : '',
    story.concludedAt ? `Concluída em ${dateOf(story.concludedAt)}.` : '',
  ].filter(Boolean);
}
