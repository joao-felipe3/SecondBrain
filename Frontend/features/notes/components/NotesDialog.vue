<template>
  <!-- Notas: abre pela Biblioteca, pela Descarga, pelo Mais do celular e pela tecla N -->
  <!-- `close-on-back`: quem trata o voltar do aparelho é o NotesPanel -->
  <v-dialog
    :model-value="isOpen"
    max-width="900"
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
  height: min(84vh, 700px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}
</style>

<style scoped>
.notes-scroll {
  height: 100%;
}
</style>
