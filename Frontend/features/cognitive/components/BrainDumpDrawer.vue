<template>
  <aside
    v-if="isEnabled"
    class="bd-dock"
    :style="{ left: monitoringEnabled ? '320px' : '126px' }"
    aria-label="Caixa de Descarga"
  >
    <button
      type="button"
      class="bd-pill"
      :title="'Caixa de Descarga (Ctrl+Shift+B)'"
      @click="toggleOpen()"
    >
      <span aria-hidden="true">🧠</span>
      <span>Descarga</span>
      <span v-if="counts.inbox + waiting.length > 0" class="bd-badge">
        {{ counts.inbox + waiting.length }}
      </span>
    </button>

    <section v-if="isOpen" class="bd-panel" role="dialog" aria-label="Caixa de Descarga">
      <header class="bd-head">
        <div>
          <strong>Caixa de Descarga</strong>
          <small class="bd-shortcut">Ctrl+Shift+B</small>
        </div>
        <button type="button" class="bd-close" aria-label="Fechar" @click="toggleOpen(false)">✕</button>
      </header>

      <form class="bd-form" @submit.prevent="submitCapture">
        <input
          v-model="draft"
          type="text"
          class="bd-input"
          maxlength="500"
          placeholder="Descarregue um pensamento em 1 linha…"
          aria-label="Novo pensamento"
        />
        <button type="submit" class="bd-add" :disabled="!draft.trim()">Capturar</button>
      </form>

      <div class="bd-tabs">
        <strong class="bd-tab active">Entrada ({{ counts.inbox + waiting.length }})</strong>
        <button type="button" class="bd-tab" @click="showSomeday">Um dia ›</button>
      </div>
      <BrainDumpInbox />
    </section>
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useBrainDump } from '~/composables/useBrainDump';
import { useMonitoring } from '~/composables/useMonitoring';
import { openTaskArchive } from '~/composables/useTaskArchive';
import BrainDumpInbox from '~/features/cognitive/components/BrainDumpInbox.vue';

const { isOpen, isEnabled, waiting, counts, refresh, capture, toggleOpen } = useBrainDump();
const monitoring = useMonitoring();
const monitoringEnabled = computed(() => monitoring.isEnabled.value);
const draft = ref('');

async function submitCapture() {
  if (!draft.value.trim()) return;
  const created = await capture(draft.value, 'manual');
  if (created) draft.value = '';
}

/** O que foi guardado para depois mora num lugar só, com as tarefas. */
function showSomeday() {
  toggleOpen(false);
  openTaskArchive();
}

function onKeydown(e: KeyboardEvent) {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'b') {
    e.preventDefault();
    toggleOpen();
  }
}

watch(isOpen, (open) => {
  if (open) void refresh();
});

onMounted(() => {
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown);
});
</script>

<style scoped src="./BrainDumpDrawer.css"></style>
