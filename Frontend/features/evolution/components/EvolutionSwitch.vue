<!-- Botões lado a lado em que um vale por vez (período, agrupamento). -->
<template>
  <span class="evo-switch" :class="{ 'is-title': title }" role="group" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="option.value === modelValue"
      @click="emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </span>
</template>

<script setup lang="ts" generic="T extends string | number">
defineProps<{
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  modelValue: T;
  /** com a letra dos títulos: as abas da tela */
  title?: boolean;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: T] }>();
</script>

<style scoped>
.evo-switch {
  display: inline-flex;
  overflow: hidden;
  border: 1px solid #8a7a62;
  border-radius: 10px;
  background: #1d1714;
  color: #f3e6cc;
}

.evo-switch button {
  min-height: 44px;
  padding: 0 14px;
  font: 400 0.94rem var(--font-guild-body);
  white-space: nowrap;
}

.is-title button {
  padding: 0 20px;
  font: 400 1.25rem var(--font-guild-title);
}

.evo-switch button[aria-pressed='true'] {
  background: #e8d2a2;
  color: #2a1a0e;
  font-weight: 600;
}

.evo-switch button:focus-visible {
  outline: 3px solid #ffe19a;
  outline-offset: -3px;
}
</style>
