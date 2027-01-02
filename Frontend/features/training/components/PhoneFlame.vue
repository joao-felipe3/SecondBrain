<!-- Uma chama: quanto mais forte a zona do cardio, mais alta ela é. Apagada, fica cor de pergaminho. -->
<template>
  <svg class="flame" viewBox="0 0 30 40" :style="{ height: `${size}px` }" aria-hidden="true">
    <path
      d="M15 2C17 10 27 15 27 26A12 12 0 0 1 3 26C3 20 7 17 8 11C11 13 12 15 12 17C15 13 16 8 15 2z"
      :fill="out ? '#cdb080' : '#e2541f'"
      :stroke="out ? '#a88a58' : '#8d1f0d'"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <path
      d="M15 18C17 23 21 25 21 30A6 6 0 0 1 9 30C9 26 13 24 15 18z"
      :fill="out ? '#ead3a0' : '#ffce55'"
    />
  </svg>
</template>

<script setup lang="ts">
defineProps<{ size: number; out?: boolean }>();
</script>

<style scoped>
.flame {
  flex: none;
  aspect-ratio: 3 / 4;
}
</style>
