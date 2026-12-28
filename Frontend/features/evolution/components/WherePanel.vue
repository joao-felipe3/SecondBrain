<!-- "Para onde foi meu tempo?": por projeto ou por tipo de trabalho. -->
<template>
  <EvolutionPanel
    title="Para onde foi meu tempo?"
    :state="state"
    :finding="whereFinding(rows)"
    :unknown="view && !rows.length ? 'Não há tempo registrado neste período.' : ''"
    @retry="emit('retry')"
  >
    <EvolutionSwitch v-model="by" class="switch" label="Agrupar por" :options="GROUPS" />
    <SwordBars :rows="rows" />
    <p v-if="by === 'type' && rows.some((row) => row.key === 'none')" class="hint">
      Para diminuir o “Sem tipo”, escolha o tipo na edição do projeto ou da tarefa.
    </p>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import EvolutionSwitch from '~/features/evolution/components/EvolutionSwitch.vue';
import SwordBars from '~/features/evolution/components/SwordBars.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';
import {
  projectRows,
  typeRows,
  whereFinding,
  type EvolutionTimeView,
} from '~/features/evolution/utils/evolution';

const props = defineProps<{ view: EvolutionTimeView | null; state: LoadState }>();
const emit = defineEmits<{ retry: [] }>();

const GROUPS = [
  { value: 'project', label: 'Por projeto' },
  { value: 'type', label: 'Por tipo' },
] as const;
const by = ref<'project' | 'type'>('project');
const rows = computed(() => {
  if (!props.view) return [];
  return by.value === 'project' ? projectRows(props.view) : typeRows(props.view);
});
</script>

<style scoped>
.switch {
  margin-bottom: 14px;
}

.hint {
  margin-top: 14px;
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
}
</style>
