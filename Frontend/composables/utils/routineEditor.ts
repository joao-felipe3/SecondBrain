// Editor da Rotina Invisível: rótulos, formatação e validação do formulário de um bloco. Funções puras.

export type RoutineKind = 'sleep' | 'meal' | 'commute' | 'class' | 'work' | 'workout' | 'other';

export interface RoutineBlockView {
  id: string;
  name: string;
  kind: RoutineKind;
  daysOfWeek: number[];
  startMinute: number;
  durationMinutes: number;
  isAnchor: boolean;
  energyCost?: number | null;
  exceptions: string[];
  templateId: string | null;
}

export interface RoutineTemplateView {
  id: string;
  name: string;
  description: string;
  blockCount: number;
}

export const KIND_OPTIONS: ReadonlyArray<{ id: RoutineKind; label: string }> = [
  { id: 'sleep', label: 'Sono' },
  { id: 'meal', label: 'Refeição' },
  { id: 'commute', label: 'Deslocamento' },
  { id: 'class', label: 'Aula' },
  { id: 'work', label: 'Trabalho' },
  { id: 'workout', label: 'Treino' },
  { id: 'other', label: 'Outro' },
];

/** 0 (domingo) a 6 (sábado), como o servidor guarda. */
export const WEEKDAYS: ReadonlyArray<{ id: number; short: string; long: string }> = [
  { id: 1, short: 'Seg', long: 'segunda' },
  { id: 2, short: 'Ter', long: 'terça' },
  { id: 3, short: 'Qua', long: 'quarta' },
  { id: 4, short: 'Qui', long: 'quinta' },
  { id: 5, short: 'Sex', long: 'sexta' },
  { id: 6, short: 'Sáb', long: 'sábado' },
  { id: 0, short: 'Dom', long: 'domingo' },
];

export const kindLabel = (kind: RoutineKind): string =>
  KIND_OPTIONS.find((option) => option.id === kind)?.label ?? 'Outro';

/** "Todos os dias", "Seg a Sex", "Fim de semana" ou a lista ("Ter, Qui"). */
export function formatDays(days: number[]): string {
  const set = new Set(days);
  if (set.size === 7) return 'Todos os dias';
  const has = (list: number[]) => list.length === set.size && list.every((d) => set.has(d));
  if (has([1, 2, 3, 4, 5])) return 'Seg a Sex';
  if (has([0, 6])) return 'Fim de semana';
  return (
    WEEKDAYS.filter((d) => set.has(d.id))
      .map((d) => d.short)
      .join(', ') || 'Nenhum dia'
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Minutos desde a meia-noite → "07:30". */
export const toClock = (minute: number): string =>
  `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;

/** "07:30" → 450; texto inválido devolve null. */
export function parseClock(text: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h <= 23 && m <= 59 ? h * 60 + m : null;
}

/** 90 → "1h30", 45 → "45 min", 120 → "2h". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h${pad(m)}` : `${h}h`;
}

export interface RoutineForm {
  name: string;
  kind: RoutineKind;
  days: number[];
  start: string;
  duration: number;
  isAnchor: boolean;
  /** Quanto o bloco tira da Energia do dia; vazio quando não conta. */
  energyCost: number | '' | null;
}

export const emptyForm = (): RoutineForm => ({
  name: '',
  kind: 'other',
  days: [1, 2, 3, 4, 5],
  start: '09:00',
  duration: 60,
  isAnchor: false,
  energyCost: null,
});

export const formFrom = (block: RoutineBlockView): RoutineForm => ({
  name: block.name,
  kind: block.kind,
  days: [...block.daysOfWeek],
  start: toClock(block.startMinute),
  duration: block.durationMinutes,
  isAnchor: block.isAnchor,
  energyCost: block.energyCost ?? null,
});

export interface RoutinePayload {
  name: string;
  kind: RoutineKind;
  daysOfWeek: number[];
  startMinute: number;
  durationMinutes: number;
  isAnchor: boolean;
  energyCost: number | null;
}

/** Valida o formulário no cliente (o servidor valida de novo). Devolve o corpo do pedido ou a mensagem do erro. */
export function toPayload(
  form: RoutineForm,
): { ok: true; payload: RoutinePayload } | { ok: false; error: string } {
  const name = form.name.trim();
  if (!name) return { ok: false, error: 'Dê um nome ao bloco.' };
  if (!form.days.length) return { ok: false, error: 'Escolha ao menos um dia da semana.' };
  const startMinute = parseClock(form.start);
  if (startMinute === null) return { ok: false, error: 'Horário de início inválido.' };
  const duration = Math.round(Number(form.duration));
  if (!Number.isFinite(duration) || duration < 5 || duration > 1440) {
    return { ok: false, error: 'A duração vai de 5 minutos a 24 horas.' };
  }
  const blank = form.energyCost === null || form.energyCost === '';
  const energyCost = blank ? null : Math.round(Number(form.energyCost));
  if (energyCost !== null && !(energyCost >= 0 && energyCost <= 100)) {
    return { ok: false, error: 'O custo de Energia vai de 0 a 100.' };
  }
  return {
    ok: true,
    payload: {
      name,
      kind: form.kind,
      daysOfWeek: [...new Set(form.days)].sort((a, b) => a - b),
      startMinute,
      durationMinutes: duration,
      isAnchor: form.isAnchor,
      energyCost,
    },
  };
}

/** Ordem de leitura: por horário de início, e dentro dele pelo nome. */
export const sortBlocks = (blocks: RoutineBlockView[]): RoutineBlockView[] =>
  [...blocks].sort((a, b) => a.startMinute - b.startMinute || a.name.localeCompare(b.name, 'pt-BR'));
