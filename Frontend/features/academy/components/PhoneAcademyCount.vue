<!-- Um número pequeno ajustado no dedo, sem abrir o teclado: questões, cartões, minutos. -->
<template>
  <div class="count" role="group" :aria-label="label">
    <span>{{ label }}</span>
    <button type="button" aria-label="Diminuir" :disabled="modelValue <= min" @click="set(-step)">
      −
    </button>
    <output>{{ modelValue }}{{ unit }}</output>
    <button type="button" aria-label="Aumentar" :disabled="modelValue >= max" @click="set(step)">
      +
    </button>
  </div>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: number;
    label: string;
    min: number;
    max: number;
    step?: number;
    unit?: string;
  }>(),
  { step: 1, unit: '' },
);
const emit = defineEmits<{ 'update:modelValue': [value: number] }>();

function set(delta: number) {
  emit('update:modelValue', Math.max(props.min, Math.min(props.max, props.modelValue + delta)));
}
</script>

<style scoped>
.count {
  display: flex;
  flex: 1;
  align-items: center;
  min-height: 46px;
  padding: 0 3px 0 12px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0aa;
  color: #3a2412;
  font-size: 0.83rem;
}

.count span {
  flex: 1;
}

.count button {
  width: 38px;
  min-height: 44px;
  color: #7a2416;
  font-size: 1.3rem;
}

.count button:disabled {
  opacity: 0.3;
}

.count output {
  min-width: 1.4em;
  font-size: 0.96rem;
  font-weight: 700;
  text-align: center;
}
</style>
