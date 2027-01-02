<template>
  <!-- Para onde a nota aponta: tocar no nome abre; "+ Ligar" procura projeto, tarefa, outra nota, trilha ou módulo -->
  <div class="note-links">
    <span class="label">Ligada a</span>
    <span v-for="{ link, name, found } in targets" :key="`${link.kind}:${link.id}`" class="chip">
      <button type="button" class="go" :disabled="!found" @click="open(link)">
        <span aria-hidden="true">{{ KIND_ICON[link.kind] }}</span>
        <span class="name">{{ name }}</span>
      </button>
      <button
        type="button"
        class="drop"
        :aria-label="`Tirar a ligação com “${name}”`"
        @click="drop(link)"
      >
        ✕
      </button>
    </span>

    <template v-if="model.length < NOTE_LIMITS.links">
      <button v-if="!searching" ref="opener" type="button" class="more" @click="start">+ Ligar</button>
      <div v-else class="search" @keydown.esc.stop.prevent="stop">
        <input
          ref="field"
          v-model="query"
          type="text"
          placeholder="Projeto, tarefa, nota, trilha ou módulo"
          aria-label="Ligar a um projeto, tarefa, nota, trilha ou módulo"
          autocomplete="off"
          @keydown.enter.prevent="hits[0] && pick(hits[0])"
        />
        <button type="button" class="more" @click="stop">Fechar</button>
        <ul v-if="hits.length" aria-label="Encontrados">
          <li v-for="hit in hits" :key="`${hit.kind}:${hit.id}`">
            <button type="button" @click="pick(hit)">
              <span aria-hidden="true">{{ KIND_ICON[hit.kind] }}</span>
              <span class="name">{{ hit.title }}</span>
              <small>{{ hit.subtitle }}</small>
            </button>
          </li>
        </ul>
        <p v-else-if="query.trim()" role="status">Nada encontrado com esse nome.</p>
      </div>
    </template>

    <div v-if="incoming.length" class="incoming">
      <span class="label">Citada em</span>
      <span v-for="note in incoming" :key="note.id" class="chip">
        <button type="button" class="go" @click="openNote(note.id)">
          <span aria-hidden="true">{{ KIND_ICON.note }}</span>
          <span class="name">{{ noteSummary(note).name }}</span>
        </button>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { openNote, useNotes } from '~/composables/useNotes';
import { useStudyOutline } from '~/composables/useStudyOutline';
import {
  NOTE_LIMITS,
  hasLink,
  noteSummary,
  notesLinkedTo,
  type NoteLink,
} from '~/composables/utils/notes';
import { KIND_ICON, searchEntities, type SearchHit } from '~/composables/utils/search';
import { useLinkTargets } from '~/features/notes/composables/useLinkTargets';
import { isHabitTask } from '~/features/tasks/composables/kanbanRules';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

const HITS = 5;

const props = defineProps<{ noteId: string }>();
const model = defineModel<NoteLink[]>({ required: true });

const taskStore = useTaskStore();
const projectStore = useProjectStore();
const { notes } = useNotes();
const { tracks } = useStudyOutline();
const { ensure, describe, open } = useLinkTargets();
ensure();

const targets = computed(() => model.value.map((link) => ({ link, ...describe(link) })));
/** As que apontam para esta, menos as que já estão ligadas daqui. */
const incoming = computed(() =>
  notesLinkedTo(notes.value, { kind: 'note', id: props.noteId }).filter(
    ({ id }) => !hasLink({ links: model.value }, { kind: 'note', id }),
  ),
);

const searching = ref(false);
const query = ref('');
const field = ref<HTMLInputElement | null>(null);
const opener = ref<HTMLButtonElement | null>(null);

// um hábito é uma tarefa nova por dia: a ligação ficaria presa no dia de hoje
const linkableTasks = computed(() => taskStore.tasks.filter((task) => !isHabitTask(task)));
const hits = computed(() => {
  // a nota não aponta para compromisso nem vencimento
  const linkable = (hit: SearchHit): hit is SearchHit & NoteLink =>
    hit.kind !== 'commitment' && hit.kind !== 'due';
  const taken = ({ kind, id }: NoteLink) =>
    id === props.noteId || hasLink({ links: model.value }, { kind, id });
  const { tasks, projects } = { tasks: linkableTasks.value, projects: projectStore.goalProjects };
  const enough = HITS + model.value.length + 1;
  return searchEntities(query.value, tasks, projects, enough, notes.value, tracks.value)
    .filter(linkable)
    .filter((hit) => !taken(hit))
    .slice(0, HITS);
});

async function start() {
  searching.value = true;
  await nextTick();
  field.value?.focus();
}
async function stop() {
  searching.value = false;
  query.value = '';
  await nextTick();
  opener.value?.focus();
}
function pick({ kind, id }: NoteLink) {
  model.value = [...model.value, { kind, id }];
  void stop();
}
const drop = (link: NoteLink) => {
  model.value = model.value.filter((own) => own !== link);
};
</script>

<style scoped>
.note-links,
.incoming {
  display: flex;
  flex: 1 1 100%;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
}

.label {
  margin-right: 0.2rem;
}

.chip,
.more,
input,
li button {
  box-sizing: border-box;
  min-height: 44px;
  border: 1px solid #a98a5d;
  border-radius: 8px;
  color: inherit;
  font: inherit;
  font-size: 0.94rem;
}

.chip {
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  background: #f3e6c8;
}

.chip button {
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.go {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
  padding: 0 0.8rem;
}

.go:not(:disabled) .name {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.chip .go:disabled {
  color: var(--ink-soft);
  cursor: default;
}

.go:not(:last-child) {
  padding-right: 0.2rem;
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drop {
  flex: none;
  width: 44px;
}

.more {
  padding: 0 0.8rem;
  background: none;
  cursor: pointer;
}

.search {
  display: flex;
  flex: 1 1 100%;
  flex-wrap: wrap;
  gap: 0.4rem;
}

input {
  flex: 1;
  min-width: 0;
  padding: 0.2rem 0.7rem;
  background: #fffdf6;
}

input::placeholder {
  color: #75583a;
  opacity: 1;
}

ul {
  display: grid;
  flex: 1 1 100%;
  gap: 0.3rem;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  min-width: 0;
}

li button {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0 0.8rem;
  background: #fffdf6;
  text-align: left;
  cursor: pointer;
}

li button:hover {
  background: #f3e6c8;
}

small {
  flex: none;
  max-width: 45%;
  margin-left: auto;
  overflow: hidden;
  color: var(--ink-soft);
  font-size: 0.85rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

p {
  flex: 1 1 100%;
  margin: 0;
}

.note-links :is(input, button):focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}
</style>
