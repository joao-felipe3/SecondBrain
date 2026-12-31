<template>
  <article class="profile-card" aria-label="Medidas corporais opcionais em tendência">
    <div class="cycle-impact-head">
      <h3>📏 Medidas corporais opcionais (Item 35)</h3>
      <span class="wing-pill is-soon">
        Lembretes: {{ overview?.remindersEnabled ? 'Ligados' : 'Desligados (padrão)' }}
      </span>
    </div>

    <div v-if="numberlessMode" class="ethics-note-box" data-numberless-hidden="true">
      <p class="kitchen-muted">
        <strong>Modo sem números ativo:</strong> medidas corporais ficam ocultas para manter foco em
        constância e bem-estar. Você pode alterar isso em <em>Perfil &amp; Privacidade</em> quando
        quiser.
      </p>
    </div>

    <template v-else>
      <p class="kitchen-muted">
        Totalmente opcional. Os registros aparecem como <strong>tendência por média móvel</strong> para
        reduzir ruído do dia a dia — sem julgamento e sem dar XP por perda de peso.
      </p>

      <div v-if="activeTrends.length > 0" class="measurement-trends-grid">
        <div
          v-for="trend in activeTrends"
          :key="trend.field"
          class="trend-chip-card"
          :data-trend="trend.field"
        >
          <div class="cycle-impact-head">
            <strong>{{ trend.label }}</strong>
            <span class="wing-pill is-open">{{ TREND_DIRECTION_LABELS[trend.direction] }}</span>
          </div>
          <p class="trend-main-value">Média: {{ trend.movingAverage }} {{ trend.unit }}</p>
          <p class="kitchen-muted">{{ trend.summary }}</p>
        </div>
      </div>

      <form class="review-form" @submit.prevent="submitEntry">
        <div class="editor-grid">
          <label>
            <span>Data</span>
            <input v-model="form.date" type="date" class="kitchen-input" />
          </label>
          <label>
            <span>Peso (kg)</span>
            <input
              v-model.number="form.weightKg"
              type="number"
              step="0.1"
              min="20"
              max="350"
              class="kitchen-input"
              data-input="weight-kg"
              placeholder="Opcional"
            />
          </label>
          <label>
            <span>Cintura (cm)</span>
            <input
              v-model.number="form.waistCm"
              type="number"
              step="0.1"
              min="30"
              max="250"
              class="kitchen-input"
              data-input="waist-cm"
              placeholder="Opcional"
            />
          </label>
          <label>
            <span>Nota (opcional)</span>
            <input
              v-model="form.notes"
              type="text"
              maxlength="300"
              class="kitchen-input"
              placeholder="Ex.: Manhã em jejum"
            />
          </label>
        </div>

        <div class="editor-footer">
          <button
            type="submit"
            class="kitchen-btn is-secondary"
            :disabled="busy || !hasValue"
            data-action="add-measurement"
          >
            + Registrar medida
          </button>
        </div>
      </form>

      <ul v-if="overview && overview.entries.length > 0" class="peri-workout-list">
        <li v-for="entry in overview.entries.slice(0, 6)" :key="entry.id" class="peri-workout-item">
          <div>
            <strong>{{ formatShortDate(entry.date) }}</strong>
            <span class="kitchen-muted">
              <template v-if="entry.weightKg !== null"> · {{ entry.weightKg }} kg</template>
              <template v-if="entry.waistCm !== null"> · Cintura {{ entry.waistCm }} cm</template>
              <template v-if="entry.notes"> · {{ entry.notes }}</template>
            </span>
          </div>
          <button
            type="button"
            class="kitchen-btn is-ghost is-sm"
            :disabled="busy"
            @click="emit('delete-measurement', entry.id)"
          >
            Remover
          </button>
        </li>
      </ul>
    </template>
  </article>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue';
import { formatShortDate, todayDateKeyLocal } from '../kitchen.types';
import { TREND_DIRECTION_LABELS, type BodyMeasurementsOverview } from '../health-review.types';
import type { CreateMeasurementPayload } from '../composables/useHealthReview';

const props = defineProps<{
  overview: BodyMeasurementsOverview | null;
  numberlessMode: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{
  'add-measurement': [payload: CreateMeasurementPayload];
  'delete-measurement': [id: string];
}>();

const form = reactive({
  date: todayDateKeyLocal(),
  weightKg: null as number | null,
  waistCm: null as number | null,
  notes: '',
});

const activeTrends = computed(() => (props.overview?.trends ?? []).filter((t) => t.sampleCount > 0));

const hasValue = computed(
  () =>
    (typeof form.weightKg === 'number' && Number.isFinite(form.weightKg)) ||
    (typeof form.waistCm === 'number' && Number.isFinite(form.waistCm)),
);

function submitEntry() {
  if (!hasValue.value) return;
  emit('add-measurement', {
    date: form.date,
    weightKg: typeof form.weightKg === 'number' && Number.isFinite(form.weightKg) ? form.weightKg : null,
    waistCm: typeof form.waistCm === 'number' && Number.isFinite(form.waistCm) ? form.waistCm : null,
    notes: form.notes.trim(),
  });
  form.weightKg = null;
  form.waistCm = null;
  form.notes = '';
}
</script>
