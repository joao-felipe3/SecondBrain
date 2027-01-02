<template>
  <!-- As notas que apontam para isto, e uma nota nova já ligada -->
  <section v-if="id" class="linked-notes" aria-label="Notas ligadas">
    <template v-if="linked.length">
      <h4>📝 {{ kind === 'track' ? 'Notas da trilha' : 'Notas ligadas' }}</h4>
      <ul>
        <li v-for="note in shown" :key="note.id">
          <button type="button" class="note" @click="openNote(note.id)">
            <span class="name">{{ noteSummary(note).name }}</span>
            <small>{{ note.isPrivate ? '🔒 ' : '' }}{{ noteDay(note.updatedAt) }}</small>
          </button>
        </li>
      </ul>
    </template>
    <div class="actions">
      <button type="button" class="new" @click="newLinkedNote({ kind, id })">
        {{ linked.length ? '+ Nova nota' : `📝 Escrever uma nota ${ABOUT[kind]}` }}
      </button>
      <button v-if="linked.length > shown.length" type="button" class="new" @click="showAll = true">
        Ver as {{ linked.length }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { newLinkedNote, openNote, useNotes } from '~/composables/useNotes';
import { noteDay, noteSummary, notesLinkedTo, type NoteLink } from '~/composables/utils/notes';

const FIRST = 4;
const ABOUT: Record<NoteLink['kind'], string> = {
  task: 'sobre esta tarefa',
  project: 'sobre este projeto',
  note: 'sobre esta nota',
  track: 'sobre esta trilha',
  module: 'sobre este módulo',
};

const props = defineProps<NoteLink>();
const { notes, ensure } = useNotes();
void ensure();

const linked = computed(() => notesLinkedTo(notes.value, { kind: props.kind, id: props.id }));
const showAll = ref(false);
watch(
  () => props.id,
  () => (showAll.value = false),
);
const shown = computed(() => (showAll.value ? linked.value : linked.value.slice(0, FIRST)));
</script>

<style scoped>
.linked-notes {
  display: grid;
  gap: 6px;
  min-width: 0;
  margin-block: 4px;
  color: #2e1606;
}

h4 {
  margin: 0;
  font-size: 1em;
  font-weight: 600;
}

ul {
  display: grid;
  gap: 6px;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  min-width: 0;
}

button {
  min-height: 40px;
  padding: 4px 12px;
  border: 1.5px solid rgba(110, 50, 8, 0.55);
  border-radius: 7px;
  background: rgba(255, 250, 235, 0.8);
  color: #2e1606;
  font: inherit;
  cursor: pointer;
}

.note {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  text-align: left;
}

.name {
  display: -webkit-box;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  line-height: 1.3;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

small {
  flex: none;
  color: #5a3820;
  font-size: 0.85em;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.new {
  background: rgba(250, 236, 198, 0.75);
  color: #6e1a0c;
}

button:hover {
  filter: brightness(1.06);
}

button:focus-visible {
  outline: 2px solid #8b2615;
  outline-offset: 1px;
}

@media (max-width: 600px) {
  button {
    min-height: 44px;
  }
}
</style>
