<!-- "Onde eu mais erro a previsão?": quanto cada assunto passa do previsto, e a correção para as próximas. -->
<template>
  <EvolutionPanel
    title="Onde eu mais erro a previsão?"
    :state="state"
    :unknown="
      view && !view.categories.length && !corrections.length
        ? `Com ${view.minSamples} tarefas feitas em sessões de foco na mesma etiqueta, a conta aparece.`
        : ''
    "
    @retry="load"
  >
    <template v-if="view">
      <ul>
        <li v-for="row in view.categories" :key="row.tag">
          <strong>#{{ row.tag }}</strong>
          <span class="hint">
            Previsto {{ row.avgEstimatedMinutes }} min · real {{ row.avgActualMinutes }} min ·
            {{ row.sampleSize }} tarefas
          </span>
          <button
            type="button"
            class="btn"
            :disabled="busy || isApplied(row)"
            :aria-label="`${isApplied(row) ? 'Aplicado' : 'Aplicar'} ${times(row.suggestedMultiplier)} em ${row.tag}`"
            @click="apply(row)"
          >
            {{ isApplied(row) ? '✓ Aplicado' : `Aplicar ${times(row.suggestedMultiplier)}` }}
          </button>
        </li>
      </ul>
      <p class="hint">Aplicar corrige as próximas previsões deste assunto.</p>
      <div v-if="corrections.length" class="actions">
        <span class="hint">Valendo agora: {{ corrections.join(', ') }}.</span>
        <button type="button" class="link" :disabled="busy" @click="reset">
          Zerar o que foi aprendido
        </button>
      </div>
      <p v-if="failed" class="hint" role="status">Não foi possível guardar agora.</p>
    </template>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useApi, type ApiResult } from '~/composables/api/useApi';
import { useSettings } from '~/composables/useSettings';
import { getUserId } from '~/composables/utils/userId';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';

interface Learned {
  tagMultipliers?: Record<string, number>;
}
interface BiasRow {
  tag: string;
  sampleSize: number;
  avgEstimatedMinutes: number;
  avgActualMinutes: number;
  suggestedMultiplier: number;
  appliedMultiplier: number | null;
}
interface BiasView {
  minSamples: number;
  categories: BiasRow[];
  learnedPreferences: Learned;
}

const { fetchSettings } = useSettings();
const view = ref<BiasView | null>(null);
const state = ref<LoadState>('loading');
const busy = ref(false);
const failed = ref(false);

const times = (value: number) => `×${String(value).replace('.', ',')}`;
const isApplied = (row: BiasRow) => row.appliedMultiplier === row.suggestedMultiplier;
/** Pode haver correção de um assunto que já saiu da lista. */
const corrections = computed(() =>
  Object.entries(view.value?.learnedPreferences?.tagMultipliers ?? {}).map(
    ([tag, value]) => `#${tag} ${times(value)}`,
  ),
);

async function load() {
  state.value = 'loading';
  const { data, error } = await useApi(`/tasks/${getUserId()}/estimation-bias`).get<BiasView>();
  const ok = !error && Array.isArray(data?.categories);
  view.value = ok ? data : null;
  state.value = ok ? 'ready' : 'failed';
}

async function send(request: Promise<ApiResult<Learned>>) {
  busy.value = true;
  const { data, error } = await request;
  busy.value = false;
  failed.value = !!error || !data;
  if (failed.value || !view.value) return;
  const applied = data!.tagMultipliers ?? {};
  view.value = {
    ...view.value,
    learnedPreferences: data!,
    categories: view.value.categories.map((row) => ({
      ...row,
      appliedMultiplier: applied[row.tag] ?? null,
    })),
  };
  // as previsões das outras telas leem as preferências
  void fetchSettings();
}
const apply = ({ tag, suggestedMultiplier }: BiasRow) =>
  send(
    useApi(`/tasks/${getUserId()}/learned-preferences/apply`).post({
      tag,
      multiplier: suggestedMultiplier,
    }),
  );
const reset = () => send(useApi(`/tasks/${getUserId()}/learned-preferences`).remove());

onMounted(load);
</script>

<style scoped src="../../mirror/components/mirrorPanel.css"></style>
<style scoped>
ul {
  gap: 0;
  margin-bottom: 0.8rem;
}

li {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 14px;
  align-items: center;
  padding: 0.7rem 0;
  border-bottom: 1px solid var(--evo-line, #3a3238);
}

li .btn {
  grid-row: 1 / span 2;
  grid-column: 2;
}
</style>
