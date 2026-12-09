<template>
  <div v-if="open" class="maker-overlay" role="dialog" aria-label="Esfriamento do Bloco Maker">
    <div class="maker-card">
      <header class="maker-head">
        <h3>Esfriamento ({{ remaining }} s)</h3>
      </header>
      <p class="maker-note">
        Descarregue o estado mental antes de sair do bloco. O tempo é apenas sugestão.
      </p>

      <label class="maker-field">
        <span>O que avançou?</span>
        <input v-model="progress" type="text" maxlength="280" placeholder="Progresso principal" />
      </label>

      <label class="maker-field">
        <span>Qual é o próximo passo ao retomar?</span>
        <input v-model="nextStep" type="text" maxlength="280" placeholder="Próximo passo concreto" />
      </label>

      <label class="maker-field">
        <span>Algum impedimento?</span>
        <input v-model="blocker" type="text" maxlength="280" placeholder="Opcional" />
      </label>

      <label class="maker-field">
        <span>Descarregar intrusões (uma por linha)</span>
        <textarea
          v-model="intrusionsText"
          rows="2"
          placeholder="Coisas que passaram pela cabeça"
        />
      </label>

      <div class="maker-actions">
        <button type="button" class="pw-btn" @click="emit('submit', null)">Pular esfriamento</button>
        <button type="button" class="pw-btn pw-btn--main" @click="onSubmit">
          Concluir bloco
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { MakerDebrief } from '~/composables/utils/pomodoroMachine';

defineProps<{
  open: boolean;
  remaining: number;
}>();

const emit = defineEmits<{
  submit: [debrief: MakerDebrief | null];
}>();

const progress = ref('');
const nextStep = ref('');
const blocker = ref('');
const intrusionsText = ref('');

function onSubmit() {
  const intrusions = intrusionsText.value
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

  const debrief: MakerDebrief = {
    ...(progress.value.trim() ? { progress: progress.value.trim() } : {}),
    ...(nextStep.value.trim() ? { nextStep: nextStep.value.trim() } : {}),
    ...(blocker.value.trim() ? { blocker: blocker.value.trim() } : {}),
    ...(intrusions.length ? { intrusions } : {}),
  };
  emit('submit', Object.keys(debrief).length ? debrief : null);
  progress.value = '';
  nextStep.value = '';
  blocker.value = '';
  intrusionsText.value = '';
}
</script>

<style scoped>
.maker-overlay {
  position: fixed;
  inset: 0;
  z-index: 2600;
  background: rgba(10, 10, 14, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.maker-card {
  width: min(440px, 100%);
  background: #1e1b18;
  color: #f4efe6;
  border: 1px solid rgba(201, 162, 82, 0.45);
  border-radius: 12px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.maker-head h3 {
  margin: 0;
  font-size: 1rem;
}

.maker-note {
  margin: 0;
  font-size: 0.82rem;
  opacity: 0.85;
}

.maker-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.82rem;
}

.maker-field input,
.maker-field textarea {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(0, 0, 0, 0.25);
  color: inherit;
}

.maker-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
