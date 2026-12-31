<template>
  <section v-if="paused" class="private-room-resume-box" data-settings-room-paused="true">
    <h4>🌙 Quarto &amp; Diário Trancado (pausado)</h4>
    <p class="cfg-note">
      A ala está escondida na Casa do Herói e os lembretes foram silenciados sem apagar seus registros.
    </p>
    <div class="private-room-resume-actions">
      <button
        type="button"
        class="cfg-link"
        :disabled="busy"
        data-action="settings-resume-room"
        @click="resumeRoom"
      >
        {{ busy ? 'Reativando…' : 'Reativar Quarto & Diário' }}
      </button>
    </div>
    <p v-if="feedback" class="cfg-note" role="status">{{ feedback }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';

const props = defineProps<{ active: boolean }>();
const { fetch: apiRequest } = useApiFetch();

const paused = ref(false);
const busy = ref(false);
const feedback = ref<string | null>(null);

async function refresh() {
  try {
    const status = await apiRequest<{ paused?: boolean }>('/relationships/vault/status', {
      method: 'GET',
    });
    paused.value = status?.paused === true;
  } catch {
    paused.value = false;
  }
}

async function resumeRoom() {
  busy.value = true;
  feedback.value = null;
  try {
    const updated = await apiRequest<{ paused?: boolean }>('/relationships/vault/settings', {
      method: 'PATCH',
      body: { paused: false },
    });
    paused.value = updated?.paused === true;
    feedback.value = 'Quarto & Diário reativado na Casa do Herói.';
  } catch {
    feedback.value = 'Não foi possível reativar agora. Tente novamente.';
  } finally {
    busy.value = false;
  }
}

watch(
  () => props.active,
  (isActive) => {
    if (isActive) void refresh();
  },
  { immediate: true },
);
</script>

<style scoped>
.private-room-resume-box {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid rgba(212, 165, 55, 0.35);
  background: rgba(212, 165, 55, 0.08);
}

.private-room-resume-box h4 {
  margin: 0 0 6px;
  font-size: 0.92rem;
  color: #f4e6c4;
}

.private-room-resume-actions {
  margin-top: 8px;
}
</style>
