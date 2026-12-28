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
      <slot name="icon" :value="option.value" />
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
  border: 1.25px solid rgba(196, 148, 72, 0.52);
  border-radius: 9px;
  background:
    linear-gradient(180deg, rgba(56, 30, 13, 0.82), rgba(26, 12, 5, 0.92)),
    url(/imagens/phone/plank.webp) center / 240px auto;
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 184, 0.16),
    0 2px 6px rgba(0, 0, 0, 0.36);
  color: #f3e6cc;
}

.evo-switch button {
  min-height: 44px;
  padding: 0 13px;
  font: 600 0.88rem var(--font-guild-body);
  white-space: nowrap;
  transition:
    background 0.14s ease,
    color 0.14s ease;
}

.is-title button {
  padding: 0 20px;
  font: 400 1.25rem var(--font-guild-title);
}

.evo-switch button[aria-pressed='true'] {
  background: linear-gradient(180deg, #f4e5c3 0%, #dfc48e 100%);
  box-shadow: inset 0 1px 0 rgba(255, 253, 244, 0.86);
  color: #2a1a0e;
  font-weight: 700;
}

.evo-switch button:focus-visible {
  outline: 3px solid #ffe19a;
  outline-offset: -3px;
}
</style>
