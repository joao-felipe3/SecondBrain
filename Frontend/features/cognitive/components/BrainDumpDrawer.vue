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
        <button
          type="button"
          class="bd-tab"
          :class="{ active: filter === 'inbox' }"
          @click="switchFilter('inbox')"
        >
          Entrada ({{ counts.inbox + waiting.length }})
        </button>
        <button
          type="button"
          class="bd-tab"
          :class="{ active: filter === 'archived' }"
          @click="switchFilter('archived')"
        >
          Parking Lot ({{ counts.parkingLot }})
        </button>
      </div>

      <p v-if="loading" class="bd-empty">Carregando capturas…</p>
      <p v-else-if="!items.length && !shownWaiting.length" class="bd-empty">
        {{ filter === 'inbox' ? 'Mente livre: nenhuma pendência solta.' : 'Parking Lot vazio.' }}
      </p>

      <ul v-else class="bd-list">
        <li v-for="thought in shownWaiting" :key="thought.id" class="bd-item">
          <p class="bd-text">{{ thought.text }}</p>
          <small class="bd-waiting">Guardado neste aparelho, à espera da conexão</small>
        </li>
        <li v-for="item in items" :key="item._id" class="bd-item">
          <p class="bd-text">{{ item.text }}</p>
          <div class="bd-actions">
            <button
              v-if="filter === 'inbox'"
              type="button"
              class="bd-btn"
              @click="convert(item._id, 'task')"
            >
              Virar Tarefa
            </button>
            <button type="button" class="bd-btn" @click="convert(item._id, 'note')">Nota</button>
            <button
              v-if="filter === 'inbox'"
              type="button"
              class="bd-btn"
              @click="convert(item._id, 'parking-lot')"
            >
              Parking Lot
            </button>
            <button type="button" class="bd-btn bd-btn--del" @click="discard(item._id)">✕</button>
          </div>
        </li>
      </ul>
    </section>
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useBrainDump } from '~/composables/useBrainDump';
import { useMonitoring } from '~/composables/useMonitoring';

const {
  isOpen,
  isEnabled,
  loading,
  filter,
  items,
  waiting,
  counts,
  refresh,
  capture,
  convert,
  discard,
  toggleOpen,
} = useBrainDump();
const monitoring = useMonitoring();
const monitoringEnabled = computed(() => monitoring.isEnabled.value);
const draft = ref('');
const shownWaiting = computed(() => (filter.value === 'inbox' ? waiting.value : []));

async function submitCapture() {
  if (!draft.value.trim()) return;
  const created = await capture(draft.value, 'manual');
  if (created) draft.value = '';
}

async function switchFilter(next: 'inbox' | 'archived') {
  filter.value = next;
  await refresh();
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
