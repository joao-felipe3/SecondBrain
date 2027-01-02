<!-- Um número grande entre − e +: a carga e as repetições da série. Tocar no número deixa digitar. -->
<template>
  <div class="stepper" role="group" :aria-label="label">
    <button type="button" aria-label="Diminuir" :disabled="modelValue <= (min ?? 0)" @click="move(-1)">
      −
    </button>
    <label>
      <input
        :value="shown"
        type="text"
        inputmode="decimal"
        :aria-label="label"
        @focus="($event.target as HTMLInputElement).select()"
        @change="typed"
        @keydown.enter="($event.target as HTMLInputElement).blur()"
      />
      <small>{{ unit }}</small>
    </label>
    <button type="button" aria-label="Aumentar" :disabled="modelValue >= max" @click="move(1)">+</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { stepWeight } from '../phoneTraining';

const props = defineProps<{
  modelValue: number;
  label: string;
  unit: string;
  max: number;
  /** a carga anda como as anilhas e aceita meio quilo */
  weight?: boolean;
  /** quanto cada toque anda (5 minutos, meio quilômetro); sem ele, de 1 em 1 */
  step?: number;
  min?: number;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: number] }>();

const shown = computed(() => props.modelValue.toLocaleString('pt-BR', { useGrouping: false }));

const inRange = (value: number) => Math.max(props.min ?? 0, Math.min(props.max, value));

/** um número fora do passo (32 min) primeiro encosta no vizinho (35 ou 30) */
function jump(direction: 1 | -1): number {
  const by = props.step ?? 1;
  const at = props.modelValue / by;
  return (direction > 0 ? Math.floor(at + 1e-9) + 1 : Math.ceil(at - 1e-9) - 1) * by;
}

function move(direction: 1 | -1) {
  const next = props.weight ? stepWeight(props.modelValue, direction) : jump(direction);
  emit('update:modelValue', inRange(next));
}

function typed(event: Event) {
  const field = event.target as HTMLInputElement;
  const number = Number(field.value.trim().replace(',', '.'));
  if (field.value.trim() && Number.isFinite(number)) {
    const parts = props.weight ? 2 : (props.step ?? 1) < 1 ? 100 : 1;
    emit('update:modelValue', inRange(Math.round(number * parts) / parts));
  }
  // o que não virou número volta ao valor de antes
  field.value = shown.value;
}
</script>

<style scoped>
.stepper {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 44px;
  align-items: center;
  height: var(--stepper, 74px);
  border: 1.25px solid #a67e48;
  border-radius: 11px;
  background: #fffdf6;
  box-shadow: inset 0 2px 4px #46280a1f;
}

.stepper button {
  height: 100%;
  color: #9a2413;
  font: 600 1.5rem/1 var(--font-guild-body);
  text-align: center;
}

.stepper button:active {
  background: #f3e0b6;
}

.stepper button:disabled {
  opacity: 0.3;
}

.stepper label {
  display: grid;
  align-content: center;
  height: 100%;
  gap: 3px;
  text-align: center;
}

.stepper input {
  width: 100%;
  padding: 0;
  border: 0;
  outline: 0;
  background: none;
  color: #3a2412;
  text-align: center;
}

/* phone.css dá 16px e altura de dedo a todo campo de uma página do celular: aqui o dedo usa os botões */
html.is-phone [role='dialog'] .stepper input[type='text'] {
  min-height: 0;
  font: 400 1.75rem/1.1 var(--font-guild-title);
}

.stepper input:focus {
  border-radius: 6px;
  background: #f6e7c4;
}

.stepper small {
  color: #6d4c2c;
  font-size: 0.7rem;
}
</style>
