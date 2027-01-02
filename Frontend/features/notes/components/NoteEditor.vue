<template>
  <!-- Uma nota aberta: guarda sozinha pouco depois de cada mudança e ao sair -->
  <NoteCards
    v-if="cardsText"
    :note="draft"
    :text="cardsText"
    @close="cardsText = ''"
    @saved="linkStudy"
  />
  <div v-else class="editor">
    <div class="bar">
      <input
        v-model="draft.title"
        type="text"
        class="title"
        :maxlength="NOTE_LIMITS.title"
        placeholder="Título (opcional)"
        aria-label="Título"
      />
      <span class="status" role="status">{{ status }}</span>
      <button
        v-if="!isBlankNote(draft)"
        type="button"
        class="link"
        :aria-pressed="Boolean(draft.pinned)"
        @click="draft.pinned = !draft.pinned"
      >
        {{ draft.pinned ? 'Desafixar' : 'Fixar' }}
      </button>
      <button v-if="!isBlankNote(draft)" type="button" class="link" @click="discard">Apagar</button>
    </div>

    <template v-if="writing">
      <!-- `mousedown.prevent`: o botão não tira o cursor do texto -->
      <div class="tools" role="group" aria-label="Formato" @mousedown.prevent>
        <button type="button" aria-label="Lista de marcar" @click="mark('check')">
          ☑ <span class="wide">Lista de marcar</span><span class="narrow">Marcar</span>
        </button>
        <button type="button" @click="mark('item')">• Lista</button>
        <button type="button" @click="mark('heading')">Título</button>
        <button type="button" @click="bold"><strong>Negrito</strong></button>
        <button type="button" aria-label="Virar tarefa" :disabled="creating" @click="lineToTask">
          <span class="wide">📜 Virar tarefa</span><span class="narrow">Tarefa</span>
        </button>
        <button type="button" aria-label="Virar cartões" @click="writingToCards">
          <span class="wide">🎓 Virar cartões</span><span class="narrow">Cartões</span>
        </button>
        <button type="button" class="done" @click="read">Pronto</button>
      </div>
      <textarea
        ref="field"
        v-model="draft.body"
        class="body"
        :maxlength="NOTE_LIMITS.body"
        placeholder="Escreva aqui"
        aria-label="Texto da nota"
        @keydown.enter="onEnter"
      ></textarea>
    </template>
    <template v-else>
      <div ref="reading" class="reading">
        <NoteText :body="draft.body" @toggle="toggle" @click="onTextClick" />
      </div>
      <form v-if="hasChecks" class="add" @submit.prevent="addItem">
        <input
          v-model="item"
          type="text"
          maxlength="300"
          placeholder="Mais um item"
          aria-label="Mais um item"
        />
        <button type="submit" class="link" :disabled="!item.trim()">Pôr na lista</button>
      </form>
      <div class="reading-actions">
        <button type="button" class="link" @click="write">
          Editar<span class="wide"> o texto</span>
        </button>
        <!-- o toque pode desfazer a seleção antes do clique: o trecho é lido já no começo dele -->
        <button
          type="button"
          class="link"
          :disabled="creating"
          @pointerdown="held = excerpt"
          @mousedown.prevent
          @click="readingToTask"
        >
          {{ excerpt ? 'Trecho vira tarefa' : 'Virar tarefa' }}
        </button>
        <button
          type="button"
          class="link"
          @pointerdown="held = excerpt"
          @mousedown.prevent
          @click="readingToCards"
        >
          {{ excerpt ? 'Trecho vira cartões' : 'Virar cartões' }}
        </button>
      </div>
    </template>

    <div class="extras">
      <NoteLinks v-model="links" :note-id="draft.id" />
      <NoteTags v-model="tags" :known="knownTags" />
      <label v-if="areas.length" class="area">
        Área
        <select v-model="area">
          <option value="">Nenhuma</option>
          <option v-for="{ id, name } in areas" :key="id" :value="id">{{ name }}</option>
        </select>
      </label>
      <label class="private">
        <input v-model="draft.isPrivate" type="checkbox" />
        <span>
          Particular
          <small
            >Nunca vai para a IA nem para a memória da conversa. As outras só entram no Claude ou na
            memória se você ligar nas Configurações.</small
          >
        </span>
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { offline } from '~/composables/offline/connection';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { notify } from '~/composables/ui/useNotice';
import { useNotes } from '~/composables/useNotes';
import {
  NOTE_LIMITS,
  addCheck,
  allTags,
  boldText,
  continueList,
  hasLink,
  isBlankNote,
  markLines,
  pickedText,
  readNote,
  taskFromText,
  toggleCheck,
  type LineMark,
  type Note,
  type NoteEdit,
  type NoteLink,
} from '~/composables/utils/notes';
import NoteCards from '~/features/notes/components/NoteCards.vue';
import NoteLinks from '~/features/notes/components/NoteLinks.vue';
import NoteTags from '~/features/notes/components/NoteTags.vue';
import NoteText from '~/features/notes/components/NoteText.vue';
import { useLinkTargets } from '~/features/notes/composables/useLinkTargets';
import { useTaskStore } from '~/stores/task';

const SAVE_AFTER_MS = 700;

const props = defineProps<{ note: Note }>();
const emit = defineEmits<{ close: [] }>();

const { notes, save, remove, isWaiting } = useNotes();
const { areas, ensure: ensureAreas } = useLifeAreas();
void ensureAreas();

// ---- guardar

const contentOf = ({ title, body, isPrivate, areaId, tags = [], pinned = false, links = [] }: Note) =>
  JSON.stringify([
    title,
    body,
    isPrivate,
    areaId,
    tags,
    pinned,
    links.map(({ kind, id }) => [kind, id]),
  ]);
const draft = reactive<Note>({ ...props.note });
const content = computed(() => contentOf(draft));
/** O que já foi entregue para guardar. */
const kept = ref(content.value);
const changed = computed(() => content.value !== kept.value);
let timer: ReturnType<typeof setTimeout> | undefined;
/** Foi apagada por aqui: nada mais a guardar. */
let gone = false;

function keep() {
  clearTimeout(timer);
  if (gone || !changed.value || isBlankNote(draft)) return;
  kept.value = content.value;
  void save({ ...draft });
}
watch(content, () => {
  clearTimeout(timer);
  timer = setTimeout(keep, SAVE_AFTER_MS);
});

// A nota mudou por fora (outro aparelho, ou a resposta do servidor). Com algo por guardar, `version` fica como está:
// é por ela que o servidor percebe que as duas mudanças não se conheciam.
watch(
  () => props.note,
  (note) => {
    if (changed.value || note.version < draft.version) return;
    Object.assign(draft, note);
    kept.value = content.value;
  },
);

const status = computed(() => {
  if (isBlankNote(draft)) return '';
  if (changed.value) return 'Guardando…';
  if (!isWaiting(draft.id)) return 'Guardada';
  return offline.value ? 'Só neste aparelho, sem conexão' : 'Guardando…';
});

function discard() {
  gone = true;
  remove({ ...draft });
  emit('close');
}

function leave() {
  // esvaziar uma nota é o mesmo que apagar: ela vai para a lixeira como estava antes
  if (!gone && isBlankNote(draft) && !isBlankNote(props.note)) remove(props.note);
  else keep();
  clearTimeout(timer);
}
const onHide = () => {
  if (document.visibilityState === 'hidden') keep();
};
onMounted(() => {
  document.addEventListener('visibilitychange', onHide);
  document.addEventListener('selectionchange', onSelection);
  window.addEventListener('pagehide', keep);
  if (writing.value) void focusEnd();
});
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onHide);
  document.removeEventListener('selectionchange', onSelection);
  window.removeEventListener('pagehide', keep);
  leave();
});

const area = computed({
  get: () => draft.areaId ?? '',
  set: (id) => (draft.areaId = id || null),
});

const tags = computed({
  get: () => draft.tags ?? [],
  set: (next) => (draft.tags = next),
});
const links = computed({
  get: () => draft.links ?? [],
  set: (next: NoteLink[]) => (draft.links = next),
});
const knownTags = computed(() => allTags(notes.value));

// ---- ler e escrever

const field = ref<HTMLTextAreaElement | null>(null);
const writing = ref(!props.note.body.trim());
const item = ref('');
const hasChecks = computed(() => readNote(draft.body).some(({ kind }) => kind === 'check'));

async function focusEnd() {
  await nextTick();
  const el = field.value;
  el?.focus();
  el?.setSelectionRange(el.value.length, el.value.length);
}
function write() {
  writing.value = true;
  void focusEnd();
}
function read() {
  if (draft.body.trim()) writing.value = false;
  keep();
}
/** Tocar no texto começa a escrever; tocar num link ou item, ou selecionar um trecho, não. */
function onTextClick({ target }: MouseEvent) {
  if ((target as Element).closest('a, label') || window.getSelection()?.toString()) return;
  write();
}

// ---- da nota para a tarefa

const { open: openLink } = useLinkTargets();
const reading = ref<HTMLElement | null>(null);
/** O que está selecionado no texto da nota, enquanto se lê. */
const excerpt = ref('');
const held = ref('');
const creating = ref(false);

function onSelection() {
  const selection = window.getSelection();
  const inside = selection?.anchorNode && reading.value?.contains(selection.anchorNode);
  excerpt.value = inside ? selection.toString().trim() : '';
}
function readingToTask() {
  const text = held.value || excerpt.value;
  held.value = '';
  void toTask(text || draft.title.trim() || draft.body);
}
function lineToTask() {
  const el = field.value;
  if (el) void toTask(pickedText(el.value, el.selectionStart, el.selectionEnd));
}

/** Um toque: a tarefa nasce sem prazo, no projeto da nota (se ela tem um só), e a nota passa a apontar para ela. */
async function toTask(text: string) {
  const task = taskFromText(text);
  if (!task) return void notify('Escolha um trecho com texto para virar tarefa.', 'info');
  if (links.value.length >= NOTE_LIMITS.links)
    return void notify('Esta nota já tem ligações demais. Tire uma para criar a tarefa.', 'info');
  if (creating.value) return;
  creating.value = true;
  const projects = links.value.filter(({ kind }) => kind === 'project');
  const created = await useTaskStore()
    .createTask({
      ...task,
      deadline: null,
      ...(projects.length === 1 ? { project: projects[0]!.id } : {}),
    })
    .catch(() => null);
  creating.value = false;
  const id = created?._id ?? created?.id;
  if (!id) {
    const why = offline.value ? 'Sem conexão, não dá' : 'Não deu';
    return void notify(`${why} para criar a tarefa agora. A nota continua como está.`, 'error');
  }
  const link: NoteLink = { kind: 'task', id };
  links.value = [...links.value, link];
  // sem esperar o tempo de guardar: a nota pode já ter sido fechada
  keep();
  // o texto saiu da nota: a proteção dela não vai junto
  const warning = draft.isPrivate ? ' Ela não é particular, como a nota é.' : '';
  notify(`Tarefa criada: “${task.name}”.${warning}`, 'success', {
    action: { label: 'Abrir', run: () => openLink(link) },
  });
}

// ---- da nota para os cartões

/** O texto de onde os cartões saem; vazio, a nota está na tela. */
const cardsText = ref('');
function toCards(text: string) {
  if (!text.trim()) return void notify('Escreva algo na nota para virar cartões.', 'info');
  // a IA lê a nota que está no servidor
  keep();
  cardsText.value = text;
}
function readingToCards() {
  toCards(held.value || excerpt.value || draft.body);
  held.value = '';
}
function writingToCards() {
  const el = field.value;
  if (el) toCards(el.value.slice(el.selectionStart, el.selectionEnd).trim() || el.value);
}
/** A nota passa a apontar para onde os cartões foram. */
function linkStudy(link: NoteLink) {
  if (hasLink(draft, link) || links.value.length >= NOTE_LIMITS.links) return;
  links.value = [...links.value, link];
  keep();
}

const toggle = (line: number) => {
  draft.body = toggleCheck(draft.body, line);
};
function addItem() {
  if (!item.value.trim()) return;
  draft.body = addCheck(draft.body, item.value);
  item.value = '';
}

/** Pelo `execCommand` a mudança entra no Ctrl+Z do campo; sem ele, muda direto. */
function apply({ start, end, text, caret }: NoteEdit) {
  const el = field.value;
  if (!el) return;
  el.focus();
  el.setSelectionRange(start, end);
  if (!document.execCommand?.(text ? 'insertText' : 'delete', false, text)) {
    el.setRangeText(text, start, end, 'end');
    el.dispatchEvent(new Event('input'));
  }
  el.setSelectionRange(caret, caret);
}
function mark(kind: LineMark) {
  const el = field.value;
  if (el) apply(markLines(el.value, el.selectionStart, el.selectionEnd, kind));
}
function bold() {
  const el = field.value;
  if (el) apply(boldText(el.value, el.selectionStart, el.selectionEnd));
}
function onEnter(event: KeyboardEvent) {
  const el = field.value;
  if (!el || event.isComposing || event.shiftKey || el.selectionStart !== el.selectionEnd) return;
  const edit = continueList(el.value, el.selectionStart);
  if (!edit) return;
  event.preventDefault();
  apply(edit);
}
</script>

<style scoped>
/* uma folha só: o título e o texto são escritos direto nela, sem caixa em volta */
.editor {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  box-sizing: border-box;
  min-height: 100%;
  padding: 1rem 1.4rem 1.2rem;
  border-radius: 10px;
  background: var(--sheet);
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.45);
  color: var(--ink);
}

.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 1rem;
  border-bottom: 1px solid #dcc79f;
}

.title,
.body {
  box-sizing: border-box;
  min-width: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
}

.title {
  flex: 1 1 14rem;
  min-height: 44px;
  padding: 0.2rem 0;
  font-size: 1.35rem;
  font-weight: 600;
}

.body {
  flex: 1 0 auto;
  width: 100%;
  min-height: 15rem;
  padding: 0;
  font-size: 1.05rem;
  line-height: 1.6;
  resize: none;
  /* o campo cresce com o texto; onde não há suporte, rola por dentro */
  field-sizing: content;
}

.title::placeholder,
.body::placeholder,
.add input::placeholder {
  color: #75583a;
  opacity: 1;
}

.status {
  font-size: 0.88rem;
  color: var(--ink-soft);
}

.link {
  flex: none;
  min-height: 42px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.link:disabled {
  opacity: 0.6;
  cursor: default;
}

.reading-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0 1.6rem;
}

.reading {
  cursor: text;
}

.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.tools button {
  min-height: 38px;
  padding: 0 0.8rem;
  border: 1px solid #a98a5d;
  border-radius: 8px;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.94rem;
  cursor: pointer;
}

.narrow {
  display: none;
}

.tools button:hover {
  background: #f3e6c8;
}

.tools .done,
.tools .done:hover {
  margin-left: auto;
  border-color: #6b1a10;
  background: linear-gradient(#9c2c1c, #6b1a10);
  color: #ffeccd;
}

.add {
  display: flex;
  align-items: center;
  gap: 0.8rem;
}

.add input,
.area select {
  box-sizing: border-box;
  min-width: 0;
  min-height: 42px;
  padding: 0.2rem 0.7rem;
  border: 1px solid #a98a5d;
  border-radius: 8px;
  background: #fffdf6;
  color: inherit;
  font: inherit;
}

.add input {
  flex: 1;
}

.area select {
  appearance: auto;
}

.extras {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.6rem 2rem;
  margin-top: auto;
  padding-top: 0.8rem;
  border-top: 1px solid #dcc79f;
}

.area {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.private {
  display: flex;
  flex: 1 1 16rem;
  align-items: flex-start;
  gap: 0.6rem;
  cursor: pointer;
}

.private input {
  flex: none;
  width: 1.2rem;
  height: 1.2rem;
  margin: 0.15rem 0 0;
  accent-color: #7d2418;
}

.private small {
  display: block;
  font-size: 0.88rem;
  color: var(--ink-soft);
}

.editor :is(button, input, select):focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}

/* quem escreve já vê o cursor: em volta do texto, basta um traço ao lado */
.editor .title:focus-visible,
.body:focus-visible {
  outline: 0;
}

.bar:has(.title:focus-visible) {
  border-bottom-color: #8e1408;
}

.body:focus-visible {
  box-shadow: -0.7rem 0 0 -0.55rem #8e1408;
}

@media (max-width: 600px) {
  .editor {
    padding: 0.7rem 1rem 1rem;
  }

  .title {
    flex-basis: 100%;
    font-size: 1.15rem;
  }

  .status {
    flex: 1;
  }

  .link,
  .tools button,
  .add input,
  .area select,
  .private {
    min-height: 44px;
  }

  .tools button {
    padding: 0 0.35rem;
  }

  .wide {
    display: none;
  }

  .narrow {
    display: inline;
  }
}
</style>
