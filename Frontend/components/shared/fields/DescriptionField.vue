<template>
  <v-textarea
    :label="label"
    v-model="localValue"
    variant="solo-filled"
    class="custom-input"
    density="compact"
    rows="2"
    max-rows="5"
    hide-details="auto"
    auto-grow
  />
</template>

<script setup>
import { ref, watch } from 'vue';

const props = defineProps({
  modelValue: String,
  label: {
    type: String,
    default: 'Descrição',
  },
});

const emit = defineEmits(['update:modelValue']);

const localValue = ref(props.modelValue);

watch(
  () => props.modelValue,
  (val) => {
    localValue.value = val;
  },
  { immediate: true },
);

watch(localValue, (val) => {
  emit('update:modelValue', val);
});
</script>
