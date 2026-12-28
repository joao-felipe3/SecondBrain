<!-- "Meus projetos estão andando?": os de prazo mais perto primeiro. -->
<template>
  <EvolutionPanel
    title="Meus projetos estão andando?"
    :state="state"
    :finding="finding"
    :unknown="view && !view.projects.length ? unknown : ''"
    @retry="emit('retry')"
  >
    <template v-if="view">
      <ProjectFlasks :projects="shown" />
      <button v-if="view.projects.length > FIRST" type="button" class="more" @click="all = !all">
        {{ all ? 'Mostrar menos' : `Ver os ${view.projects.length} projetos` }}
      </button>
      <p v-if="view.unmeasured.length" class="hint">Ainda sem horas previstas: {{ unmeasured }}.</p>
    </template>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import ProjectFlasks from '~/features/evolution/components/ProjectFlasks.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';
import type { EvolutionProjectsView } from '~/features/evolution/utils/evolution';

const props = defineProps<{ view: EvolutionProjectsView | null; state: LoadState }>();
const emit = defineEmits<{ retry: [] }>();

/** Quantos frascos aparecem de início: mais que isto deixa o painel muito mais alto que o do lado. */
const FIRST = 3;
const all = ref(false);
const shown = computed(() => {
  const projects = props.view?.projects ?? [];
  return all.value ? projects : projects.slice(0, FIRST);
});
const unmeasured = computed(() => props.view?.unmeasured.map(({ name }) => name).join(', ') ?? '');
const finding = computed(() =>
  shown.value.some(({ planned }) => planned !== null)
    ? 'A seta dourada marca até onde o plano esperava que você tivesse enchido o frasco hoje.'
    : '',
);
const unknown = computed(() =>
  unmeasured.value
    ? `Nenhum projeto aberto tem horas previstas ainda: ${unmeasured.value}.`
    : 'Os frascos aparecem quando houver um projeto aberto com horas previstas.',
);
</script>

<style scoped>
.more {
  min-height: 44px;
  margin-top: 8px;
  color: var(--evo-accent, #ffe19a);
  text-decoration: underline;
}

.more:focus-visible {
  outline: 3px solid var(--evo-accent, #ffe19a);
}

.hint {
  margin-top: 14px;
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
}
</style>
