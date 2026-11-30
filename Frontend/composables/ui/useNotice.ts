// Avisos do app (no lugar da janela `alert` do navegador): lista global, exibida pelo NoticeHost.
import { readonly, ref } from 'vue';

export type NoticeType = 'error' | 'success' | 'info';

export interface Notice {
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

export function dismissNotice(id: number) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  notices.value = notices.value.filter((n) => n.id !== id);
}

export function notify(text: string, type: NoticeType = 'info') {
  // o mesmo aviso repetido substitui o anterior em vez de empilhar
  for (const n of notices.value.filter((x) => x.text === text)) dismissNotice(n.id);
  const id = nextId++;
  notices.value = [...notices.value, { id, type, text }];
  for (const old of notices.value.slice(0, -MAX_NOTICES)) dismissNotice(old.id);
  timers.set(
    id,
    setTimeout(() => dismissNotice(id), DURATION_MS[type]),
  );
}

export function clearNotices() {
  for (const n of [...notices.value]) dismissNotice(n.id);
}

export const useNotices = () => ({ notices: readonly(notices), dismiss: dismissNotice });
