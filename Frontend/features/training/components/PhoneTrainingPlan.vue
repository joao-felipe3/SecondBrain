<!-- Os primeiros exercícios de um treino, em uma ou duas linhas. -->
<template>
  <ul v-if="exercises.length" class="plan">
    <li v-for="(item, i) in exercises.slice(0, shown)" :key="i">{{ item.name }}</li>
    <li v-if="exercises.length > shown">mais {{ exercises.length - shown }}</li>
  </ul>
</template>

<script setup lang="ts">
import type { PlannedExercise } from '../training.types';

withDefaults(defineProps<{ exercises: readonly PlannedExercise[]; shown?: number }>(), { shown: 3 });
</script>

<style scoped>
.plan {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 13px;
  color: #4b3018;
  font-size: 0.77rem;
  line-height: 1.5;
}

.plan li::before {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 7px;
  transform: rotate(45deg) translateY(-1px);
  background: #b5301c;
  box-shadow: 0 0 0 1px #c99748;
}
</style>
