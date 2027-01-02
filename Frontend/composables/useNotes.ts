// As notas (Fase 17B, itens 6 e 15) e a janela delas, que abre de qualquer sala. Toda mudança passa pela fila deste
// aparelho antes de ir para o servidor: escrever sem internet é igual a escrever com ela.
import { computed, ref, shallowRef } from 'vue';
import { apiRequest } from '~/composables/api/http';
import { CLIENT_ID } from '~/composables/live/clientId';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { deliver, newLocalId, onDelivered, outboxItems } from '~/composables/offline/outbox';
import { editRead } from '~/composables/offline/readCache';
import { notify } from '~/composables/ui/useNotice';
import { isTypingTarget } from '~/composables/ui/useSearchPalette';
import { offerUndo } from '~/composables/ui/useUndo';
import { noteSummary, type Note, type NoteLink } from '~/composables/utils/notes';

const PATH = '/notes';
const pathOf = (id: string) => `${PATH}/${id}`;

/** O que o servidor tem, até onde este aparelho sabe. */
const stored = shallowRef<Note[]>([]);
const trash = shallowRef<Note[] | null>(null);
const known = ref(false);
const failed = ref(false);
let loaded: Promise<void> | null = null;
/** Quantas gravações já chegaram: a lista pedida antes da última vem velha. */
let arrived = 0;

const isOpen = ref(false);
/** A nota aberta; `null` mostra a lista. */
const opened = shallowRef<Note | null>(null);

interface NoteChange {
  title: string;
  body: string;
  isPrivate: boolean;
  areaId: string | null;
  tags: string[];
  pinned: boolean;
  /** Falta no que uma versão antiga do app deixou à espera de envio. */
  links?: NoteLink[];
  base: number;
  editor: string;
  at: string;
  deleted: boolean;
}

/** A lista do servidor com o que ainda espera envio por cima. */
const all = computed(() => {
  const byId = new Map(stored.value.map((note) => [note.id, note]));
  for (const item of outboxItems.value) {
    if (item.kind !== 'note') continue;
    const id = item.path.slice(PATH.length + 1);
    const change = item.body as unknown as NoteChange;
    byId.set(id, {
      id,
      title: change.title,
      body: change.body,
      isPrivate: change.isPrivate,
      areaId: change.areaId,
      tags: change.tags,
      pinned: change.pinned,
      links: change.links ?? byId.get(id)?.links,
      version: change.base,
      createdAt: byId.get(id)?.createdAt ?? change.at,
      updatedAt: change.at,
      deletedAt: change.deleted ? change.at : null,
    });
  }
  return [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
});
const notes = computed(() => all.value.filter(({ deletedAt }) => !deletedAt));

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetNotes() {
  stored.value = [];
  trash.value = null;
  known.value = false;
  failed.value = false;
  loaded = null;
  isOpen.value = false;
  opened.value = null;
}

async function load(): Promise<void> {
  let data: unknown;
  let before: number;
  do {
    before = arrived;
    data = await apiRequest<unknown>(PATH).catch(() => null);
  } while (before !== arrived);
  failed.value = !Array.isArray(data);
  if (Array.isArray(data)) {
    stored.value = data as Note[];
    known.value = true;
  } else loaded = null;
}
const ensure = () => (loaded ??= load());

/** Busca de novo, se alguém já usou a lista. */
export function refreshNotes() {
  if (loaded) void load();
}

/** Devolve se deu para abrir a lixeira: ela não fica guardada no aparelho. */
async function loadTrash(): Promise<boolean> {
  const data = await apiRequest<unknown>(`${PATH}/trash`).catch(() => null);
  if (!Array.isArray(data)) return false;
  trash.value = data as Note[];
  return true;
}

/** Guarda a nota como está. `version` é a que quem escreve conhecia: por ela o servidor vê a mudança de outro aparelho. */
function save(note: Note, deleted = false): Promise<void> {
  const change: NoteChange = {
    title: note.title,
    body: note.body,
    isPrivate: note.isPrivate,
    areaId: note.areaId,
    tags: note.tags ?? [],
    pinned: note.pinned ?? false,
    links: note.links,
    base: note.version,
    editor: CLIENT_ID,
    at: new Date().toISOString(),
    deleted,
  };
  const path = pathOf(note.id);
  return deliver(
    { kind: 'note', method: 'PUT', path, body: { ...change } },
    (other) => other.path === path,
  );
}

function remove(note: Note) {
  void save(note, true);
  offerUndo({
    text: `“${noteSummary(note).name}” foi para a lixeira.`,
    undo: () => save(note),
  });
}

/** Esta nota ainda está só neste aparelho? */
const isWaiting = (id: string) => outboxItems.value.some(({ path }) => path === pathOf(id));

onDelivered('note', (item, reply) => {
  const { note, other } = (reply ?? {}) as { note?: Note; other?: Note | null };
  if (!note) return;
  arrived += 1;
  const fresh = other ? [note, other] : [note];
  const put = (list: Note[]) => [
    ...fresh,
    ...list.filter(({ id }) => !fresh.some((changed) => changed.id === id)),
  ];
  stored.value = put(stored.value);
  // sem internet, o app abre com a cópia da lista: ela precisa ter o que acabou de ser escrito
  void editRead<Note[]>(PATH, (kept) => put(kept).filter(({ deletedAt }) => !deletedAt));
  if (trash.value) void loadTrash();

  const { name } = noteSummary(note);
  if (other)
    notify(`“${name}” também mudou em outro aparelho. As duas versões ficaram guardadas.`, 'info');
  else if (item.body.deleted && !note.deletedAt)
    notify(`“${name}” mudou em outro aparelho e não foi apagada.`, 'info');
});

export function openNotes() {
  opened.value = null;
  isOpen.value = true;
}

export const newNote = () => startNote();
/** Uma nota nova que já nasce ligada ao projeto ou à tarefa de onde foi pedida. */
export const newLinkedNote = (link: NoteLink) => startNote([link]);

function startNote(links: NoteLink[] = []) {
  const at = new Date().toISOString();
  opened.value = {
    id: newLocalId(),
    title: '',
    body: '',
    isPrivate: false,
    areaId: null,
    tags: [],
    pinned: false,
    links,
    version: 0,
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
  };
  isOpen.value = true;
}

export async function openNote(id: string) {
  const find = () => notes.value.find((note) => note.id === id) ?? null;
  // ela pode ter acabado de nascer em outro lugar do app
  if (!find()) await (loaded = load());
  opened.value = find();
  isOpen.value = true;
}

/** A tecla `n`, fora de campo de texto. */
export function handleNoteShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing || event.repeat || isOpen.value) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.key.toLowerCase() !== 'n' || isTypingTarget(event.target)) return false;
  event.preventDefault();
  newNote();
  return true;
}

export const useNotes = () => ({
  notes,
  trash,
  known,
  failed,
  isOpen,
  opened,
  ensure,
  loadTrash,
  save,
  remove,
  isWaiting,
});

/** Outra aba ou aparelho mudou uma nota. */
onLiveView('notes', refreshNotes);
