<!-- Em quantos dias a tarefa volta, na repetição "Dias depois de concluir". -->
<template>
  <label class="repeat-days">
    <span>Volta</span>
    <input
      class="rule-input"
      type="number"
      inputmode="numeric"
      min="1"
      :max="REPEAT_MAX_DAYS"
      aria-label="Dias até a tarefa voltar"
      :value="days"
      @change="change($event.target as HTMLInputElement)"
    />
    <span>{{ days === 1 ? 'dia' : 'dias' }} depois de concluir</span>
  </label>
</template>

<script setup lang="ts">
import { REPEAT_DEFAULT_DAYS, REPEAT_MAX_DAYS } from '~/composables/utils/repeat';

const days = defineModel<number>({ required: true });

function change(input: HTMLInputElement) {
  const typed = Math.round(Number(input.value)) || REPEAT_DEFAULT_DAYS;
  days.value = Math.min(REPEAT_MAX_DAYS, Math.max(1, typed));
  // o campo mostra o que valeu, mesmo quando o valor corrigido é o que já estava lá
  input.value = String(days.value);
}
</script>

<style scoped>
.repeat-days {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 8px 10px;
  border: 1.5px solid rgba(92, 58, 30, 0.3);
  border-radius: 9px;
  background: rgba(92, 58, 30, 0.07);
  color: #3e2207;
  font-family: 'Irish Grover', cursive;
  font-size: 0.85rem;
}

.rule-input {
  width: 4.6rem;
  min-width: 0;
  padding: 3px 7px;
  border: 1.5px solid rgba(92, 58, 30, 0.42);
  border-radius: 7px;
  background: rgba(253, 246, 226, 0.75);
  color: #3a1c08;
  font: inherit;
}

.rule-input:focus-visible {
  outline: 2px solid #6e3208;
  outline-offset: 2px;
}
</style>
