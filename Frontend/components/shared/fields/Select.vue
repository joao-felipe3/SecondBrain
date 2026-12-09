<template>
  <v-select
    :label="computedLabel"
    v-model="localValue"
    :items="items"
    variant="solo-filled"
    class="custom-input"
    density="comfortable"
    :rules="validationRules"
  />
</template>

<script setup>
import { ref, watch, computed } from 'vue';

const props = defineProps({
  modelValue: [String, Number, null],
  label: { type: String, default: 'Select an option' },
  items: { type: Array, required: true },
  required: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue']);

const localValue = ref(props.modelValue);

watch(
  () => props.modelValue,
  (val) => {
    localValue.value = val;
  },
);

watch(localValue, (val) => {
  emit('update:modelValue', val);
});

const validationRules = computed(() => {
  const rules = [];
  if (props.required) {
    rules.push((v) => !!v || 'Esse campo é obrigatório');
  }
  return rules;
});

const computedLabel = computed(() => {
  return props.required ? `${props.label} *` : props.label;
});
</script>
