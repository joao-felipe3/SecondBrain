// A conclusão que ainda dá para desfazer (Fase 17B, item 4). Concluir rende XP, cria a próxima ocorrência do hábito,
// derrota o monstro e soma horas no projeto: nada disso tem volta no servidor. Por isso a tarefa aparece concluída na
// hora, e o servidor só fica sabendo quando o prazo do "Desfazer" acaba.
import { ref } from 'vue';
import { beforeRequest } from '~/composables/api/http';
import { offerUndo } from '~/composables/ui/useUndo';
import type { Task } from '~/models/Task';
import { taskKey } from '~/stores/task.helpers';

const HOLD_MS = 6000;
const JOURNAL_KEY = 'secondbrain:undo:completions';
/** Uma conclusão anotada há mais que isto não está mais à espera em nenhuma aba. */
const LEFT_BEHIND_MS = 15_000;

interface Held {
  /** A tarefa como o servidor ainda a tem. */
  before: Task;
  commitNow: () => Promise<void>;
  undoNow: () => void;
}
const held = new Map<string, Held>();

/** A última conclusão desfeita: os painéis que abriram por causa dela se fecham. */
export const lastUndone = ref<{ id: string } | null>(null);

// ---- anotação no aparelho: se a página morrer no meio do prazo, a conclusão é enviada na próxima abertura

type Note = { id: string; at: number };

function notes(): Note[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(JOURNAL_KEY) ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function writeNotes(update: (current: Note[]) => Note[]) {
  try {
    window.localStorage.setItem(JOURNAL_KEY, JSON.stringify(update(notes())));
  } catch {
    // sem localStorage: vale enquanto a página estiver aberta
  }
}

const forgetNote = (id: string) => writeNotes((all) => all.filter((note) => note.id !== id));

/** Envia o que ficou para trás. `send` diz se o servidor respondeu; sem resposta, fica para a próxima. */
export async function sendLeftBehind(send: (id: string) => Promise<boolean>, now = Date.now()) {
  const old = notes().filter((note) => now - note.at >= LEFT_BEHIND_MS);
  if (notes().length > old.length) {
    setTimeout(() => void sendLeftBehind(send), LEFT_BEHIND_MS);
  }
  for (const { id } of old) if (await send(id)) forgetNote(id);
}

// ---- a conclusão em espera

const concluded = (task: Task): Task => ({
  ...task,
  isConcluded: true,
  status: 'done',
  statusUpdatedAt: new Date(),
  ...(task.recurringRule ? { recurringState: 'completed' } : {}),
});

/** A lista que chega do servidor ainda não sabe da conclusão. */
export function withHeld(task: Task): Task {
  const entry = held.get(taskKey(task));
  if (!entry || task.isConcluded) return task;
  entry.before = task;
  return concluded(task);
}

/** A pessoa seguiu adiante com a conclusão (respondeu ao painel): o servidor fica sabendo já. */
export const commitHeld = (id: string) => held.get(id)?.commitNow();

/** Desfaz a conclusão desta tarefa, se ela ainda estiver no prazo. */
export function undoHeld(id: string): boolean {
  const entry = held.get(id);
  entry?.undoNow();
  return Boolean(entry) && !held.has(id);
}

/**
 * Mostra a tarefa como concluída e devolve como ela ficou. `send` conclui no servidor e devolve se deu certo; `show`
 * troca a tarefa na tela.
 */
export function holdCompletion(
  task: Task,
  { send, show }: { send: () => Promise<boolean>; show: (task: Task) => void },
): Task {
  const id = taskKey(task);
  const restore = () => {
    const before = held.get(id)?.before ?? task;
    held.delete(id);
    forgetNote(id);
    show(before);
  };

  writeNotes((all) => [...all, { id, at: Date.now() }]);
  const { commitNow, undoNow } = offerUndo({
    text: `“${task.name}” concluída.`,
    ms: HOLD_MS,
    undo: () => {
      restore();
      lastUndone.value = { id };
    },
    commit: async () => {
      if (!(await send())) return restore();
      held.delete(id);
      forgetNote(id);
    },
  });
  held.set(id, { before: task, commitNow, undoNow });
  const done = concluded(task);
  show(done);
  return done;
}

/** Mexer na tarefa, fechar o dia ou sair da conta confirma a conclusão antes: o servidor precisa saber dela. */
beforeRequest((path, method) => {
  if (!held.size) return;
  if (path.startsWith('/closing/') || path === '/auth/logout') {
    return Promise.all([...held.values()].map((entry) => entry.commitNow()));
  }
  if (method === 'GET' || path.endsWith('/conclude')) return;
  const parts = path.split(/[/?]/);
  return Promise.all(
    [...held].filter(([id]) => parts.includes(id)).map(([, entry]) => entry.commitNow()),
  );
});
