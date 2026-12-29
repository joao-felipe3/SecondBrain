<!-- Uma linha que se abre: fechada, o nome e o resumo; aberta, o que dá para mudar. -->
<template>
  <li class="source-row" :class="{ 'is-off': off }">
    <div class="row-head">
      <VigilIcon v-if="icon" :name="icon" class="medal" />
      <slot name="check"><span class="no-check" aria-hidden="true"></span></slot>
      <button type="button" class="row-toggle" :aria-expanded="open" @click="emit('toggle')">
        <span class="row-text">
          <strong>{{ title }}</strong>
          <small v-if="!open && !tags?.length">{{ summary }}</small>
          <small v-else-if="!open" class="tags">
            <i v-for="tag in tags!.slice(0, TAGS)" :key="tag">{{ tag }}</i>
            <i v-if="tags!.length > TAGS" class="more">+{{ tags!.length - TAGS }}</i>
          </small>
        </span>
        <slot name="aside"></slot>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9L12 16L19 9" /></svg>
      </button>
    </div>
    <div v-if="open" class="row-body"><slot></slot></div>
  </li>
</template>

<script setup lang="ts">
import VigilIcon, { type VigilIconName } from '~/features/monitoring/components/VigilIcon.vue';

/** Quantas etiquetas cabem numa linha do celular; o resto vira "+N". */
const TAGS = 2;

/** `icon` e `tags` são do celular: o medalhão à esquerda e os nomes curtos no lugar do resumo corrido. */
defineProps<{
  title: string;
  summary: string;
  open: boolean;
  off?: boolean;
  icon?: VigilIconName;
  tags?: string[];
}>();
const emit = defineEmits<{ toggle: [] }>();
</script>

<style scoped>
.source-row {
  break-inside: avoid;
}

.row-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

/* a linha sem caixa de marcar fica na mesma coluna das outras */
.no-check {
  flex: none;
  width: 1.05rem;
}

html.is-phone .no-check {
  width: 1.4rem;
}

.row-toggle {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 1rem;
  min-width: 0;
  min-height: 3.4rem;
  padding: 0.4rem 0.5rem;
  font: inherit;
  text-align: left;
  color: var(--ink);
  background: none;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}

.row-toggle:hover {
  background: var(--slip);
}

.row-toggle:focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: -2px;
}

.row-text {
  flex: 1;
  min-width: 0;
}

.row-text strong {
  display: block;
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.3;
}

.row-text small {
  display: block;
  overflow: hidden;
  font-size: 0.82rem;
  color: var(--ink-soft);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.is-off .row-text {
  opacity: 0.65;
}

.row-toggle svg {
  flex: none;
  width: 0.95rem;
  fill: none;
  stroke: var(--ink-soft);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.row-toggle[aria-expanded='true'] svg {
  rotate: 180deg;
}

.row-body {
  padding: 0.1rem 0.5rem 0.9rem;
}

.row-body > :deep(* + *) {
  margin-top: 0.7rem;
}
</style>
