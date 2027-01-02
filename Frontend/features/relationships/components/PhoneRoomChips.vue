<!-- Escolhas que quebram a linha: uma só ou, com uma lista em `model-value`, várias. -->
<template>
  <div class="rp-chips" role="group" :aria-label="label">
    <button
      v-for="item in options"
      :key="item.id"
      type="button"
      :aria-pressed="Array.isArray(modelValue) ? modelValue.includes(item.id) : modelValue === item.id"
      @click="$emit('pick', item.id)"
    >
      {{ item.label }}
    </button>
    <slot />
  </div>
</template>

<script setup lang="ts" generic="T extends string">
import type { Choice } from '../phoneRoomPlaces';

defineProps<{ modelValue: T | T[] | null; options: ReadonlyArray<Choice<T>>; label: string }>();
defineEmits<{ pick: [value: T] }>();
</script>
