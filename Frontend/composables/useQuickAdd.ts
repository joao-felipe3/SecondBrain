// Quick Add: a frase digitada vira uma tarefa. As regras locais (`quickAddParser`) rodam na hora; a IA (Backend) é
// chamada só ao pedir ou quando a frase tem algo que as regras não entendem. A IA nunca cria a tarefa: devolve um
// rascunho que a pessoa confirma. Sem IA (limite, crédito, erro), o rascunho sai das regras locais.
import { computed, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { notify } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';
import { dayToDeadline, type DayKey } from '~/composables/utils/dayKeys';
import { getUserId } from '~/composables/utils/userId';
import {
  QUICK_ADD_DEFAULTS,
  parseQuickAdd,
  todayKey,
  type QuickAddParsed,
  type QuickAddProject,
} from '~/composables/utils/quickAddParser';
import { normalizeText } from '~/composables/utils/search';
import type { TemplateFields } from '~/composables/useTemplates';

export type QuickAddPhase = 'idle' | 'thinking' | 'draft' | 'creating';
export type DraftField =
  'name' | 'deadline' | 'priority' | 'pomodoros' | 'project' | 'difficulty' | 'checklist';

export interface QuickAddDraft {
  name: string;
  deadline: DayKey;
  priority: number;
  pomodoros: number;
  projectId: string | null;
  difficulty: number;
  checklist: string[];
  /** Vindo de um modelo de hábito: a tarefa é criada como hábito, com esta regra. */
  habit?: {
    recurringRule: { frequency: string; interval: number };
    target?: number;
    category?: string;
  } | null;
  /** Campos que vieram da IA (para destacar na tela). */
  aiFields: DraftField[];
  confidence: 'high' | 'medium' | 'low' | null;
  reasons: string[];
  /** Quando a IA não pôde ser usada: o aviso "IA indisponível, usei as regras". */
  aiNote: string;
}

interface AiAnswer {
  available: boolean;
  reason?: 'daily-limit' | 'credits' | 'rate-limit' | 'ai-error';
  draft?: {
    name: string;
    deadline: string | null;
    priority: number | null;
    difficulty: number | null;
    pomodorosPlanned: number | null;
    project: string | null;
    checklist: string[];
  };
  confidence?: 'high' | 'medium' | 'low';
  reasons?: string[];
}

export const AI_NOTES: Record<string, string> = {
  'daily-limit': 'O limite diário da IA acabou; usei as regras.',
  credits: 'A IA está sem crédito; usei as regras.',
  'rate-limit': 'A IA está ocupada; usei as regras.',
  'ai-error': 'IA indisponível; usei as regras.',
};

/** Expressões que as regras locais não entendem: aí o modo automático chama a IA. */
const NEEDS_AI = new RegExp(
  [
    'semana que vem',
    'proxima semana',
    'fim de semana',
    'mes que vem',
    'proximo mes',
    'toda (?:semana|segunda|terca|quarta|quinta|sexta|sabado|domingo|manha|tarde|noite)',
    'todo dia',
    'todos os dias',
    'todas as (?:segundas|tercas|quartas|quintas|sextas|sabados|domingos)',
    'depois d[aeo]s? ',
    'antes d[aeo]s? ',
    'ate (?:o |a |os |as )?(?:dia|fim|final|\\d)',
  ]
    .map((part) => `\\b(?:${part})`)
    .join('|'),
);

/** Frases com tantas palavras ou mais, sem nada reconhecido, vão para a IA no modo automático. */
export const LONG_SENTENCE_WORDS = 6;

/** Modo automático: a IA só entra quando as regras não deram conta da frase. */
export function needsAi(text: string, parsed: QuickAddParsed): boolean {
  const norm = normalizeText(text);
  if (NEEDS_AI.test(norm)) return true;
  if (/(?<![^\s])#\S/.test(norm) && !parsed.projectId) return true; // #projeto que não achou
  // frase longa em que as regras não acharam nada: provavelmente tem informação implícita
  return parsed.recognized.length === 0 && norm.split(' ').filter(Boolean).length >= LONG_SENTENCE_WORDS;
}

const clampInt = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));

export function useQuickAdd(options: {
  getProjects: () => Array<QuickAddProject & Record<string, unknown>>;
  getDefaultProjectId?: () => string | null | undefined;
  today?: () => DayKey;
}) {
  const { post } = useApiFetch();
  const taskStore = useTaskStore();
  const today = options.today ?? (() => todayKey());

  const text = ref('');
  const phase = ref<QuickAddPhase>('idle');
  const draft = ref<QuickAddDraft | null>(null);
  const error = ref('');

  const parsed = computed(() => parseQuickAdd(text.value, today(), options.getProjects()));
  const canSubmit = computed(() => phase.value === 'idle' && parsed.value.name.trim().length > 0);

  const defaultProject = () => options.getDefaultProjectId?.() || null;

  /** Rascunho feito só das regras locais, com os padrões do item 4. */
  function localDraft(from: QuickAddParsed, aiNote = ''): QuickAddDraft {
    return {
      name: from.name,
      deadline: from.deadline ?? today(),
      priority: from.priority ?? QUICK_ADD_DEFAULTS.priority,
      pomodoros: from.pomodoros ?? QUICK_ADD_DEFAULTS.pomodoros,
      projectId: from.projectId ?? defaultProject(),
      difficulty: 1,
      checklist: [...from.checklist],
      aiFields: [],
      confidence: null,
      reasons: [],
      aiNote,
    };
  }

  /** O que a pessoa escreveu de forma explícita vale mais; a IA completa o que faltou. */
  function mergeAi(
    from: QuickAddParsed,
    ai: NonNullable<AiAnswer['draft']>,
    answer: AiAnswer,
  ): QuickAddDraft {
    const aiFields: DraftField[] = [];
    const pick = <T>(
      local: T | null,
      fromAi: T | null | undefined,
      field: DraftField,
      fallback: T,
    ): T => {
      if (local !== null && local !== undefined) return local;
      if (fromAi !== null && fromAi !== undefined) {
        aiFields.push(field);
        return fromAi;
      }
      return fallback;
    };
    const known = new Set(options.getProjects().map((p) => String(p._id)));
    const aiProject = ai.project && known.has(ai.project) ? ai.project : null;

    const name = ai.name?.trim() ? ai.name.trim() : from.name;
    if (name !== from.name) aiFields.push('name');

    return {
      name,
      deadline: pick(from.deadline, ai.deadline, 'deadline', today()),
      priority: pick(from.priority, ai.priority, 'priority', QUICK_ADD_DEFAULTS.priority),
      pomodoros: pick(from.pomodoros, ai.pomodorosPlanned, 'pomodoros', QUICK_ADD_DEFAULTS.pomodoros),
      projectId: pick(from.projectId, aiProject, 'project', defaultProject()),
      difficulty: pick(null, ai.difficulty, 'difficulty', 1),
      // os passos escritos na frase valem mais; a IA só sugere quando a pessoa não escreveu nenhum
      checklist: from.checklist.length
        ? [...from.checklist]
        : ai.checklist?.length
          ? (aiFields.push('checklist'), ai.checklist)
          : [],
      aiFields,
      confidence: answer.confidence ?? null,
      reasons: answer.reasons ?? [],
      aiNote: '',
    };
  }

  async function requestAi(): Promise<AiAnswer | null> {
    try {
      return await post<AiAnswer>('/tasks/quick-add/parse', {
        text: text.value.trim(),
        today: today(),
        projects: options
          .getProjects()
          .slice(0, 50)
          .map((p) => ({ id: String(p._id), name: String(p.name ?? '') })),
        userId: getUserId(),
      });
    } catch {
      return null; // rede fora do ar: segue com as regras
    }
  }

  /** Cria a tarefa do rascunho. Devolve se deu certo. */
  async function create(from: QuickAddDraft): Promise<boolean> {
    const name = from.name.trim();
    if (!name) {
      error.value = 'Dê um nome à tarefa.';
      return false;
    }
    phase.value = 'creating';
    error.value = '';
    const payload = {
      name,
      deadline: dayToDeadline(from.deadline),
      priority: clampInt(from.priority, 1, 4),
      pomodorosPlanned: clampInt(from.pomodoros, 1, 12),
      difficult: clampInt(from.difficulty, 1, 4),
      experience: 20,
      prize: 50,
      isConcluded: false,
      late: false,
      ...(from.projectId ? { project: from.projectId } : {}),
      ...(from.checklist.length ? { checklist: from.checklist } : {}),
    } as any;
    // modelo de hábito: nasce como hábito (a API cria o modelo recorrente e a primeira ocorrência)
    const created = from.habit
      ? await taskStore.createHabit({
          ...payload,
          recurringRule: { ...from.habit.recurringRule, daysOfWeek: [], exceptions: [] },
          ...(from.habit.target ? { target: from.habit.target } : {}),
          ...(from.habit.category ? { category: from.habit.category } : {}),
        })
      : await taskStore.createTask(payload);

    if (!created) {
      phase.value = draft.value ? 'draft' : 'idle';
      error.value = 'Não foi possível criar a tarefa. Tente de novo.';
      notify('Não foi possível criar a tarefa.', 'error');
      return false;
    }
    notify(`Tarefa criada: ${name}`, 'success');
    reset();
    return true;
  }

  /**
   * Enter: no modo automático, chama a IA só se a frase pedir; senão cria direto com as regras.
   * `forceAi` (botão ✨): pede a IA sempre. Devolve se uma tarefa foi criada (com IA, só a confirmação cria).
   */
  async function submit(forceAi = false): Promise<boolean> {
    if (!canSubmit.value) return false;
    const from = parsed.value;

    if (!forceAi && !needsAi(text.value, from)) {
      return create(localDraft(from));
    }

    phase.value = 'thinking';
    error.value = '';
    const answer = await requestAi();
    if (answer?.available && answer.draft) {
      draft.value = mergeAi(from, answer.draft, answer);
    } else {
      draft.value = localDraft(from, AI_NOTES[answer?.reason ?? 'ai-error']);
    }
    phase.value = 'draft';
    return false;
  }

  /**
   * Abre o rascunho a partir de um modelo. O que foi digitado vale mais: nome, prazo, prioridade, esforço e projeto
   * escritos na frase passam por cima dos do modelo.
   */
  function applyTemplate(fields: TemplateFields, kind: 'task' | 'habit' = 'task') {
    const from = parsed.value;
    const known = new Set(options.getProjects().map((p) => String(p._id)));
    const templateProject = fields.projectId && known.has(fields.projectId) ? fields.projectId : null;
    draft.value = {
      name: from.name || fields.name,
      deadline: from.deadline ?? today(),
      priority: from.priority ?? fields.priority ?? QUICK_ADD_DEFAULTS.priority,
      pomodoros: from.pomodoros ?? fields.pomodorosPlanned ?? QUICK_ADD_DEFAULTS.pomodoros,
      projectId: from.projectId ?? templateProject ?? defaultProject(),
      difficulty: fields.difficulty ?? 1,
      checklist: [...fields.checklist],
      habit:
        kind === 'habit'
          ? {
              recurringRule: { ...(fields.recurringRule ?? { frequency: 'daily', interval: 1 }) },
              ...(fields.target ? { target: fields.target } : {}),
              ...(fields.category ? { category: fields.category } : {}),
            }
          : null,
      aiFields: [],
      confidence: null,
      reasons: [],
      aiNote: '',
    };
    error.value = '';
    phase.value = 'draft';
  }

  /** Os campos do rascunho como um modelo (sem o prazo: o modelo não repete a data). */
  function draftAsTemplate(): TemplateFields | null {
    const current = draft.value;
    if (!current || !current.name.trim()) return null;
    return {
      name: current.name.trim(),
      priority: clampInt(current.priority, 1, 4),
      difficulty: clampInt(current.difficulty, 1, 4),
      pomodorosPlanned: clampInt(current.pomodoros, 1, 12),
      projectId: current.projectId,
      checklist: [...current.checklist],
      ...(current.habit
        ? {
            recurringRule: { ...current.habit.recurringRule },
            ...(current.habit.target ? { target: current.habit.target } : {}),
            ...(current.habit.category ? { category: current.habit.category } : {}),
          }
        : {}),
    };
  }

  /** O tipo do modelo que o rascunho vira ao salvar. */
  const draftTemplateKind = (): 'task' | 'habit' => (draft.value?.habit ? 'habit' : 'task');

  const confirm = async () => (draft.value ? create(draft.value) : false);

  function cancelDraft() {
    draft.value = null;
    error.value = '';
    phase.value = 'idle';
  }

  function reset() {
    text.value = '';
    draft.value = null;
    error.value = '';
    phase.value = 'idle';
  }

  return {
    text,
    phase,
    draft,
    error,
    parsed,
    canSubmit,
    submit,
    confirm,
    cancelDraft,
    reset,
    applyTemplate,
    draftAsTemplate,
    draftTemplateKind,
  };
}
