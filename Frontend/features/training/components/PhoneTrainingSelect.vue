<!-- Uma escolha da lista do aparelho com o nome em cima e o valor embaixo. -->
<template>
  <label class="tp-select">
    <small>{{ label }}</small>
    <strong>{{ options.find((item) => item.id === modelValue)?.label ?? modelValue }}</strong>
    <span aria-hidden="true">▾</span>
    <select
      :value="modelValue"
      :aria-label="label"
      :disabled="disabled"
      @change="$emit('update:modelValue', ($event.target as HTMLSelectElement).value as T)"
    >
      <option v-for="item in options" :key="item.id" :value="item.id">{{ item.label }}</option>
    </select>
  </label>
</template>

<script setup lang="ts" generic="T extends string">
defineProps<{
  modelValue: T;
  options: ReadonlyArray<{ id: T; label: string }>;
  label: string;
  disabled?: boolean;
}>();
defineEmits<{ 'update:modelValue': [value: T] }>();
</script>

<style scoped>
.tp-select {
  position: relative;
  display: grid;
  align-content: center;
  box-sizing: border-box;
  min-width: 0;
  min-height: 48px;
  padding: 4px 24px 4px 11px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffdf6;
  color: #3a2412;
  font-size: 0.83rem;
  line-height: 1.3;
}

small {
  color: #6d4c2c;
  font-size: 0.69rem;
}

strong {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

span {
  position: absolute;
  right: 9px;
  bottom: 6px;
  color: #8a5f2c;
  font-size: 0.75rem;
}

select {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
}

.tp-select:focus-within {
  outline: 3px solid #b0451f;
}
</style>
