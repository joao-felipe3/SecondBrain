<template>
  <fieldset class="quest-picker">
    <legend>Aventura deste foco</legend>
    <label v-for="option in options" :key="option.value" :class="{ 'is-on': model === option.value }">
      <input v-model="model" type="radio" name="adventure-quest" :value="option.value" />
      <span>{{ option.label }}</span>
    </label>
  </fieldset>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { regionOf } from '~/features/adventure/composables/regions';
import { useAdventure, type QuestKind } from '~/features/adventure/composables/useAdventure';

const model = defineModel<QuestKind | ''>({ required: true });

const { view } = useAdventure();
const options = computed<Array<{ value: QuestKind | ''; label: string }>>(() => [
  { value: '', label: 'Nenhuma' },
  { value: 'gather', label: regionOf(view.value?.region).gather.option },
  { value: 'hunt', label: 'Caçar' },
]);
</script>

<style scoped>
.quest-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 0 0 0.5rem;
  padding: 0;
  border: 0;
}
.quest-picker legend {
  margin-bottom: 0.25rem;
  font-size: 0.8rem;
}
.quest-picker label {
  padding: 0.25rem 0.6rem;
  border: 1px solid rgba(120, 82, 40, 0.5);
  border-radius: 999px;
  font-size: 0.8rem;
  cursor: pointer;
}
.quest-picker label.is-on {
  color: #f6e7c4;
  background: #5a3a1c;
}
.quest-picker input {
  position: absolute;
  opacity: 0;
}
.quest-picker label:focus-within {
  outline: 2px solid #d5a65e;
}
</style>
