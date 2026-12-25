<template>
  <!-- Uma nota aberta: guarda sozinha pouco depois de cada mudança e ao sair -->
  <div class="editor">
    <div class="bar">
      <button type="button" class="link" @click="emit('close')">‹ Todas as notas</button>
      <span class="status" role="status">{{ status }}</span>
      <button v-if="!isBlankNote(draft)" type="button" class="link" @click="discard">Apagar</button>
    </div>

    <input
      v-model="draft.title"
      type="text"
      class="title"
      :maxlength="NOTE_LIMITS.title"
      placeholder="Título (opcional)"
      aria-label="Título"
    />

    <template v-if="writing">
      <!-- `mousedown.prevent`: o botão não tira o cursor do texto -->
      <div class="tools" role="group" aria-label="Formato" @mousedown.prevent>
        <button type="button" @click="mark('check')">☑ Lista de marcar</button>
        <button type="button" @click="mark('item')">• Lista</button>
        <button type="button" @click="mark('heading')">Título</button>
        <button type="button" @click="bold"><strong>Negrito</strong></button>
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
      <NoteText class="reading" :body="draft.body" @toggle="toggle" @click="onTextClick" />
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
      <button type="button" class="link write" @click="write">Editar o texto</button>
    </template>

    <div class="extras">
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
            >Hoje nenhuma nota vai para a IA. Esta continua fora mesmo se as outras passarem a ir.</small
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
import { useNotes } from '~/composables/useNotes';
import {
  NOTE_LIMITS,
  addCheck,
  boldText,
  continueList,
  isBlankNote,
  markLines,
  readNote,
  toggleCheck,
  type LineMark,
  type Note,
  type NoteEdit,
} from '~/composables/utils/notes';
import NoteText from '~/features/notes/components/NoteText.vue';

const SAVE_AFTER_MS = 700;

const props = defineProps<{ note: Note }>();
const emit = defineEmits<{ close: [] }>();

const { save, remove, isWaiting } = useNotes();
const { areas, ensure: ensureAreas } = useLifeAreas();
void ensureAreas();

// ---- guardar

const contentOf = ({ title, body, isPrivate, areaId }: Note) =>
  JSON.stringify([title, body, isPrivate, areaId]);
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
  window.addEventListener('pagehide', keep);
  if (writing.value) void focusEnd();
});
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onHide);
  window.removeEventListener('pagehide', keep);
  leave();
});

const area = computed({
  get: () => draft.areaId ?? '',
  set: (id) => (draft.areaId = id || null),
});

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
.editor {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  min-height: 100%;
}

.bar {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.status {
  flex: 1;
  font-size: 1rem;
  font-style: italic;
  text-align: right;
  color: var(--ink-soft);
}

.link {
  flex: none;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 1.1rem;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.link:disabled {
  opacity: 0.55;
  cursor: default;
}

.write {
  align-self: flex-start;
}

.title,
.body,
.add input,
.area select {
  box-sizing: border-box;
  min-width: 0;
  border: 1.5px solid rgba(36, 16, 2, 0.5);
  border-radius: 5px;
  background: rgba(255, 252, 242, 0.9);
  color: var(--ink);
  font: inherit;
}

.title::placeholder,
.body::placeholder,
.add input::placeholder {
  color: #7d6343;
  opacity: 1;
}

.title {
  width: 100%;
  padding: 0.3rem 0.6rem;
  font-size: 1.45rem;
}

.body {
  flex: 1 0 auto;
  width: 100%;
  min-height: 15rem;
  padding: 0.5rem 0.6rem;
  font-size: 1.3rem;
  line-height: 1.35;
  resize: vertical;
  /* o campo cresce com o texto; onde não há suporte, rola por dentro */
  field-sizing: content;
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
  min-height: 2.2rem;
  padding: 0.1rem 0.8rem;
  border: 1.5px solid rgba(36, 16, 2, 0.5);
  border-radius: 999px;
  background: rgba(255, 250, 235, 0.7);
  color: var(--ink);
  font: inherit;
  font-size: 1.05rem;
  cursor: pointer;
}

.tools .done {
  margin-left: auto;
  border-color: #5a130b;
  background: #7d2418;
  color: #f8e3b4;
}

.add {
  display: flex;
  align-items: center;
  gap: 0.8rem;
}

.add input {
  flex: 1;
  min-height: 2.4rem;
  padding: 0.2rem 0.6rem;
  font-size: 1.2rem;
}

.extras {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.6rem 2rem;
  margin-top: auto;
  padding-top: 0.7rem;
  border-top: 1.5px solid rgba(36, 16, 2, 0.3);
  font-size: 1.1rem;
}

.area {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.area select {
  min-height: 2.2rem;
  padding: 0.1rem 0.4rem;
  font-size: 1.1rem;
  appearance: auto;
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
  font-size: 0.95rem;
  color: var(--ink-soft);
}

.editor :is(button, input, textarea, select):focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}

@media (max-width: 600px) {
  .bar {
    gap: 0.6rem;
  }

  /* menos que 16px faria o iPhone ampliar a página ao tocar */
  .title,
  .body,
  .add input,
  .area select,
  .link,
  .extras {
    font-size: 1rem;
  }

  .status,
  .private small {
    font-size: 0.88rem;
  }

  .tools button {
    font-size: 0.94rem;
  }

  .link,
  .tools button,
  .add input,
  .area select,
  .private {
    min-height: 44px;
  }

  .tools button {
    padding: 0.1rem 0.65rem;
  }
}
</style>
