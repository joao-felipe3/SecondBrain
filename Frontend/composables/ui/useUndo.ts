// O aviso com "Desfazer" (Fase 17B, item 4). Há dois jeitos de usar:
// - sem `commit`: a mudança já foi feita e dá para voltar atrás (a lixeira);
// - com `commit`: a mudança só aparece na tela, e é feita de verdade quando o aviso sai (pelo tempo, pelo ✕ ou porque a
//   página foi para o fundo). Serve para o que o servidor não sabe reverter.
import { dismissNotice, notify, withdrawNotice } from './useNotice';

export interface Undoable {
  text: string;
  undo: () => unknown;
  commit?: () => unknown;
  ms?: number;
}

const UNDO_MS = 8000;

const uncommitted = new Set<() => Promise<void>>();
let watching = false;

/** Faz agora tudo o que ainda esperava o "Desfazer". */
export async function commitAll(): Promise<void> {
  await Promise.all([...uncommitted].map((commit) => commit()));
}

function watchPage() {
  if (watching) return;
  watching = true;
  // no celular, trocar de app pode encerrar a página sem outro aviso
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void commitAll();
  });
  window.addEventListener('pagehide', () => void commitAll());
}

export function offerUndo({ text, undo, commit, ms = UNDO_MS }: Undoable) {
  let settled: Promise<void> | null = null;

  /** Acaba o prazo já: some o aviso e a mudança é feita. Chamar de novo espera a mesma mudança. */
  function commitNow(): Promise<void> {
    uncommitted.delete(commitNow);
    settled ??= Promise.resolve(commit?.()).then(() => undefined);
    dismissNotice(id);
    return settled;
  }

  function undoNow() {
    if (settled) return;
    settled = Promise.resolve();
    uncommitted.delete(commitNow);
    withdrawNotice(id);
    undo();
  }

  const id = notify(text, 'success', {
    ms,
    action: { label: 'Desfazer', run: undoNow },
    onLeave: () => void commitNow(),
  });
  if (commit) {
    uncommitted.add(commitNow);
    watchPage();
  }
  return { commitNow, undoNow };
}
