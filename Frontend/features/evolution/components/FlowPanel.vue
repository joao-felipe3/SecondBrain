<!-- "Que tarefas estão fora da medida?": as difíceis demais agora e as fáceis demais, com uma saída para cada. -->
<template>
  <EvolutionPanel
    v-if="isOn('task-flow')"
    title="Que tarefas estão fora da medida?"
    :state="state"
    :finding="view && !items.length ? 'Nenhuma tarefa está difícil nem fácil demais agora.' : ''"
    @retry="load"
  >
    <ul>
      <li v-for="item in items" :key="item.taskId" class="card">
        <strong>{{ item.icon }} {{ item.name }}</strong>
        <span class="hint">{{ item.reason }}</span>
        <span>{{ item.suggestion }}</span>
      </li>
    </ul>
    <WhyLink id="task-flow" />
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useApi } from '~/composables/api/useApi';
import { useSuggestions } from '~/composables/useSuggestions';
import { getUserId } from '~/composables/utils/userId';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';

interface FlowItem {
  taskId: string;
  name: string;
  reason: string;
  suggestion: string;
}

/** Quantas de cada lado: é um lembrete, não uma lista de pendências. */
const SHOWN = 4;

const { isOn } = useSuggestions();
const view = ref<{ anxious: FlowItem[]; bored: FlowItem[] } | null>(null);
const state = ref<LoadState>('loading');
const items = computed(() => [
  ...(view.value?.anxious ?? []).slice(0, SHOWN).map((item) => ({ ...item, icon: '⚡' })),
  ...(view.value?.bored ?? []).slice(0, SHOWN).map((item) => ({ ...item, icon: '📦' })),
]);

async function load() {
  state.value = 'loading';
  const { data, error } = await useApi(`/tasks/${getUserId()}/flow-hints`).get<{
    anxious: FlowItem[];
    bored: FlowItem[];
  }>();
  const ok = !error && Array.isArray(data?.anxious) && Array.isArray(data?.bored);
  view.value = ok ? data : null;
  state.value = ok ? 'ready' : 'failed';
}

onMounted(load);
</script>

<style scoped src="../../mirror/components/mirrorPanel.css"></style>
<style scoped>
ul {
  margin-top: 0.4rem;
}
</style>
