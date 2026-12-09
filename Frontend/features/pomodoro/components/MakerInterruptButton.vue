<template>
  <div class="maker-interrupt">
    <button type="button" class="pw-btn" @click="open = !open">Registrar interrupção</button>

    <div v-if="open" class="interrupt-form">
      <select v-model="reason" class="pw-input" aria-label="Motivo da interrupção">
        <option v-for="opt in INTERRUPTION_REASON_OPTIONS" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </option>
      </select>
      <input
        v-model="note"
        type="text"
        maxlength="140"
        class="pw-input"
        placeholder="Nota rápida (opcional)"
      />
      <button type="button" class="pw-btn pw-btn--main" @click="submit">Confirmar</button>
    </div>

    <div v-if="cooldownMinutes" class="cooldown-banner" role="status">
      <p>
        Interrupção registrada. Sugerimos {{ cooldownMinutes }} min de cooldown para recuperar o
        contexto (opcional).
      </p>
      <div class="cooldown-actions">
        <button type="button" class="pw-btn" @click="emit('stop')">Encerrar e descansar</button>
        <button type="button" class="pw-btn" @click="emit('dismiss')">Continuar no bloco</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import {
  INTERRUPTION_REASON_OPTIONS,
  type InterruptionReason,
} from '~/features/pomodoro/makerMode';

defineProps<{
  cooldownMinutes: number | null;
}>();

const emit = defineEmits<{
  interrupt: [reason: InterruptionReason, note?: string];
  dismiss: [];
  stop: [];
}>();

const open = ref(false);
const reason = ref<InterruptionReason>('notification');
const note = ref('');

function submit() {
  emit('interrupt', reason.value, note.value);
  note.value = '';
  open.value = false;
}
</script>

<style scoped>
.maker-interrupt {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.interrupt-form {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.cooldown-banner {
  border-radius: 8px;
  padding: 8px 10px;
  background: rgba(217, 119, 6, 0.16);
  border: 1px solid rgba(217, 119, 6, 0.45);
  font-size: 0.8rem;
}

.cooldown-banner p {
  margin: 0 0 6px;
}

.cooldown-actions {
  display: flex;
  gap: 6px;
}
</style>
