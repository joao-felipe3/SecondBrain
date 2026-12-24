<template>
  <v-select
    :label="computedLabel"
    v-model="localValue"
    :items="items"
    variant="solo-filled"
    class="custom-input"
    density="comfortable"
    :rules="validationRules"
    :menu-props="{ contentClass: 'guild-select-menu' }"
  />
</template>

<script setup>
import { ref, watch, computed } from 'vue';

const props = defineProps({
  modelValue: [String, Number, null],
  label: { type: String, default: 'Escolha uma opção' },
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

<style>
.guild-select-menu .v-list {
  background: linear-gradient(180deg, #f5e6c4 0%, #e4cb98 100%) !important;
  border: 2px solid #6b411c !important;
  border-radius: 10px !important;
  box-shadow:
    inset 0 0 12px rgba(107, 65, 28, 0.22),
    0 12px 28px rgba(0, 0, 0, 0.5) !important;
  padding: 4px !important;
  font-family: 'Irish Grover', cursive !important;
}

.guild-select-menu .v-list-item {
  border-radius: 6px !important;
  color: #2e1606 !important;
  min-height: 38px !important;
}

.guild-select-menu .v-list-item:hover {
  background: rgba(122, 66, 20, 0.14) !important;
}

.guild-select-menu .v-list-item--active,
.guild-select-menu .v-list-item--active:hover {
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%) !important;
  color: #fdf2d8 !important;
}

.guild-select-menu .v-list-item-title {
  font-family: 'Irish Grover', cursive !important;
  font-size: 0.92rem !important;
}
</style>
