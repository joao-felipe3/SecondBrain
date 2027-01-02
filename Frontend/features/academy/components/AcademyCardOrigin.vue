<template>
  <!-- A nota de onde o cartão saiu (Fase 18, item 17); apagada a nota, o cartão continua e isto some -->
  <button v-if="note" type="button" class="card-origin" @click="openNote(note.id)">
    📝 <span>{{ noteSummary(note).name }}</span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { openNote, useNotes } from '~/composables/useNotes';
import { noteSummary } from '~/composables/utils/notes';

const props = defineProps<{ noteId?: string | null }>();
const { notes, ensure } = useNotes();
if (props.noteId) void ensure();
const note = computed(() => props.noteId && notes.value.find(({ id }) => id === props.noteId));
</script>

<style scoped>
.card-origin {
  display: inline-flex;
  align-items: center;
  gap: 0.35em;
  min-width: 0;
  max-width: 100%;
  min-height: 32px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.9em;
  cursor: pointer;
}

span {
  overflow: hidden;
  text-decoration: underline;
  text-overflow: ellipsis;
  text-underline-offset: 3px;
  white-space: nowrap;
}

.card-origin:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}

@media (max-width: 600px) {
  .card-origin {
    min-height: 44px;
  }
}
</style>
