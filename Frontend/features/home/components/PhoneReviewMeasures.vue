<!-- As medidas, opcionais: a média primeiro, o número do dia depois. -->
<template>
  <PhoneAcademyBottom title="Medidas" close-text="" @close="$emit('close')">
    <p class="lf-small sub">Opcional. Aqui vale a média, não o número do dia.</p>
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <div v-if="trends.length" class="trends">
      <p v-for="trend in trends" :key="trend.field">
        <span class="lf-small">{{ trend.label }}, em média</span>
        <b>{{ numberText(trend.movingAverage ?? trend.latestValue ?? 0) }} {{ trend.unit }}</b>
        <span class="lf-small">{{ TREND_DIRECTION_LABELS[trend.direction].toLowerCase() }}</span>
      </p>
    </div>

    <form class="form" @submit.prevent="submit">
      <h3 class="lf-heading">Registrar</h3>
      <div class="hp-trio">
        <label class="lf-field">
          Dia
          <input v-model="date" type="date" class="lf-input" :max="today" required />
        </label>
        <label class="lf-field">
          Peso
          <input v-model="weight" class="lf-input" inputmode="decimal" placeholder="kg" />
        </label>
        <label class="lf-field">
          Cintura
          <input v-model="waist" class="lf-input" inputmode="decimal" placeholder="cm" />
        </label>
      </div>
      <input
        v-model="notes"
        class="lf-input"
        maxlength="300"
        autocomplete="off"
        aria-label="Nota"
        placeholder="Nota, se quiser"
      />
      <p v-if="wrong" class="lf-notice is-error" role="alert">{{ wrong }}</p>

      <template v-if="measurements?.entries.length">
        <h3 class="lf-heading">Últimas</h3>
        <ul class="entries">
          <li v-for="entry in measurements.entries" :key="entry.id">
            <span>{{ formatShortDate(entry.date) }}</span>
            <strong>{{ values(entry) }}</strong>
            <button
              type="button"
              class="lf-icon"
              :aria-label="`Excluir a medida de ${formatShortDate(entry.date)}`"
              :disabled="busy"
              @click="remove(entry)"
            >
              ✕
            </button>
          </li>
        </ul>
      </template>

      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Fechar</button>
        <button
          type="submit"
          class="lf-go"
          :disabled="busy || !date || !!wrong || (!weight.trim() && !waist.trim())"
        >
          Registrar
        </button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import type { useHealthReview } from '../composables/useHealthReview';
import { TREND_DIRECTION_LABELS, type BodyMeasurementEntry } from '../health-review.types';
import { formatShortDate, todayDateKeyLocal } from '../kitchen.types';
import { numberText, parseNumber } from '../phoneHousePages';
import './PhoneHousePages.css';

const props = defineProps<{ review: ReturnType<typeof useHealthReview> }>();
defineEmits<{ close: [] }>();
const { measurements, busy, error, addMeasurement, deleteMeasurement } = props.review;
error.value = null;

const today = todayDateKeyLocal();
const trends = computed(() =>
  (measurements.value?.trends ?? []).filter((trend) => trend.sampleCount > 0).slice(0, 2),
);
const values = (entry: BodyMeasurementEntry) =>
  [
    ...(entry.weightKg === null ? [] : [`${numberText(entry.weightKg)} kg`]),
    ...(entry.waistCm === null ? [] : [`${numberText(entry.waistCm)} cm`]),
  ].join(' · ') || 'outras medidas';

const date = ref(today);
const weight = ref('');
const waist = ref('');
const notes = ref('');

/** os limites do servidor, ditos antes de enviar */
const outside = (text: string, min: number, max: number) => {
  const value = parseNumber(text);
  return !!text.trim() && (value === null || value < min || value > max);
};
const wrong = computed(() => {
  if (outside(weight.value, 20, 350)) return 'O peso fica entre 20 e 350 kg.';
  return outside(waist.value, 30, 250) ? 'A cintura fica entre 30 e 250 cm.' : '';
});

async function submit() {
  const created = await addMeasurement({
    date: date.value,
    weightKg: parseNumber(weight.value),
    waistCm: parseNumber(waist.value),
    notes: notes.value.trim(),
  });
  if (created) weight.value = waist.value = notes.value = '';
}
async function remove(entry: BodyMeasurementEntry) {
  const sure = await askConfirm({
    title: 'Excluir esta medida?',
    message: `${formatShortDate(entry.date)}: ${values(entry)}.`,
    confirmText: 'Excluir',
    danger: true,
  });
  if (sure) await deleteMeasurement(entry.id);
}
</script>

<style scoped>
.sub {
  margin-top: -6px;
}

.form {
  display: grid;
  gap: 10px;
}

.trends {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 9px;
}

.trends p {
  padding: 9px 12px;
  border: 1.25px solid #c49a55;
  border-radius: 12px;
  background: #fffaf0aa;
}

.trends b {
  color: #6b3a12;
  font: 400 1.24rem/1.3 var(--font-guild-title);
}

.hp-trio {
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr);
}

.hp-trio [type='date'] {
  min-width: 0;
  padding-inline: 7px;
}

.entries {
  max-height: 20dvh;
  margin-top: -6px;
  overflow-y: auto;
  scrollbar-width: none;
}

.entries li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #d3b27a88;
  font-size: 0.83rem;
}

.entries strong {
  margin-left: auto;
  font-weight: 600;
}
</style>
