// A distribuição das missões no dia (Fase 17, item 42) fica no servidor, igual em todo aparelho. O navegador guarda uma
// cópia: o dia abre na hora, e dá para mexer nele sem internet.
import { useApi } from '~/composables/api/useApi';
import { deliver, isWaiting, type OutboxItem } from '~/composables/offline/outbox';
import type { Assignments } from '~/composables/utils/dayAllocation';

export interface DayLayout {
  /** Missão → posição da janela. A ordem das chaves é a das missões na janela. */
  assignments: Assignments;
  /** Hora a partir da qual o dia foi reorganizado: antes dela não se planeja mais. */
  resumeAt: number | null;
}

interface ServerLayout {
  placements: Array<{ taskId: string; window: number }>;
  resumeAt?: number | null;
  savedAt?: string | null;
}

const LAYOUT_PREFIX = 'day-allocation:';
const RESUME_PREFIX = 'day-resume:';

/** Cresce a cada mudança feita aqui: a resposta de uma leitura mais antiga não pode desfazê-la. */
let edits = 0;

export function cachedLayout(day: string): DayLayout {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(LAYOUT_PREFIX + day) ?? '{}');
    const minute = Number(window.localStorage.getItem(RESUME_PREFIX + day) ?? NaN);
    return {
      assignments: parsed && typeof parsed === 'object' ? (parsed as Assignments) : {},
      resumeAt: Number.isFinite(minute) ? minute : null,
    };
  } catch {
    return { assignments: {}, resumeAt: null };
  }
}

function cache(day: string, { assignments, resumeAt }: DayLayout) {
  try {
    window.localStorage.setItem(LAYOUT_PREFIX + day, JSON.stringify(assignments));
    if (resumeAt === null) window.localStorage.removeItem(RESUME_PREFIX + day);
    else window.localStorage.setItem(RESUME_PREFIX + day, String(resumeAt));
  } catch {
    // armazenamento bloqueado: vale o que está no servidor
  }
}

const ofDay = (day: string) => (item: OutboxItem) => item.kind === 'day-layout' && item.body.day === day;

export function saveLayout(day: string, layout: DayLayout): Promise<void> {
  edits += 1;
  cache(day, layout);
  const placements = Object.entries(layout.assignments).map(([taskId, window]) => ({ taskId, window }));
  return deliver(
    {
      kind: 'day-layout',
      method: 'POST',
      path: '/day-layout',
      body: { day, placements, resumeAt: layout.resumeAt },
    },
    ofDay(day),
  );
}

/** O dia como está no servidor, ou `null` quando vale o que já está na tela. */
export async function pullLayout(day: string): Promise<DayLayout | null> {
  if (await isWaiting(ofDay(day))) return null;
  const before = edits;
  const { data, error } = await useApi(`/day-layout?date=${day}`).get<ServerLayout>();
  if (error || !Array.isArray(data?.placements) || edits !== before) return null;

  if (!data.savedAt) {
    // dia montado antes desta versão: sobe o que só existia neste aparelho
    const local = cachedLayout(day);
    if (Object.keys(local.assignments).length) void saveLayout(day, local);
    return null;
  }
  const layout: DayLayout = {
    assignments: Object.fromEntries(data.placements.map((p) => [p.taskId, p.window])),
    resumeAt: typeof data.resumeAt === 'number' ? data.resumeAt : null,
  };
  cache(day, layout);
  return layout;
}
