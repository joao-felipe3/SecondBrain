// A conversa curta ao terminar (Fase 15B, Fatia 2): tipos e textos, sem Vue. O tom é de investigação, nunca de cobrança.
import { duration, type TaskStory } from '~/features/journal/utils/journal';

export type Question = 'bottleneck' | 'worked' | 'estimate' | 'fix';
export type Answers = Partial<Record<Question, string>>;

export interface Conversation {
  day: string;
  deviation: { time: 'over' | 'under' | null; postponed: boolean };
  questions: Question[];
  story: TaskStory & { task: { id: string; name: string } };
}

export interface Option {
  id: string;
  label: string;
}

const list = (labels: Record<string, string>): Option[] =>
  Object.entries(labels).map(([id, label]) => ({ id, label }));

export const BOTTLENECK_LABELS: Record<string, string> = {
  unclear: 'Não estava claro o que fazer',
  'too-big': 'Era grande demais',
  'missing-material': 'Faltava material ou informação',
  fatigue: 'Cansaço',
  interruptions: 'Interrupções',
  avoidance: 'Ansiedade ou vontade de evitar',
};

export const WAY_LABELS: Record<string, string> = {
  'define-done': 'Definir antes quando está pronto',
  split: 'Dividir em passos menores',
  'gather-first': 'Separar o material antes',
  'right-time': 'Fazer num horário melhor',
  'take-breaks': 'Fazer mais pausas',
  silence: 'Silenciar avisos',
  'tiny-step': 'Começar por um passo minúsculo',
  preview: 'Só olhar por 2 minutos antes',
  woop: 'Planejar o obstáculo (WOOP)',
};

const ESTIMATE_LABELS = {
  over: {
    harder: 'Era mais difícil do que parecia',
    'unknown-steps': 'Tinha passos que eu não conhecia',
    'scope-grew': 'O trabalho cresceu no caminho',
    interrupted: 'Houve muitas interrupções',
    'one-off': 'Foi só desta vez',
  },
  under: {
    easier: 'Era mais fácil do que parecia',
    'already-started': 'Parte já estava pronta',
    'one-off': 'Foi só desta vez',
  },
};

/** O que costuma ajudar em cada gargalo. Para ansiedade, as três intervenções guiadas. */
const FIXES: Record<string, string[]> = {
  unclear: ['define-done', 'split', 'preview'],
  'too-big': ['split', 'define-done', 'tiny-step'],
  'missing-material': ['gather-first', 'define-done', 'split'],
  fatigue: ['right-time', 'take-breaks', 'split'],
  interruptions: ['silence', 'right-time', 'take-breaks'],
  avoidance: ['tiny-step', 'preview', 'woop'],
};

export const questionText = (question: Question, conversation: Conversation): string =>
  ({
    bottleneck: 'Onde travou mais?',
    worked:
      conversation.deviation.time === 'under' && !conversation.deviation.postponed
        ? 'O que ajudou?'
        : 'E o que ajudou a terminar?',
    estimate: 'O que enganou a estimativa?',
    fix: 'O que vale tentar na próxima?',
  })[question];

export function optionsFor(question: Question, conversation: Conversation, answers: Answers): Option[] {
  if (question === 'bottleneck') return list(BOTTLENECK_LABELS);
  if (question === 'estimate') {
    return list(ESTIMATE_LABELS[conversation.deviation.time === 'under' ? 'under' : 'over']);
  }
  const all = list(WAY_LABELS);
  const useful = question === 'fix' && answers.bottleneck ? FIXES[answers.bottleneck] : undefined;
  return useful ? all.filter((option) => useful.includes(option.id)) : all;
}

/** Por que esta tarefa: só os números, sem julgar. */
export function reasonText({ deviation, story }: Conversation): string {
  const parts = [
    deviation.time
      ? `levou ${duration(story.minutes)}, com ${duration(story.plannedMinutes)} no plano`
      : '',
    deviation.postponed ? `mudou de data ${story.postponeCount} vezes` : '',
  ].filter(Boolean);
  return `Ela ${parts.join(' e ')}.`;
}
