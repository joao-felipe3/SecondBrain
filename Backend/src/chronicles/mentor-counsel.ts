/**
 * Cena com o Mestre: as contas da semana, a sugestão por regra e a fala de reserva (sem IA).
 *
 * Os números saem daqui e nunca da IA: ela só recebe os números prontos e escreve a fala. A sugestão é sempre uma
 * da lista fechada `MENTOR_SUGGESTIONS`, e quem muda as Configurações é a pessoa, ao aceitar o conselho.
 */
import { MENTOR_SUGGESTIONS } from '../ai/prompts/chronicles/mentor-counsel.prompts';

export { MENTOR_SUGGESTIONS };
export type MentorSuggestion = (typeof MENTOR_SUGGESTIONS)[number];

/** o ajuste prometido na conversa anterior: cumpriu, em parte ou não */
export const MENTOR_OUTCOMES = ['done', 'partial', 'not'] as const;
export type MentorOutcome = (typeof MENTOR_OUTCOMES)[number];

/** a fala do Mestre cabe na folha (a inteira vai também para o Diário) */
export const COUNSEL_MAX_CHARS = 260;
/** a resposta da pessoa em cada campo */
export const MENTOR_ANSWER_MAX_CHARS = 600;

export interface MentorWeekStats {
  /** minutos de foco, sprint e bloco maker nos últimos 7 dias */
  focusMinutes: number;
  focusSessions: number;
  /** focos que pararam antes do fim */
  interrupted: number;
  tasksDone: number;
  /** tarefas abertas com o prazo já vencido */
  overdue: number;
  streakDays: number;
  /** inimigos derrotados na semana */
  victories: number;
}

export interface MentorRule {
  kind: MentorSuggestion;
  /** o porquê, em números ("4 tarefas passaram do prazo") */
  reason: string;
}

export interface MentorPrevious {
  entryId: string;
  adjustment: string;
  outcome: MentorOutcome | null;
}

/** o que cada sugestão muda nas Configurações; os três pesos vão juntos (antes um preset somava no outro) */
const WEIGHTS: Record<'balanced' | 'deadline' | 'deep-work', Record<string, number>> = {
  balanced: { planWeightDeadline: 100, planWeightPriority: 100, planWeightWave: 100 },
  deadline: { planWeightDeadline: 140, planWeightPriority: 110, planWeightWave: 100 },
  'deep-work': { planWeightDeadline: 90, planWeightPriority: 100, planWeightWave: 140 },
};
const MIN_CAPACITY = 30;
const LIGHTER_FACTOR = 0.85;

export const SUGGESTION_LABEL: Record<MentorSuggestion, string> = {
  keep: 'Seguir como está',
  balanced: 'Equilibrar o Plano do Dia',
  deadline: 'Priorizar prazos',
  'deep-work': 'Priorizar foco profundo',
  lighter: 'Dias mais leves',
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** 200 → "3h20"; 45 → "45 min"; 120 → "2h" */
export function formatFocus(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h${String(rest).padStart(2, '0')}` : `${h}h`;
}

/** capacidade do dia mais leve: 15% a menos, em passos de 15 min, nunca abaixo de 30 */
export function lighterCapacity(current: number): number {
  const base = Number.isFinite(current) && current > 0 ? current : 240;
  return Math.max(MIN_CAPACITY, Math.round((base * LIGHTER_FACTOR) / 15) * 15);
}

/** o que muda nas Configurações ao aceitar a sugestão */
export function suggestionPatch(kind: MentorSuggestion, capacity: number): Record<string, number> {
  if (kind === 'keep') return {};
  if (kind === 'lighter') {
    const next = lighterCapacity(capacity);
    return next === capacity ? {} : { dailyCapacityMinutes: next };
  }
  return { ...WEIGHTS[kind] };
}

/** o efeito em palavras, para a folha mostrar antes de a pessoa aceitar */
export function suggestionEffect(kind: MentorSuggestion, capacity: number): string {
  switch (kind) {
    case 'deadline':
      return 'os prazos pesam mais no Plano do Dia';
    case 'deep-work':
      return 'as tarefas das ondas pesam mais que os prazos';
    case 'balanced':
      return 'prazo, prioridade e ondas com o mesmo peso';
    case 'lighter': {
      const next = lighterCapacity(capacity);
      return next === capacity
        ? 'a capacidade do dia já está no mínimo'
        : `capacidade do dia de ${capacity} para ${next} min`;
    }
    default:
      return 'nada muda no Plano do Dia';
  }
}

/** A sugestão pelos números da semana: prazos estourados primeiro, depois foco quebrado, parado ou curto. */
export function ruleSuggestion(s: MentorWeekStats): MentorRule {
  if (s.overdue >= 3) {
    return {
      kind: 'deadline',
      reason: `${plural(s.overdue, 'tarefa passou', 'tarefas passaram')} do prazo`,
    };
  }
  if (s.focusSessions >= 4 && s.interrupted * 2 >= s.focusSessions) {
    return {
      kind: 'lighter',
      reason: `${s.interrupted} de ${s.focusSessions} focos foram interrompidos`,
    };
  }
  if (s.focusMinutes === 0 && s.tasksDone === 0) {
    return { kind: 'lighter', reason: 'a semana ficou parada' };
  }
  if (s.focusMinutes < 120) {
    return { kind: 'deep-work', reason: `só ${formatFocus(s.focusMinutes)} de foco na semana` };
  }
  return { kind: 'keep', reason: 'a semana teve ritmo' };
}

const quote = (text: string, max = 48) => {
  const t = text.trim().replace(/\s+/g, ' ');
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

const ADVICE: Record<MentorSuggestion, string> = {
  deadline: 'Nesta semana, deixe os prazos pesarem mais.',
  'deep-work': 'Reserve blocos de foco profundo para as tarefas das ondas.',
  lighter: 'Planeje dias mais leves e proteja o foco.',
  balanced: 'Equilibre prazos, prioridades e ondas.',
  keep: 'Mantenha o ritmo.',
};

/** A fala do Mestre sem IA: o ajuste anterior, os números e o conselho. Cabe em `COUNSEL_MAX_CHARS`. */
export function localCounsel(input: {
  stats: MentorWeekStats;
  previous: MentorPrevious | null;
  suggestion: MentorSuggestion;
  adjustment: string;
}): string {
  const { stats: s, previous, suggestion } = input;
  const opening =
    previous?.outcome === 'done'
      ? 'Você cumpriu o ajuste que prometeu. Bom sinal.'
      : previous?.outcome === 'partial'
        ? 'Você cumpriu em parte o ajuste da semana passada.'
        : previous?.outcome === 'not'
          ? 'O ajuste da semana passada não saiu do papel; acontece.'
          : '';
  const late = s.overdue ? `; ${plural(s.overdue, 'tarefa passou', 'tarefas passaram')} do prazo` : '';
  const numbers = `Foram ${formatFocus(s.focusMinutes)} de foco e ${plural(s.tasksDone, 'tarefa concluída', 'tarefas concluídas')}${late}.`;
  const advice =
    suggestion === 'keep' && input.adjustment.trim()
      ? `Mantenha o ritmo e cumpra: "${quote(input.adjustment, 40)}".`
      : ADVICE[suggestion];
  const text = [opening, numbers, advice].filter(Boolean).join(' ');
  return text.length > COUNSEL_MAX_CHARS ? `${text.slice(0, COUNSEL_MAX_CHARS - 1).trimEnd()}…` : text;
}

/** quantas respostas prontas a folha oferece em cada pergunta */
export const ANSWER_OPTIONS = 3;

const LEARNED_FALLBACK = [
  'O difícil primeiro ajuda',
  'Planejar poupa energia',
  'Descanso também é ritmo',
];
const ADJUSTMENT_FALLBACK = ['Planejar no domingo', 'Parar no horário', 'Revisar o plano na quarta'];

const firstOf = (picked: Array<string | false>, fallback: string[]) =>
  [...new Set([...picked.filter((t): t is string => Boolean(t)), ...fallback])].slice(0, ANSWER_OPTIONS);

/**
 * Respostas prontas para as duas perguntas, tiradas dos números da semana (quem não quer escrever escolhe uma).
 * Curtas (até 26 letras) para caber numa linha da folha; o que os números não sugerem vem das gerais.
 */
export function answerSuggestions(s: MentorWeekStats): { learned: string[]; adjustment: string[] } {
  const brokenFocus = s.focusSessions >= 4 && s.interrupted * 2 >= s.focusSessions;
  const idle = s.focusMinutes === 0 && s.tasksDone === 0;
  return {
    learned: firstOf(
      [
        brokenFocus && 'Avisos quebram meu foco',
        s.overdue >= 3 && 'Prometi mais do que cabia',
        s.focusMinutes >= 300 && 'Blocos longos rendem',
        s.focusMinutes < 120 && 'Sem foco, o dia escapa',
        s.tasksDone >= 10 && 'Tarefas curtas fluem',
        s.streakDays >= 5 && 'Constância mantém a chama',
        s.victories >= 1 && 'Um inimigo por vez',
      ],
      LEARNED_FALLBACK,
    ),
    adjustment: firstOf(
      [
        s.overdue >= 3 && 'Fechar prazos atrasados',
        brokenFocus && 'Silenciar avisos no foco',
        idle && 'Uma tarefa curta por dia',
        !idle && s.focusMinutes < 120 && 'Duas manhãs só de foco',
        s.focusMinutes >= 300 && s.overdue === 0 && 'Manter os blocos de foco',
      ],
      ADJUSTMENT_FALLBACK,
    ),
  };
}

/** O ajuste prometido numa conversa: `metadata.adjustment` ou, nas antigas, a linha "Ajuste:" do texto. */
export function adjustmentOf(
  entry: { body?: string; metadata?: Record<string, unknown> } | null,
): string | null {
  if (!entry) return null;
  const meta = entry.metadata?.adjustment;
  if (typeof meta === 'string' && meta.trim()) return meta.trim();
  const m = /^Ajuste:\s*(.+)$/m.exec(entry.body ?? '');
  return m?.[1]?.trim() || null;
}
