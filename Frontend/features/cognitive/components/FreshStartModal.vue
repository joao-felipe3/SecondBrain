<template>
  <div v-if="open" class="fs-backdrop" role="dialog" aria-modal="true" aria-label="Marco de Recomeço">
    <div class="fs-panel">
      <header class="fs-head">
        <div>
          <strong>🌅 {{ status?.milestoneLabel || 'Marco de Recomeço' }}</strong>
          <p class="fs-sub">
            Guarde pendências antigas em “Um dia” (dá para trazer de volta) e escolha 1 a 3 focos sem
            punição.
          </p>
        </div>
        <button type="button" class="fs-close" aria-label="Fechar" @click="$emit('close')">✕</button>
      </header>

      <p v-if="loading" class="fs-empty">Analisando seu backlog…</p>

      <template v-else-if="status">
        <section class="fs-sec">
          <h4>1. Guardar o que ficou antigo ({{ archiveIds.length }} selecionado(s))</h4>
          <p v-if="!status.staleTasks.length" class="fs-empty">
            Nenhuma tarefa antiga/adiada acumulada.
          </p>
          <ul v-else class="fs-list">
            <li v-for="t in status.staleTasks" :key="t.id">
              <label class="fs-check">
                <input v-model="archiveIds" type="checkbox" :value="t.id" />
                <span>{{ t.name }}</span>
                <small v-if="t.postponeCount">adiada {{ t.postponeCount }}× </small>
              </label>
            </li>
          </ul>
        </section>

        <section class="fs-sec">
          <h4>2. Escolher 1–3 focos principais ({{ focusIds.length }}/3)</h4>
          <p v-if="!status.focusCandidates.length" class="fs-empty">
            Nenhuma missão aberta disponível para priorizar.
          </p>
          <ul v-else class="fs-list">
            <li v-for="t in status.focusCandidates" :key="t.id">
              <label class="fs-check">
                <input
                  v-model="focusIds"
                  type="checkbox"
                  :value="t.id"
                  :disabled="!focusIds.includes(t.id) && focusIds.length >= 3"
                />
                <span>{{ t.name }}</span>
              </label>
            </li>
          </ul>
        </section>

        <label class="fs-gentle">
          <input v-model="enableGentleLoop" type="checkbox" />
          <span>Reiniciar ciclo gentil (Vitórias Pequenas 48h, sem penalidade)</span>
        </label>

        <footer class="fs-foot">
          <button type="button" class="fs-btn" :disabled="busy" @click="dismissToday">Adiar hoje</button>
          <button type="button" class="fs-btn fs-btn--primary" :disabled="busy" @click="applyNow">
            {{ busy ? 'Aplicando…' : '✨ Aplicar Recomeço' }}
          </button>
        </footer>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { offerRestore } from '~/composables/useTaskArchive';
import { getUserId } from '~/composables/utils/userId';
import { useTaskStore } from '~/stores/task';

export interface FreshStartStatusResponse {
  dayKey: string;
  detected: boolean;
  milestoneType: string | null;
  milestoneLabel: string | null;
  staleTasks: Array<{ id: string; name: string; status: string; late: boolean; postponeCount: number }>;
  focusCandidates: Array<{ id: string; name: string; status: string; priority: number }>;
}

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: []; applied: []; dismissed: [] }>();

const { get, post } = useApiFetch();
const loading = ref(false);
const busy = ref(false);
const status = ref<FreshStartStatusResponse | null>(null);
const archiveIds = ref<string[]>([]);
const focusIds = ref<string[]>([]);
const enableGentleLoop = ref(true);

async function loadStatus() {
  loading.value = true;
  try {
    const tz = new Date().getTimezoneOffset();
    const res = await get<FreshStartStatusResponse>(
      `/cognitive/${getUserId()}/fresh-start/status?tzOffsetMinutes=${tz}`,
    );
    status.value = res ?? null;
    archiveIds.value = (res?.staleTasks ?? []).map((t) => t.id);
    focusIds.value = (res?.focusCandidates ?? []).slice(0, 2).map((t) => t.id);
  } catch {
    status.value = null;
  } finally {
    loading.value = false;
  }
}

async function dismissToday() {
  busy.value = true;
  try {
    await post(`/cognitive/${getUserId()}/fresh-start/dismiss`, {
      tzOffsetMinutes: new Date().getTimezoneOffset(),
      milestoneType: status.value?.milestoneType ?? 'manual',
    });
    emit('dismissed');
    emit('close');
  } catch {
    // Sem rede / testes
  } finally {
    busy.value = false;
  }
}

async function applyNow() {
  busy.value = true;
  // o que fica em foco não é arquivado, mesmo marcado nas duas listas
  const focus = focusIds.value.slice(0, 3);
  const archived = archiveIds.value.filter((id) => !focus.includes(id));
  try {
    await post(`/cognitive/${getUserId()}/fresh-start/apply`, {
      archiveTaskIds: archiveIds.value,
      focusTaskIds: focus,
      enableGentleLoop: enableGentleLoop.value,
      milestoneType: status.value?.milestoneType ?? 'manual',
      tzOffsetMinutes: new Date().getTimezoneOffset(),
    });
    try {
      await useTaskStore().loadTasks(true);
    } catch {
      // Ignora em testes
    }
    if (archived.length) {
      offerRestore(
        archived.length === 1
          ? '1 tarefa foi para “Um dia”.'
          : `${archived.length} tarefas foram para “Um dia”.`,
        archived,
      );
    }
    emit('applied');
    emit('close');
  } catch {
    // Sem rede / testes
  } finally {
    busy.value = false;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) void loadStatus();
  },
  { immediate: true },
);
</script>

<style scoped src="./FreshStartModal.css"></style>
