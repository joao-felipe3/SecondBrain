// Ajuda para começar (Fase 15B, item 18): tipos e textos, sem Vue.
import type { MaybeTask } from '~/models/Task';

export type StartWay = 'tiny-step' | 'preview' | 'woop';
/** Quantas vezes um jeito ajudou, das que foi usado e respondido (Fase 16, item 20). */
export interface WayScore {
  way: StartWay;
  helped: number;
  total: number;
}
export interface StartPick {
  way: StartWay;
  reason: 'helped' | 'trying';
}
export type StartHelpView =
  | { status: 'hidden' }
  /** Os jeitos já vêm na ordem de mostrar. */
  | { status: 'offer'; ways: WayScore[]; pick: StartPick | null }
  | { status: 'asking'; way: StartWay };
export type StartHelpItem = StartHelpView & { taskId: string };

export const START_WAYS: Record<StartWay, { label: string; hint: string }> = {
  'tiny-step': {
    label: 'Passo minúsculo',
    hint: 'Algo tão pequeno que pareça bobo. Continuar é opcional.',
  },
  preview: { label: 'Só olhar por 2 minutos', hint: 'Abrir o material e olhar, sem resolver nada.' },
  woop: { label: 'Planejar o obstáculo', hint: 'O que costuma travar, e o que fazer quando travar.' },
};

/** Só diz que é o que mais ajudou quando as respostas bastam para isso. */
export const PICK_LABELS: Record<StartPick['reason'], string> = {
  helped: 'O que mais ajudou você até agora',
  trying: 'Que tal este hoje?',
};

export const scoreText = ({ helped, total }: Pick<WayScore, 'helped' | 'total'>): string =>
  total ? `Ajudou ${helped} de ${total} ${total === 1 ? 'vez' : 'vezes'}.` : '';

export interface StartScoreView {
  status: 'off' | 'learning' | 'leading' | 'fixed';
  answers: number;
  missing: number;
  leader: StartWay | null;
  ways: WayScore[];
}

/** O que o placar já permite dizer, sem afirmar mais do que ele mostra. */
export function scoreSummary({ status, leader, missing }: StartScoreView): string {
  if (status === 'off') return 'O destaque está desligado: a ajuda mostra sempre a mesma ordem.';
  if (leader) return `Até agora, o que mais ajuda você é “${START_WAYS[leader].label}”.`;
  if (status === 'fixed') {
    return 'Nenhum jeito se destacou, então a ajuda voltou à ordem de sempre. Se isso mudar, ela volta a destacar.';
  }
  return missing
    ? `Ainda é cedo para dizer qual ajuda mais. Faltam pelo menos ${missing} ${missing === 1 ? 'resposta' : 'respostas'}.`
    : 'Os jeitos têm ajudado de forma parecida, ou ainda há poucas respostas para dizer qual ajuda mais.';
}

export const PREVIEW_SECONDS = 120;

export const taskKeyOf = (task: MaybeTask): string => String(task?._id ?? task?.id ?? '');

/** Quem decide é o servidor; isto só evita perguntar a ele quando nenhuma tarefa foi adiada duas vezes. */
export const isStuck = (task: { postponeCount?: number; isConcluded?: boolean }): boolean =>
  !task.isConcluded && Number(task.postponeCount ?? 0) >= 2;
