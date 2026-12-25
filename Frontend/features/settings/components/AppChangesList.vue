<template>
  <details class="changes">
    <summary>O que o app mudou{{ changes.length ? ` (${changes.length})` : '' }}</summary>
    <p class="note">
      Mudanças que você aceitou ou que uma regra sua fez, dos últimos 90 dias. O que você mudou depois
      nunca é desfeito por aqui.
    </p>
    <p v-if="notice" class="note is-error" role="alert">{{ notice }}</p>
    <p v-else-if="loaded && !changes.length" class="note">Nada por enquanto.</p>
    <ul v-if="changes.length">
      <li v-for="change in changes" :key="change.id">
        <div>
          <p class="title">{{ change.title }}</p>
          <p class="note">{{ when(change.at) }} · {{ change.reason }}</p>
        </div>
        <span v-if="change.undone" class="note">Desfeita</span>
        <button v-else-if="change.canUndo" type="button" :disabled="busy" @click="undo(change)">
          Desfazer
        </button>
      </li>
    </ul>
  </details>
</template>

<script setup lang="ts">
// O registro do que o app mudou (Fase 16, item 7, ADR-033), no mesmo painel que diz por que ele sugere.
import { onMounted, ref } from 'vue';
import { useApi, type ApiResult } from '~/composables/api/useApi';
import { scheduleCharacterRefresh } from '~/composables/useCharacter';
import { cyclePlanVersion, loadCyclePlan } from '~/composables/useCyclePlan';
import { useWeekFit } from '~/composables/useWeekFit';
import { useTaskStore } from '~/stores/task';

interface AppChange {
  id: string;
  source: 'week-adjust' | 'auto-progress' | 'night-plan' | 'absence';
  title: string;
  reason: string;
  at: string;
  undone: boolean;
  canUndo: boolean;
}

const changes = ref<AppChange[]>([]);
const loaded = ref(false);
const busy = ref(false);
const notice = ref('');
const taskStore = useTaskStore();
const { done } = useWeekFit();

const when = (at: string) =>
  new Date(at).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

function take({ data, error }: ApiResult, failure: string): boolean {
  const ok = !error && Array.isArray(data);
  // 4xx traz o motivo em português; o resto é falta de servidor
  notice.value = ok ? '' : error?.status && error.status < 500 ? error.message : failure;
  if (ok) changes.value = data as AppChange[];
  return ok;
}

async function undo({ id, source }: AppChange) {
  if (busy.value) return;
  busy.value = true;
  const undone = take(
    await useApi(`/app-changes/${id}/undo`).post(),
    'Não foi possível desfazer agora.',
  );
  if (undone) {
    await taskStore.loadTasks(true);
    if (source === 'week-adjust') {
      // o "Desfazer" da aba Plano já não tem o que desfazer
      done.value = null;
      await loadCyclePlan();
      cyclePlanVersion.value += 1;
    } else if (source === 'auto-progress') scheduleCharacterRefresh(0);
  }
  busy.value = false;
}

onMounted(async () => {
  take(await useApi('/app-changes').get(), 'Não foi possível carregar agora.');
  loaded.value = true;
});
</script>

<style scoped>
.changes {
  margin: 0.8rem 0 0.2rem;
  border-bottom: 1px solid rgba(212, 165, 55, 0.22);
}

summary {
  min-height: 2.5rem;
  line-height: 2.5rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  color: #d4a537;
  cursor: pointer;
}

ul {
  margin: 0;
  padding: 0 0 0.6rem;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
  padding: 0.5rem 0;
  border-top: 1px solid rgba(212, 165, 55, 0.14);
}

li > div {
  min-width: 0;
  overflow-wrap: anywhere;
}

.title {
  margin: 0 0 0.15rem;
  font-weight: 600;
}

.note {
  flex: none;
  margin: 0;
  font-size: 0.85rem;
  line-height: 1.4;
  color: #cdb994;
}

.changes > .note {
  padding-bottom: 0.6rem;
}

.is-error {
  color: #ffb4a2;
}

button {
  flex: none;
  min-height: 2.5rem;
  padding: 0 0.4rem;
  border: 0;
  background: none;
  color: #f0e2c4;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

button:disabled {
  opacity: 0.6;
  cursor: default;
}

summary:focus-visible,
button:focus-visible {
  outline: 2px solid #d4a537;
  outline-offset: 2px;
}
</style>
