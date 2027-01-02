<!-- "Estou mantendo meus hábitos?": todos lado a lado, com as últimas quatro semanas. Os que estão caindo, no topo. -->
<template>
  <EvolutionPanel
    title="Estou mantendo meus hábitos?"
    :state="state"
    :unknown="rows.length ? undefined : 'Você ainda não tem hábito ativo.'"
    @retry="load"
  >
    <ul class="habits">
      <li v-for="row in rows" :key="row.id">
        <component
          :is="row.taskId ? NuxtLink : 'div'"
          class="habit"
          :to="row.taskId ? { path: '/tasks', query: { taskId: row.taskId } } : undefined"
        >
          <span class="name">{{ row.name }}</span>
          <span class="streak">{{ row.streak }}</span>
          <span class="days" aria-hidden="true">
            <i v-for="cell in row.cells" :key="cell.day" :class="`is-${cell.status}`" />
          </span>
          <span class="summary">{{ row.summary }}</span>
        </component>
      </li>
    </ul>
    <p class="legend">
      <span>Cada quadrado é um dia, até hoje:</span>
      <span><i class="is-done" /> feito</span>
      <span><i class="is-skipped" /> pulado</span>
      <span><i class="is-missed" /> não feito</span>
    </p>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, resolveComponent } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';
import { habitRows } from '~/features/evolution/utils/habits';
import { useTaskStore } from '~/stores/task';

const NuxtLink = resolveComponent('NuxtLink');
const taskStore = useTaskStore();
const state = ref<LoadState>('loading');
const today = ref(todayKey());
const rows = computed(() => habitRows(taskStore.habitsDashboard?.habits ?? [], today.value));

/** Sem o filtro de projeto que o mural possa ter deixado: aqui são todos. */
async function load() {
  state.value = 'loading';
  today.value = todayKey();
  state.value = (await taskStore.loadHabitsDashboard()) ? 'ready' : 'failed';
}
onMounted(load);
</script>

<style scoped>
.habits {
  margin: 0;
  padding: 0;
  list-style: none;
}

.habit {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 12px;
  min-height: 44px;
  padding: 10px 0;
  border-top: 1px solid var(--evo-line, rgba(255, 233, 184, 0.18));
  color: inherit;
  text-decoration: none;
}

.name {
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--evo-value, #f6e3b8);
  font-weight: 600;
}

.streak,
.summary,
.legend {
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
}

.days {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(28, 1fr);
  gap: 2px;
}

.summary {
  grid-column: 1 / -1;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  margin-top: 10px;
}

/* feito cheio, pulado pela metade, não feito riscado: não depende só da cor */
i {
  aspect-ratio: 1;
  border-radius: 2px;
  background: var(--evo-empty, #3d363b);
}

.legend i {
  display: inline-block;
  width: 10px;
  margin-right: 2px;
}

i.is-done {
  background: var(--evo-good, #8fbf5a);
}

i.is-skipped {
  background: linear-gradient(135deg, var(--evo-muted, #c9bfb6) 50%, var(--evo-empty, #3d363b) 50%);
}

i.is-missed {
  background: linear-gradient(45deg, #0000 40%, #fff3 40% 60%, #0000 60%), var(--evo-accent, #d5603c);
}

i.is-pending {
  box-shadow: inset 0 0 0 1.5px var(--evo-value, #f6e3b8);
}
</style>
