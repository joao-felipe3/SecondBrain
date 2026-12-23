// Ajuda para começar (Fase 15B, item 18): tipos e textos, sem Vue.

export type StartWay = 'tiny-step' | 'preview' | 'woop';
export type StartHelpView = { status: 'hidden' | 'offer' } | { status: 'asking'; way: StartWay };
export type StartHelpItem = StartHelpView & { taskId: string };

export const START_WAYS: Record<StartWay, { label: string; hint: string }> = {
  'tiny-step': {
    label: 'Passo minúsculo',
    hint: 'Algo tão pequeno que pareça bobo. Continuar é opcional.',
  },
  preview: { label: 'Só olhar por 2 minutos', hint: 'Abrir o material e olhar, sem resolver nada.' },
  woop: { label: 'Planejar o obstáculo', hint: 'O que costuma travar, e o que fazer quando travar.' },
};

export const PREVIEW_SECONDS = 120;

export const taskKeyOf = (task: any): string => String(task?._id ?? task?.id ?? '');

/** Quem decide é o servidor; isto só evita perguntar a ele quando nenhuma tarefa foi adiada duas vezes. */
export const isStuck = (task: { postponeCount?: number; isConcluded?: boolean }): boolean =>
  !task.isConcluded && Number(task.postponeCount ?? 0) >= 2;
