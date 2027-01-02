<!-- "Senti dor" no meio do treino: registra em poucos toques e mostra o cuidado e as trocas possíveis. -->
<template>
  <PhoneAcademyBottom
    :title="advice ? advice.headline : 'Senti dor'"
    :close-text="advice ? 'Fechar' : 'Cancelar'"
    @close="$emit('close')"
  >
    <template v-if="advice">
      <p class="lf-text">{{ advice.recommendation }}</p>
      <button
        v-for="name in advice.suggestedSubstitutes"
        :key="name"
        type="button"
        class="lf-plain"
        @click="$emit('swap', name)"
      >
        Trocar por {{ name }}
      </button>
      <p class="lf-small">{{ advice.disclaimer }}</p>
    </template>

    <form v-else class="pain-form" @submit.prevent="submit">
      <p class="lf-small">Em {{ exercise.name }}</p>
      <div class="pain-areas" role="group" aria-label="Onde doeu">
        <button
          v-for="(label, key) in PAIN_AREA_LABELS"
          :key="key"
          type="button"
          class="lf-plain"
          :aria-pressed="form.bodyArea === key"
          @click="form.bodyArea = key"
        >
          {{ key === 'other' ? 'Outra' : label }}
        </button>
      </div>
      <PhoneAcademySeg v-model="form.severity" :options="SEVERITIES" label="Quanto doeu" />
      <div class="lf-pick">
        <label>
          <span class="lf-small">Sensação</span>
          <strong>{{ PAIN_SENSATION_LABELS[form.sensation] }}</strong>
          <span aria-hidden="true">▾</span>
          <select v-model="form.sensation" aria-label="Sensação">
            <option v-for="(label, key) in PAIN_SENSATION_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
      </div>
      <div class="lf-pick">
        <label>
          <span class="lf-small">E então</span>
          <strong>{{ PAIN_ACTION_LABELS[form.actionTaken] }}</strong>
          <span aria-hidden="true">▾</span>
          <select v-model="form.actionTaken" aria-label="O que você fez">
            <option v-for="(label, key) in PAIN_ACTION_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
      </div>
      <p v-if="sent && !busy && error" class="lf-notice is-error" role="alert">{{ error }}</p>
      <button type="submit" class="lf-go" :disabled="busy || !form.bodyArea">
        {{ busy ? 'Registrando…' : 'Registrar' }}
      </button>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import {
  PAIN_ACTION_LABELS,
  PAIN_AREA_LABELS,
  PAIN_SENSATION_LABELS,
  type PainActionTaken,
  type PainBodyArea,
  type PainSafetyGuidance,
  type PainSensation,
  type PainSeverity,
  type WorkoutExerciseLog,
} from '../training.types';

export interface PainReport {
  bodyArea: PainBodyArea;
  exerciseId: string | null;
  exerciseName: string;
  severity: PainSeverity;
  sensation: PainSensation;
  actionTaken: PainActionTaken;
}

const props = defineProps<{
  exercise: WorkoutExerciseLog;
  guidance: PainSafetyGuidance | null;
  busy: boolean;
  error: string | null;
}>();
const emit = defineEmits<{ close: []; report: [report: PainReport]; swap: [name: string] }>();

const SEVERITIES = [
  { id: 'mild', label: 'Leve' },
  { id: 'moderate', label: 'Moderada' },
  { id: 'sharp', label: 'Forte' },
] as const;

const form = reactive({
  bodyArea: null as PainBodyArea | null,
  severity: 'moderate' as PainSeverity,
  sensation: 'joint_discomfort' as PainSensation,
  actionTaken: 'stopped_exercise' as PainActionTaken,
});

const sent = ref(false);
/** a orientação de um registro antigo não aparece antes de este ser enviado */
const advice = computed(() => (sent.value && !props.busy ? props.guidance : null));

function submit() {
  if (!form.bodyArea) return;
  sent.value = true;
  emit('report', {
    ...form,
    bodyArea: form.bodyArea,
    exerciseId: props.exercise.exerciseId,
    exerciseName: props.exercise.name,
  });
}
</script>

<style scoped>
.pain-form {
  display: grid;
  gap: 10px;
}

.pain-areas {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.pain-areas .lf-plain {
  min-height: 44px;
  padding: 0 4px;
  font-size: 0.82rem;
}

.pain-areas [aria-pressed='true'] {
  border-color: #e5b65c;
  background: linear-gradient(#9a3524, #6d2014);
  color: #fdeec6;
}
</style>
