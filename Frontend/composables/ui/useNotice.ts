// Avisos do app (no lugar da janela `alert` do navegador): lista global, exibida pelo NoticeHost.
import { readonly, ref } from 'vue';

export type NoticeType = 'error' | 'success' | 'info';

export interface NoticeAction {
  label: string;
  run: () => void;
}

export interface NoticeOptions {
  ms?: number;
  /** Um botão no aviso (o "Desfazer"). */
  action?: NoticeAction;
  /** O outro caminho, ao lado do primeiro (o "Adiar" do lembrete). */
  secondAction?: NoticeAction;
  /** O aviso saiu da tela: pelo tempo, pelo ✕ ou para dar lugar a outro. */
  onLeave?: () => void;
}

export interface Notice extends Omit<NoticeOptions, 'ms'> {
  id: number;
  type: NoticeType;
  text: string;
}

/** Erros ficam mais tempo na tela */
const DURATION_MS: Record<NoticeType, number> = { error: 12000, success: 5000, info: 8000 };
const MAX_NOTICES = 4;

const notices = ref<Notice[]>([]);
const timers = new Map<number, ReturnType<typeof setTimeout>>();
let nextId = 1;

/** Tira o aviso sem contar como saída (a ação dele já foi usada). */
export function withdrawNotice(id: number): Notice | undefined {
  clearTimeout(timers.get(id));
  timers.delete(id);
  const notice = notices.value.find((n) => n.id === id);
  notices.value = notices.value.filter((n) => n.id !== id);
  return notice;
}

export function dismissNotice(id: number) {
  withdrawNotice(id)?.onLeave?.();
}

export function notify(
  text: string,
  type: NoticeType = 'info',
  { ms = DURATION_MS[type], action, secondAction, onLeave }: NoticeOptions = {},
): number {
  // o mesmo aviso repetido substitui o anterior em vez de empilhar
  for (const n of notices.value.filter((x) => x.text === text)) dismissNotice(n.id);
  const id = nextId++;
  notices.value = [...notices.value, { id, type, text, action, secondAction, onLeave }];
  for (const old of notices.value.slice(0, -MAX_NOTICES)) dismissNotice(old.id);
  timers.set(
    id,
    setTimeout(() => dismissNotice(id), ms),
  );
  return id;
}

export function clearNotices() {
  for (const n of [...notices.value]) dismissNotice(n.id);
}

export const useNotices = () => ({ notices: readonly(notices), dismiss: dismissNotice });
