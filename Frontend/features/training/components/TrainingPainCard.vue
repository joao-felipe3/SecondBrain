<template>
  <div class="progress-section-card" data-section="pain">
    <h3>🩹 Registro seguro de dor ou desconforto (não diagnostica)</h3>
    <div
      v-if="lastPainGuidance"
      class="pain-guidance-box"
      :class="`is-${lastPainGuidance.level}`"
      role="alert"
    >
      <strong>🛡️ {{ lastPainGuidance.headline }}</strong>
      <p>{{ lastPainGuidance.recommendation }}</p>
      <p class="pain-disclaimer">{{ lastPainGuidance.disclaimer }}</p>
    </div>

    <form class="recipe-form" @submit.prevent="submitPain">
      <div class="editor-grid">
        <label>
          <span>Região</span>
          <select v-model="painForm.bodyArea" class="kitchen-select">
            <option v-for="(label, key) in PAIN_AREA_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
        <label>
          <span>Intensidade</span>
          <select v-model="painForm.severity" class="kitchen-select">
            <option v-for="(label, key) in PAIN_SEVERITY_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
        <label>
          <span>Sensação</span>
          <select v-model="painForm.sensation" class="kitchen-select">
            <option v-for="(label, key) in PAIN_SENSATION_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
        <label>
          <span>Exercício relacionado (opcional)</span>
          <input
            v-model="painForm.exerciseName"
            type="text"
            class="kitchen-input"
            placeholder="Ex.: Agachamento livre"
          />
        </label>
      </div>
      <div class="editor-footer">
        <button type="submit" class="kitchen-btn is-primary is-sm" :disabled="busy">
          Registrar desconforto
        </button>
      </div>
    </form>

    <ul v-if="painLogs.length > 0" class="evolution-list">
      <li v-for="p in painLogs" :key="p.id" class="evolution-row">
        <span>
          {{ formatShortDate(p.date) }} · <strong>{{ PAIN_AREA_LABELS[p.bodyArea] }}</strong> ({{
            PAIN_SEVERITY_LABELS[p.severity]
          }})
          <template v-if="p.exerciseName"> · {{ p.exerciseName }}</template>
        </span>
        <button
          type="button"
          class="kitchen-btn is-ghost is-xs"
          aria-label="Remover registro de dor"
          @click="emit('delete-pain', p.id)"
        >
          🗑️
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import {
  PAIN_AREA_LABELS,
  PAIN_SENSATION_LABELS,
  PAIN_SEVERITY_LABELS,
  type PainActionTaken,
  type PainBodyArea,
  type PainLogItem,
  type PainSafetyGuidance,
  type PainSensation,
  type PainSeverity,
} from '../training.types';

defineProps<{
  painLogs: PainLogItem[];
  lastPainGuidance: PainSafetyGuidance | null;
  busy: boolean;
}>();

const emit = defineEmits<{
  'report-pain': [
    payload: {
      bodyArea: PainBodyArea;
      exerciseName?: string | null;
      severity: PainSeverity;
      sensation: PainSensation;
      actionTaken: PainActionTaken;
      notes?: string;
    },
  ];
  'delete-pain': [id: string];
}>();

const painForm = reactive({
  bodyArea: 'knee' as PainBodyArea,
  severity: 'mild' as PainSeverity,
  sensation: 'joint_discomfort' as PainSensation,
  actionTaken: 'stopped_exercise' as PainActionTaken,
  exerciseName: '',
});

function submitPain() {
  emit('report-pain', {
    bodyArea: painForm.bodyArea,
    exerciseName: painForm.exerciseName.trim() || null,
    severity: painForm.severity,
    sensation: painForm.sensation,
    actionTaken: painForm.actionTaken,
  });
  painForm.exerciseName = '';
}
</script>
