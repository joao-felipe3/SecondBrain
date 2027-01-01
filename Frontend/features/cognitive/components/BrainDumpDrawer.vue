<template>
  <aside
    class="bd-dock"
    :style="{ left: monitoringEnabled ? '320px' : '126px' }"
    :aria-label="isEnabled ? 'Caixa de Descarga' : 'Notas'"
  >
    <!-- com a Descarga desligada, a nota nova continua a um toque de qualquer sala -->
    <button v-if="!isEnabled" type="button" class="bd-pill" title="Nova nota (N)" @click="newNote">
      <span aria-hidden="true">🗒️</span>
      <span>Nova nota</span>
    </button>
    <button
      v-else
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

    <section v-if="isEnabled && isOpen" class="bd-panel" role="dialog" aria-label="Caixa de Descarga">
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
          maxlength="2000"
          placeholder="Um pensamento…"
          aria-label="Novo pensamento"
        />
        <button
          v-if="voiceSupported"
          type="button"
          class="bd-mic"
          :class="{ 'is-listening': listening }"
          :aria-label="listening ? 'Parar o ditado' : 'Ditar'"
          :aria-pressed="listening"
          :title="listening ? 'Parar o ditado' : 'Ditar'"
          @click="toggleVoice"
        >
          <span aria-hidden="true">{{ listening ? '⏹️' : '🎙️' }}</span>
        </button>
        <button type="submit" class="bd-add" :disabled="!draft.trim()">Capturar</button>
      </form>

      <div class="bd-tabs">
        <strong class="bd-tab active">Entrada ({{ counts.inbox + waiting.length }})</strong>
        <button type="button" class="bd-tab" @click="showSomeday">Um dia ›</button>
        <button type="button" class="bd-tab" title="Nova nota (N)" @click="writeNote">
          Nova nota ›
        </button>
        <button
          v-if="!roomPaused"
          type="button"
          class="bd-tab"
          title="Leva o que você escreveu para o Quarto & Diário"
          @click="openPrivateRoom"
        >
          🔐 Quarto ›
        </button>
      </div>
      <BrainDumpInbox />
    </section>
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useDictation } from '~/composables/ui/useDictation';
import { useApiFetch } from '~/composables/useApiFetch';
import { useBrainDump } from '~/composables/useBrainDump';
import { useMonitoring } from '~/composables/useMonitoring';
import { useRoomDraft } from '~/composables/useRoomDraft';
import { newNote } from '~/composables/useNotes';
import { openTaskArchive } from '~/composables/useTaskArchive';
import BrainDumpInbox from '~/features/cognitive/components/BrainDumpInbox.vue';

const { fetch: apiRequest } = useApiFetch();
const { isOpen, isEnabled, waiting, counts, refresh, capture, toggleOpen } = useBrainDump();
const monitoring = useMonitoring();
const monitoringEnabled = computed(() => monitoring.isEnabled.value);
const draft = ref('');
/** O ditado entra no campo, para conferir antes de capturar. */
const { listening, voiceSupported, toggleVoice } = useDictation((text) => {
  draft.value = draft.value.trim() ? `${draft.value.trimEnd()} ${text}` : text;
});
const roomDraft = useRoomDraft();
const roomPaused = ref(false);

async function checkRoomPaused() {
  try {
    const status = await apiRequest<{ paused?: boolean }>('/relationships/vault/status', {
      method: 'GET',
    });
    roomPaused.value = status?.paused === true;
  } catch {
    roomPaused.value = false;
  }
}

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

function writeNote() {
  toggleOpen(false);
  newNote();
}

function openPrivateRoom() {
  roomDraft.carry(draft.value);
  draft.value = '';
  toggleOpen(false);
  void navigateTo('/home/room');
}

function onKeydown(e: KeyboardEvent) {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'b') {
    e.preventDefault();
    toggleOpen();
  }
}

watch(isOpen, (open) => {
  if (open) {
    void refresh();
    void checkRoomPaused();
  }
});

onMounted(() => {
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown);
});
</script>

<style scoped src="./BrainDumpDrawer.css"></style>
