<template>
  <div class="scale" role="group" :aria-label="label">
    <button
      v-for="(text, index) in QUALITY_LABELS"
      :key="text"
      type="button"
      class="step"
      :class="{ 'is-on': value === index + 1 }"
      :aria-pressed="value === index + 1"
      :aria-label="`${index + 1} de 5, ${text}`"
      :title="text"
      :disabled="disabled"
      @click="$emit('rate', value === index + 1 ? null : index + 1)"
    >
      {{ index + 1 }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { QUALITY_LABELS } from '~/features/journal/utils/journal';

/** A nota de 1 a 5 de uma sessão. Tocar de novo na nota atual a apaga. */
defineProps<{ value: number | null; label: string; disabled?: boolean }>();
defineEmits<{ (e: 'rate', quality: number | null): void }>();
</script>

<style scoped>
.scale {
  display: flex;
  gap: 4px;
}
.step {
  width: 2.1rem;
  height: 2.1rem;
  padding: 0;
  border: 1px solid rgba(106, 69, 32, 0.55);
  border-radius: 7px;
  background: rgba(255, 248, 228, 0.6);
  color: #35190a;
  font: inherit;
  font-family: 'Poppins', sans-serif; /* a fonte antiga desenha o 1 como um i */
  font-weight: 700;
  cursor: pointer;
}
.step:hover:not(:disabled) {
  background: #f3d27a;
}
.step.is-on {
  background: #6b2416;
  color: #f8e3b4;
}
.step:focus-visible {
  outline: 2px solid #6a4520;
  outline-offset: 1px;
}
</style>
