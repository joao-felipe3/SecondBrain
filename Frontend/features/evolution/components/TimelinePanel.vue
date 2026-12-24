<!-- A linha do tempo das vitórias e crônicas. Fica aqui até o Salão de Crônicas ter lugar para ela (ADR-038, etapa 2). -->
<template>
  <EvolutionPanel
    title="O que já ficou pronto?"
    :state="state"
    :finding="entries && !entries.length ? 'Conclua missões ou registre crônicas para ver aqui.' : ''"
    @retry="load"
  >
    <ul>
      <li v-for="entry in entries" :key="entry.id">
        <span class="hint">{{ shortDate(entry.occurredAt) }}</span>
        <span class="what">
          <strong>{{ entry.title }}</strong>
          <span class="hint">{{ entry.subtitle }}</span>
        </span>
      </li>
    </ul>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { getUserId } from '~/composables/utils/userId';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';

interface TimelineEntry {
  id: string;
  title: string;
  subtitle: string;
  occurredAt: string;
}

const entries = ref<TimelineEntry[] | null>(null);
const state = ref<LoadState>('loading');

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

async function load() {
  state.value = 'loading';
  const { data, error } = await useApi(`/chronicles/${getUserId()}/timeline`).get<{
    timeline: TimelineEntry[];
  }>();
  const ok = !error && Array.isArray(data?.timeline);
  entries.value = ok ? data!.timeline : null;
  state.value = ok ? 'ready' : 'failed';
}

onMounted(load);
</script>

<style scoped src="../../mirror/components/mirrorPanel.css"></style>
<style scoped>
ul {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 22px;
  margin-top: 0.4rem;
}

li {
  display: flex;
  gap: 1rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid #3a3238;
}

.what {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}

html.is-phone ul {
  grid-template-columns: minmax(0, 1fr);
}
</style>
