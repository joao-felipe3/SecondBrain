<!-- Os botões de virar a página de uma folha (`useColumnPages`). Com uma página só, não aparece. -->
<template>
  <div v-if="count > 1" class="pager" role="group" aria-label="Páginas">
    <button type="button" aria-label="Página anterior" :disabled="!page" @click="emit('turn', -1)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4L7 12L15 20" /></svg>
    </button>
    <span role="status" :aria-label="`Página ${page + 1} de ${count}`">
      {{ page + 1 }} de {{ count }}
    </span>
    <button
      type="button"
      aria-label="Próxima página"
      :disabled="page === count - 1"
      @click="emit('turn', 1)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4L17 12L9 20" /></svg>
    </button>
  </div>
</template>

<script setup lang="ts">
defineProps<{ page: number; count: number }>();
const emit = defineEmits<{ turn: [by: number] }>();
</script>

<style scoped>
.pager {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  align-self: center;
  font-size: 0.85rem;
  white-space: nowrap;
  color: var(--ink-soft);
}

.pager button {
  display: grid;
  place-items: center;
  width: 1.9rem;
  height: 1.9rem;
  padding: 0;
  color: var(--ink);
  background: var(--slip);
  border: 1px solid rgba(92, 58, 30, 0.5);
  border-radius: 50%;
  cursor: pointer;
}

.pager button:hover:enabled {
  background: hsl(45, 90%, 88%);
}

.pager button:disabled {
  opacity: 0.4;
  cursor: default;
}

.pager button:focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: 2px;
}

.pager svg {
  width: 0.9rem;
  fill: none;
  stroke: currentcolor;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
