/**
 * Cena com o Mestre (folha do Salão de Crônicas): o que o Backend devolve em `GET /chronicles/:userId/mentor` e as
 * contas da folha. Os números vêm prontos do Backend; aqui só se escreve.
 */

export type MentorSuggestionKind = 'keep' | 'balanced' | 'deadline' | 'deep-work' | 'lighter';
export type MentorOutcome = 'done' | 'partial' | 'not';

export interface MentorWeekStats {
  focusMinutes: number;
  focusSessions: number;
  interrupted: number;
  tasksDone: number;
  overdue: number;
  streakDays: number;
  victories: number;
}

export interface MentorCounsel {
  text: string;
  suggestion: MentorSuggestionKind;
  reason: string;
  source: 'ai' | 'local';
  accepted: boolean;
}

export interface MentorSuggestionView {
  kind: MentorSuggestionKind;
  label: string;
  effect: string;
  reason: string;
}

export interface MentorWeek {
  stats: MentorWeekStats;
  /** respostas prontas para as duas perguntas (o Backend tira dos números da semana) */
  answers?: { learned: string[]; adjustment: string[] };
  previous: { entryId: string; adjustment: string; createdAt: string | null } | null;
  current: {
    entryId: string;
    createdAt: string | null;
    counsel: MentorCounsel | null;
    suggestion: MentorSuggestionView | null;
  } | null;
  nextInDays: number | null;
}

export const OUTCOME_LABEL: Record<MentorOutcome, string> = {
  done: 'Sim',
  partial: 'Em parte',
  not: 'Não',
};

/** 200 → "3h20"; 45 → "45 min"; 120 → "2h" */
export function formatFocus(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h${String(rest).padStart(2, '0')}` : `${h}h`;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** as linhas do relatório da semana, na ordem da folha */
export function ledgerLines(
  s: MentorWeekStats,
): Array<{ label: string; value: string; warn?: boolean }> {
  return [
    {
      label: 'Foco',
      value: s.focusSessions
        ? `${formatFocus(s.focusMinutes)} · ${plural(s.focusSessions, 'sessão', 'sessões')}`
        : 'nenhum',
    },
    { label: 'Concluídas', value: plural(s.tasksDone, 'tarefa', 'tarefas') },
    { label: 'Prazo vencido', value: plural(s.overdue, 'tarefa', 'tarefas'), warn: s.overdue >= 3 },
    { label: 'Chama', value: plural(s.streakDays, 'dia', 'dias') },
  ];
}

export const nextTalk = (days: number | null) =>
  !days
    ? 'uma conversa por semana'
    : days === 1
      ? 'próxima conversa amanhã'
      : `próxima conversa em ${days} dias`;

/** só em desenvolvimento (`?mentor_demo=report|questions|counsel`): a folha sem tocar no banco */
export function demoWeek(page: string): MentorWeek {
  const stats = {
    focusMinutes: 200,
    focusSessions: 8,
    interrupted: 2,
    tasksDone: 12,
    overdue: 4,
    streakDays: 4,
    victories: 2,
  };
  if (page !== 'counsel') {
    return {
      stats,
      answers: {
        learned: ['Avisos quebram meu foco', 'Prometi mais do que cabia', 'Tarefas curtas fluem'],
        adjustment: ['Fechar prazos atrasados', 'Silenciar avisos no foco', 'Planejar no domingo'],
      },
      previous: { entryId: 'demo-0', adjustment: 'Menos reuniões nas manhãs', createdAt: null },
      current: null,
      nextInDays: null,
    };
  }
  return {
    stats,
    previous: null,
    current: {
      entryId: 'demo-1',
      createdAt: null,
      counsel: {
        text: 'Você falou em reuniões e 4 tarefas venceram o prazo: corte uma reunião e feche os prazos antes de abrir frentes novas.',
        suggestion: 'deadline',
        reason: '4 tarefas passaram do prazo',
        source: 'ai',
        accepted: false,
      },
      suggestion: {
        kind: 'deadline',
        label: 'Priorizar prazos',
        effect: 'os prazos pesam mais no Plano do Dia',
        reason: '4 tarefas passaram do prazo',
      },
    },
    nextInDays: 6,
  };
}
