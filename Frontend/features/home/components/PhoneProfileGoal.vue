<!-- O objetivo da alimentação e uma nota sobre ele. -->
<template>
  <PhoneAcademyBottom title="Objetivo" close-text="" @close="$emit('close')">
    <div class="goals" role="group" aria-label="Objetivo">
      <button
        v-for="(label, id) in GOAL_LABELS"
        :key="id"
        type="button"
        :aria-pressed="goal === id"
        @click="goal = id"
      >
        {{ label }}
      </button>
    </div>
    <label class="lf-field">
      Nota
      <textarea
        v-model="note"
        class="lf-input"
        maxlength="240"
        placeholder="Ex.: chegar ao fim do dia sem cansaço"
      />
    </label>
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <div class="lf-row">
      <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
      <button type="button" class="lf-go" :disabled="busy" @click="submit">Guardar</button>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { GOAL_LABELS, type HealthProfile } from '../kitchen.types';

const props = defineProps<{
  profile: HealthProfile;
  busy: boolean;
  error: string | null;
  save: (change: Partial<HealthProfile>) => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();

const goal = ref(props.profile.goal);
const note = ref(props.profile.goalNote);
async function submit() {
  if (await props.save({ goal: goal.value, goalNote: note.value.trim() })) emit('close');
}
</script>

<style scoped>
.goals {
  display: grid;
  gap: 6px;
}

.goals button {
  min-height: 44px;
  padding: 0 13px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0;
  color: #6b3a12;
  font: 600 0.84rem var(--font-guild-body);
  text-align: left;
}

.goals [aria-pressed='true'] {
  border-color: #e5b65c;
  background: linear-gradient(#9a3524, #6d2014);
  color: #fdeec6;
}

textarea.lf-input {
  min-height: 62px;
}
</style>
