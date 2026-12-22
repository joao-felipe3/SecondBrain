<template>
  <!-- na placa do mural, no lugar do livro-caixa, enquanto há filtro ligado: diz por que faltam contratos no quadro -->
  <span class="filter-summary" role="status">
    <span class="summary-text" :title="text">Mostrando: {{ text }}</span>
    <button
      type="button"
      class="summary-clear"
      title="Limpar filtros"
      aria-label="Limpar filtros"
      @click="$emit('clear')"
    >
      ✕
    </button>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ labels: string[] }>();
defineEmits<{ clear: [] }>();
const text = computed(() => props.labels.join(' · '));
</script>

<style scoped>
.filter-summary {
  display: inline-flex;
  align-items: center;
  gap: 0.45em;
}

/* nome de projeto ou busca longos não alargam a placa (o texto inteiro fica no título) */
.summary-text {
  max-width: 27em;
  overflow: hidden;
  text-overflow: ellipsis;
}

.summary-clear {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 1.7em;
  height: 1.7em;
  border: 0;
  border-radius: 50%;
  background: hsl(4, 58%, 34%);
  color: hsl(38, 65%, 92%);
  font-size: 0.85em;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
}

.summary-clear:hover {
  background: hsl(4, 62%, 42%);
}

.summary-clear:focus-visible {
  outline: 2px solid hsl(22, 45%, 14%);
  outline-offset: 2px;
}
</style>
