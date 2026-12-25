<template>
  <!-- Notas: abre pela Biblioteca, pela Descarga, pelo Mais do celular e pela tecla N -->
  <!-- `close-on-back`: quem trata o voltar do aparelho é o NotesPanel -->
  <v-dialog
    :model-value="isOpen"
    max-width="820"
    content-class="notes-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    :close-on-back="false"
    @update:model-value="isOpen = $event"
  >
    <div v-if="isOpen" class="notes-scroll"><NotesPanel /></div>
  </v-dialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { handleNoteShortcut, useNotes } from '~/composables/useNotes';
import NotesPanel from '~/features/notes/components/NotesPanel.vue';

const { isOpen } = useNotes();
onMounted(() => window.addEventListener('keydown', handleNoteShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', handleNoteShortcut));
</script>

<style>
/* o diálogo é teleportado: o tamanho da folha vem de uma regra sem escopo */
.notes-dialog-content {
  height: min(88vh, 820px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}
</style>

<style scoped>
.notes-scroll {
  height: 100%;
  --ink: #241002;
  --ink-soft: #3f220a;
  font-family: 'IM Fell English', Georgia, serif;
  color: var(--ink);
}
</style>
