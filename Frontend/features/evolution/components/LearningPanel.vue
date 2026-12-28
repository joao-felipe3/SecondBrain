<!-- "Ainda aprendendo": uma linha por gráfico que ainda não tem dados que bastem, com o que falta. -->
<template>
  <EvolutionPanel v-if="items.size" title="Ainda aprendendo" state="ready">
    <p class="lead">Cada gráfico aparece quando houver o bastante para não enganar.</p>
    <ul>
      <li v-for="[id, item] in items" :key="id">
        <strong>{{ item.title }}</strong>
        <span>{{ item.unknown }}</span>
        <template v-if="item.progress">
          <meter :value="item.progress.have" min="0" :max="item.progress.need">
            {{ item.progress.have }} de {{ item.progress.need }} {{ item.progress.label }}
          </meter>
          <small>{{ item.progress.have }} de {{ item.progress.need }} {{ item.progress.label }}</small>
        </template>
      </li>
    </ul>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import type { WaitingPanel } from '~/features/evolution/composables/useLearning';

defineProps<{ items: Map<string, WaitingPanel> }>();
</script>

<style scoped>
.lead {
  margin: 0 0 10px;
  text-align: center;
  font-size: 0.86rem;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 10px;
  padding: 11px 0;
  border-top: 1px solid var(--evo-line);
}

li strong,
li span {
  grid-column: 1 / -1;
}

li span,
li small {
  color: var(--evo-muted);
  font-size: 0.82rem;
}

meter {
  width: 100%;
  height: 8px;
  align-self: center;
  appearance: none;
  border: 0;
  border-radius: 9px;
  background: rgba(138, 100, 48, 0.2);
}

meter::-webkit-meter-bar {
  border: 0;
  border-radius: 9px;
  background: rgba(138, 100, 48, 0.2);
}

meter::-webkit-meter-optimum-value {
  border-radius: 9px;
  background: #8b2e1f;
}

meter::-moz-meter-bar {
  border-radius: 9px;
  background: #8b2e1f;
}
</style>
