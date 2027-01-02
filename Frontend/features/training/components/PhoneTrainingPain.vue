<!-- O diário de dor no celular: aponta no boneco onde dói, registra e recebe o cuidado. Sem diagnóstico. -->
<template>
  <PhoneAcademyPage
    title="Dor"
    :sub="sub"
    art="training-potions"
    back-label="Voltar ao Campo de Treino"
    @close="$emit('close')"
  >
    <h3 class="lf-heading">Onde dói?</h3>
    <PhoneTrainingDummy v-model="form.bodyArea" />
    <PhoneAcademySeg v-model="form.severity" :options="SEVERITIES" label="Quanto dói" />
    <div class="tp-pair">
      <PhoneTrainingSelect v-model="form.sensation" :options="SENSATIONS" label="Sensação" />
      <PhoneTrainingSelect v-model="exercise" :options="exerciseOptions" label="No exercício" />
      <PhoneTrainingSelect
        v-if="exercise"
        v-model="form.actionTaken"
        class="wide"
        :options="ACTIONS"
        label="E então"
      />
    </div>
    <p v-if="failed && !busy && error" class="lf-notice is-error" role="alert">{{ error }}</p>
    <div class="lf-row">
      <button
        type="button"
        class="lf-plain other"
        :aria-pressed="form.bodyArea === 'other'"
        @click="form.bodyArea = 'other'"
      >
        Outra região
      </button>
      <button type="button" class="lf-go" :disabled="busy || !form.bodyArea" @click="submit">
        Registrar
      </button>
    </div>

    <template v-if="painLogs.length">
      <h3 class="lf-heading">Registros</h3>
      <ul class="tp-rows">
        <li v-for="log in all ? painLogs : painLogs.slice(0, SHOWN)" :key="log.id" class="tp-row log">
          <span>
            <strong>{{ PAIN_AREA_LABELS[log.bodyArea] }}, {{ severityOf(log) }}</strong>
            <span class="lf-small">{{ details(log) }}</span>
          </span>
          <button
            type="button"
            class="tp-trash"
            :aria-label="`Apagar o registro de ${PAIN_AREA_LABELS[log.bodyArea]} de ${formatShortDate(log.date)}`"
            @click="drop(log)"
          >
            <Trash2 :size="17" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <button v-if="painLogs.length > SHOWN" type="button" class="more" @click="all = !all">
        {{ all ? 'Ver menos' : `Ver os ${painLogs.length} registros` }}
      </button>
    </template>
    <p class="lf-small care">É um diário de cuidado. Não substitui médico nem fisioterapeuta.</p>

    <PhoneAcademyBottom
      v-if="advice"
      :title="advice.headline"
      close-text="Entendi"
      @close="advice = null"
    >
      <p class="lf-text">{{ advice.recommendation }}</p>
      <template v-if="advice.suggestedSubstitutes.length">
        <p class="tp-label">No lugar dele, no próximo treino</p>
        <ul class="tp-tags">
          <li v-for="name in advice.suggestedSubstitutes" :key="name">{{ name }}</li>
        </ul>
      </template>
      <p class="lf-small">{{ advice.disclaimer }}</p>
    </PhoneAcademyBottom>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { Trash2 } from 'lucide-vue-next';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import { formatShortDate, shiftDateKey, todayDateKeyLocal } from '~/features/home/kitchen.types';
import type { Training } from '../composables/useTraining';
import type { TrainingGym } from '../composables/useTrainingSession';
import { plural } from '../phoneTrainingPages';
import {
  PAIN_ACTION_LABELS,
  PAIN_AREA_LABELS,
  type PainActionTaken,
  type PainBodyArea,
  type PainLogItem,
  type PainSafetyGuidance,
  type PainSensation,
  type PainSeverity,
} from '../training.types';
import PhoneTrainingDummy from './PhoneTrainingDummy.vue';
import PhoneTrainingSelect from './PhoneTrainingSelect.vue';
import './PhoneTrainingPages.css';

const props = defineProps<{ training: Training; gym: TrainingGym }>();
defineEmits<{ close: [] }>();
const { exercises } = props.training;
const { painLogs, busy, error, reportPain, deletePainLog } = props.gym;

const SHOWN = 3;
const SEVERITIES = [
  { id: 'mild', label: 'Leve' },
  { id: 'moderate', label: 'Moderada' },
  { id: 'sharp', label: 'Forte' },
] as const;
const SENSATIONS: Array<{ id: PainSensation; label: string }> = [
  { id: 'joint_discomfort', label: 'Na articulação' },
  { id: 'tightness', label: 'Tensão' },
  { id: 'ache', label: 'Dor surda' },
  { id: 'sharp_pain', label: 'Pontada' },
  { id: 'fatigue', label: 'Fadiga' },
];
const ACTIONS = Object.entries(PAIN_ACTION_LABELS).map(([id, label]) => ({
  id: id as PainActionTaken,
  label,
}));

const form = reactive({
  bodyArea: null as PainBodyArea | null,
  severity: 'mild' as PainSeverity,
  sensation: 'joint_discomfort' as PainSensation,
  actionTaken: 'stopped_exercise' as PainActionTaken,
});
const exercise = ref('');
const exerciseOptions = computed(() => [
  { id: '', label: 'Nenhum' },
  ...exercises.value.map((item) => ({ id: item.name, label: item.name })),
]);

const sub = computed(() => {
  const since = shiftDateKey(todayDateKeyLocal(), -14);
  const count = painLogs.value.filter((log) => log.date > since).length;
  return count
    ? `${plural(count, 'registro', 'registros')} em 14 dias`
    : 'Sem queixas nos últimos 14 dias';
});

const failed = ref(false);
const advice = ref<PainSafetyGuidance | null>(null);
async function submit() {
  if (busy.value || !form.bodyArea) return;
  failed.value = false;
  const saved = await reportPain({
    ...form,
    bodyArea: form.bodyArea,
    exerciseId: exercises.value.find((item) => item.name === exercise.value)?.id ?? null,
    exerciseName: exercise.value || null,
  });
  if (!saved) {
    failed.value = true;
    return;
  }
  advice.value = saved.guidance;
  form.bodyArea = null;
  exercise.value = '';
}

const all = ref(false);
const severityOf = (log: PainLogItem) =>
  SEVERITIES.find((item) => item.id === log.severity)!.label.toLowerCase();
const details = (log: PainLogItem) =>
  [
    formatShortDate(log.date),
    SENSATIONS.find((item) => item.id === log.sensation)!.label.toLowerCase(),
    ...(log.exerciseName ? [log.exerciseName] : []),
  ].join(' · ');

async function drop(log: PainLogItem) {
  const sure = await askConfirm({
    title: 'Apagar este registro?',
    message: `${PAIN_AREA_LABELS[log.bodyArea]}, ${formatShortDate(log.date)}.`,
    confirmText: 'Apagar',
    danger: true,
  });
  if (sure) await deletePainLog(log.id);
}
</script>

<style scoped>
.wide {
  grid-column: 1 / -1;
}

.other[aria-pressed='true'] {
  border-color: #e5b65c;
  background: linear-gradient(#9a3524, #6d2014);
  color: #fdeec6;
}

.log {
  grid-template-columns: minmax(0, 1fr) auto;
}

.more {
  flex: none;
  color: #7a2416;
  font: 600 0.8rem var(--font-guild-body);
  text-align: center;
}

.care {
  margin-top: auto;
  padding-top: 4px;
}
</style>
