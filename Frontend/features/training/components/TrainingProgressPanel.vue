<template>
  <section class="kitchen-panel" aria-label="Evolução, cardio e registro de dor">
    <div v-if="analytics" class="training-kpi-grid">
      <div class="training-kpi-card">
        <span class="kitchen-muted">Sessões na semana</span>
        <strong>{{ analytics.sessionsThisWeek }}</strong>
      </div>
      <div class="training-kpi-card">
        <span class="kitchen-muted">Séries válidas</span>
        <strong>{{ analytics.totalWorkingSetsThisWeek }}</strong>
      </div>
      <div class="training-kpi-card">
        <span class="kitchen-muted">Tonelagem semanal</span>
        <strong>{{ analytics.totalVolumeKgThisWeek.toLocaleString('pt-BR') }} kg</strong>
      </div>
      <div class="training-kpi-card">
        <span class="kitchen-muted">Cardio na semana</span>
        <strong>{{ analytics.cardioSummary.weekMinutes }} min</strong>
      </div>
    </div>

    <div class="progress-section-card">
      <h3>📊 Volume semanal por grupo muscular</h3>
      <div v-if="analytics && analytics.weeklyMuscleVolume.length > 0" class="volume-bars-list">
        <div v-for="m in analytics.weeklyMuscleVolume" :key="m.muscleGroup" class="volume-bar-row">
          <div class="volume-bar-meta">
            <strong>{{ MUSCLE_LABELS[m.muscleGroup] }}</strong>
            <span>
              {{ m.sets }} séries · {{ m.volumeKg.toLocaleString('pt-BR') }} kg
              <em class="kitchen-muted">
                ({{ m.deltaSets > 0 ? `+${m.deltaSets}` : m.deltaSets }} vs. sem. ant.)
              </em>
            </span>
          </div>
          <div class="volume-bar-track">
            <div
              class="volume-bar-fill"
              :style="{ width: `${Math.min(100, (m.sets / maxMuscleSets) * 100)}%` }"
            />
          </div>
        </div>
      </div>
      <p v-else class="kitchen-muted">
        Conclua sua primeira sessão para acompanhar o volume semanal por grupo muscular.
      </p>
    </div>

    <div class="progress-section-card">
      <div class="kitchen-toolbar">
        <h3>🏆 Recordes (PRs) e evolução por exercício</h3>
        <select
          v-if="analytics && analytics.exerciseRecords.length > 0"
          v-model="selectedRecordKey"
          class="kitchen-select"
          aria-label="Escolher exercício para ver evolução"
        >
          <option
            v-for="rec in analytics.exerciseRecords"
            :key="rec.exerciseKey"
            :value="rec.exerciseKey"
          >
            {{ rec.exerciseName }} ({{ rec.sessionsCount }}×)
          </option>
        </select>
      </div>

      <template v-if="selectedRecord">
        <div class="training-kpi-grid">
          <div class="training-kpi-card">
            <span class="kitchen-muted">Maior carga</span>
            <strong>{{ selectedRecord.maxWeightKg }} kg</strong>
          </div>
          <div class="training-kpi-card">
            <span class="kitchen-muted">1RM estimado (Epley)</span>
            <strong>{{ selectedRecord.estimated1RmKg }} kg</strong>
          </div>
          <div class="training-kpi-card">
            <span class="kitchen-muted">Melhor série (vol.)</span>
            <strong>{{ selectedRecord.bestSetVolumeKg }} kg</strong>
          </div>
          <div class="training-kpi-card">
            <span class="kitchen-muted">Máx. repetições</span>
            <strong>{{ selectedRecord.bestReps }} reps</strong>
          </div>
        </div>

        <ul class="evolution-list">
          <li v-for="pt in selectedRecord.history.slice(-8)" :key="pt.workoutId" class="evolution-row">
            <span>{{ formatShortDate(pt.date) }}</span>
            <strong>{{ pt.topWeightKg }} kg × {{ pt.bestReps }}</strong>
            <span class="kitchen-muted">
              {{ pt.workingSets }} séries · 1RM ~{{ pt.estimated1RmKg }} kg
              <template v-if="pt.avgRpe"> · RPE {{ pt.avgRpe }}</template>
            </span>
          </li>
        </ul>
      </template>
      <p v-else class="kitchen-muted">Nenhum recorde registrado ainda.</p>
    </div>

    <div class="progress-section-card">
      <div class="kitchen-toolbar">
        <div>
          <h3>🫀 Cardio &amp; Fit3 (Health Connect)</h3>
          <p class="kitchen-muted">
            Duração, distância e zona cardíaca — com importação opcional da Fit3 no Android.
          </p>
        </div>
        <button
          type="button"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy"
          data-action="import-fit3"
          @click="handleImportFit3"
        >
          ⌚ {{ fit3Available ? 'Puxar da Fit3 agora' : 'Fit3 (Android)' }}
        </button>
      </div>

      <form class="recipe-form" data-section="cardio" @submit.prevent="submitCardio">
        <div class="editor-grid">
          <label>
            <span>Modalidade *</span>
            <input
              v-model="cardioForm.modality"
              type="text"
              class="kitchen-input"
              required
              placeholder="Ex.: Corrida leve, Bike, Caminhada"
            />
          </label>
          <label>
            <span>Duração (min) *</span>
            <input
              v-model.number="cardioForm.durationMinutes"
              type="number"
              min="1"
              max="600"
              class="kitchen-input"
              required
            />
          </label>
          <label>
            <span>Distância (km)</span>
            <input
              v-model.number="cardioForm.distanceKm"
              type="number"
              min="0"
              max="300"
              step="0.1"
              class="kitchen-input"
            />
          </label>
          <label>
            <span>Zona cardíaca</span>
            <select v-model="cardioForm.zone" class="kitchen-select">
              <option value="">Sem zona</option>
              <option v-for="(label, key) in CARDIO_ZONE_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
          <label>
            <span>FC média (bpm)</span>
            <input
              v-model.number="cardioForm.avgHeartRateBpm"
              type="number"
              min="30"
              max="240"
              class="kitchen-input"
            />
          </label>
          <label>
            <span>Passos</span>
            <input
              v-model.number="cardioForm.steps"
              type="number"
              min="0"
              max="200000"
              class="kitchen-input"
            />
          </label>
        </div>
        <div class="editor-footer">
          <span v-if="cardioForm.source === 'fit3_health_connect'" class="wing-pill is-open">
            ⌚ Dados preenchidos pela Fit3
          </span>
          <button
            type="submit"
            class="kitchen-btn is-primary is-sm"
            :disabled="busy || !cardioForm.modality.trim()"
          >
            Registrar cardio
          </button>
        </div>
      </form>

      <ul v-if="analytics && analytics.cardioSummary.recent.length > 0" class="evolution-list">
        <li v-for="c in analytics.cardioSummary.recent" :key="c.workoutId" class="evolution-row">
          <span
            >{{ formatShortDate(c.date) }} · <strong>{{ c.cardio.modality }}</strong></span
          >
          <span>
            {{ c.cardio.durationMinutes }} min
            <template v-if="c.cardio.distanceKm"> · {{ c.cardio.distanceKm }} km</template>
            <template v-if="c.cardio.zone"> · {{ c.cardio.zone.toUpperCase() }}</template>
            <template v-if="c.cardio.avgHeartRateBpm"> · {{ c.cardio.avgHeartRateBpm }} bpm</template>
            <template v-if="c.cardio.source === 'fit3_health_connect'"> · ⌚ Fit3</template>
          </span>
        </li>
      </ul>
    </div>

    <TrainingPainCard
      :pain-logs="painLogs"
      :last-pain-guidance="lastPainGuidance"
      :busy="busy"
      @report-pain="emit('report-pain', $event)"
      @delete-pain="emit('delete-pain', $event)"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { formatShortDate, todayDateKeyLocal } from '~/features/home/kitchen.types';
import type { Fit3CardioSummary } from '../trainingSession.utils';
import {
  CARDIO_ZONE_LABELS,
  MUSCLE_LABELS,
  type CardioEntry,
  type CardioSource,
  type CardioZone,
  type PainActionTaken,
  type PainBodyArea,
  type PainLogItem,
  type PainSafetyGuidance,
  type PainSensation,
  type PainSeverity,
  type TrainingAnalytics,
} from '../training.types';
import TrainingPainCard from './TrainingPainCard.vue';

const props = defineProps<{
  analytics: TrainingAnalytics | null;
  painLogs: PainLogItem[];
  lastPainGuidance: PainSafetyGuidance | null;
  fit3Available: boolean;
  busy: boolean;
  readFit3: (durationMinutes: number) => Promise<Fit3CardioSummary | null>;
}>();

const emit = defineEmits<{
  'log-cardio': [input: { title: string; date: string; cardio: CardioEntry }];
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

const selectedRecordKey = ref('');

watch(
  () => props.analytics?.exerciseRecords,
  (recs) => {
    if (recs?.length && !recs.some((r) => r.exerciseKey === selectedRecordKey.value)) {
      selectedRecordKey.value = recs[0]!.exerciseKey;
    }
  },
  { immediate: true },
);

const selectedRecord = computed(
  () => props.analytics?.exerciseRecords.find((r) => r.exerciseKey === selectedRecordKey.value) ?? null,
);

const maxMuscleSets = computed(() =>
  Math.max(1, ...(props.analytics?.weeklyMuscleVolume.map((m) => m.sets) ?? [1])),
);

const cardioForm = reactive({
  modality: 'Corrida / caminhada em Zona 2',
  durationMinutes: 30,
  distanceKm: null as number | null,
  zone: 'z2' as CardioZone | '',
  avgHeartRateBpm: null as number | null,
  maxHeartRateBpm: null as number | null,
  steps: null as number | null,
  source: 'manual' as CardioSource,
  notes: '',
});

async function handleImportFit3() {
  const summary = await props.readFit3(cardioForm.durationMinutes);
  if (!summary) return;
  if (summary.avgHeartRateBpm !== null) cardioForm.avgHeartRateBpm = summary.avgHeartRateBpm;
  if (summary.maxHeartRateBpm !== null) cardioForm.maxHeartRateBpm = summary.maxHeartRateBpm;
  if (summary.steps !== null) cardioForm.steps = summary.steps;
  if (summary.zone) cardioForm.zone = summary.zone;
  cardioForm.source = 'fit3_health_connect';
}

function submitCardio() {
  if (!cardioForm.modality.trim()) return;
  emit('log-cardio', {
    title: cardioForm.modality.trim(),
    date: todayDateKeyLocal(),
    cardio: {
      modality: cardioForm.modality.trim(),
      durationMinutes: cardioForm.durationMinutes,
      distanceKm: typeof cardioForm.distanceKm === 'number' ? cardioForm.distanceKm : null,
      zone: cardioForm.zone || null,
      avgHeartRateBpm:
        typeof cardioForm.avgHeartRateBpm === 'number' ? cardioForm.avgHeartRateBpm : null,
      maxHeartRateBpm:
        typeof cardioForm.maxHeartRateBpm === 'number' ? cardioForm.maxHeartRateBpm : null,
      steps: typeof cardioForm.steps === 'number' ? cardioForm.steps : null,
      source: cardioForm.source,
      notes: cardioForm.notes.trim(),
    },
  });
  cardioForm.source = 'manual';
  cardioForm.distanceKm = null;
  cardioForm.avgHeartRateBpm = null;
  cardioForm.maxHeartRateBpm = null;
  cardioForm.steps = null;
}
</script>
