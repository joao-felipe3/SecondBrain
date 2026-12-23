<template>
  <!-- só aparece o que já funciona: sem fonte pronta, a seção some -->
  <div v-if="ready.length" class="progress-sources">
    <h3 class="cfg-heading">Progresso automático</h3>
    <p class="cfg-hint">
      O app percebe o trabalho nos lugares vinculados a cada tarefa e pergunta no “Encerrar o dia”.
    </p>
    <v-checkbox
      v-for="source in ready"
      :key="source.id"
      :model-value="sources[source.id] === true"
      :label="source.name"
      :hint="source.collects"
      persistent-hint
      :color="accent"
      @update:model-value="sources = { ...sources, [source.id]: $event === true }"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useApi } from '~/composables/api/useApi';
import type { ProgressSourcesMap } from '~/composables/useSettings';

const props = defineProps<{ accent: string; active: boolean }>();
const sources = defineModel<ProgressSourcesMap>('sources', { required: true });

const catalog = ref<
  Array<{ id: keyof ProgressSourcesMap; name: string; collects: string; ready: boolean }>
>([]);
const ready = computed(() => catalog.value.filter((source) => source.ready));

watch(
  () => props.active,
  async (active) => {
    if (!active || catalog.value.length) return;
    const { data } = await useApi('/progress/sources').get();
    if (Array.isArray(data)) catalog.value = data;
  },
  { immediate: true },
);
</script>

<style scoped>
.progress-sources {
  margin-top: 1.5rem;
}
.cfg-heading {
  margin: 0 0 0.3rem;
  font-size: 1.05rem;
}
.cfg-hint {
  margin: 0 0 0.4rem;
  color: var(--ink-soft);
  font-size: 0.85rem;
}
</style>
