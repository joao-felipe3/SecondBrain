<template>
  <button type="button" class="why-link" @click.stop="openWhy(id, detail)">{{ text }}</button>
</template>

<script setup lang="ts">
import { openWhy } from '~/composables/useSuggestions';
import type { SuggestionId } from '~/composables/utils/suggestions';

withDefaults(defineProps<{ id: SuggestionId; detail?: string; text?: string }>(), {
  detail: '',
  text: 'Por que isto?',
});
</script>

<style scoped>
/* discreto: herda a cor do cartão em que está */
.why-link {
  padding: 0.25rem 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.75rem;
  font-weight: 400;
  text-decoration: underline;
  text-underline-offset: 2px;
  opacity: 0.8;
  cursor: pointer;
}

.why-link:hover,
.why-link:focus-visible {
  opacity: 1;
}

.why-link:focus-visible {
  outline: 2px solid currentcolor;
  outline-offset: 2px;
}

html.is-phone .why-link {
  min-height: 2.75rem;
}
</style>
