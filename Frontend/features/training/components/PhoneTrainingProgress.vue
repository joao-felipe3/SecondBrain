<!-- A evolução no celular: os números da semana, as séries por músculo e a linha de carga de cada exercício. -->
<template>
  <PhoneAcademyPage
    title="Evolução"
    :sub="
      records.length ? plural(records.length, 'recorde guardado', 'recordes guardados') : 'Suas marcas'
    "
    art="training-plants"
    back-label="Voltar ao Campo de Treino"
    @close="$emit('close')"
  >
    <p v-if="!analytics" class="lf-text">
      {{
        busy ? 'Somando os seus treinos…' : 'Os números não carregaram. Veja a internet e tente de novo.'
      }}
    </p>
    <template v-else>
      <dl class="totals" aria-label="Nesta semana">
        <div v-for="item in totals" :key="item.unit">
          <dt>{{ item.unit }}</dt>
          <dd>{{ item.value }}</dd>
        </div>
      </dl>

      <template v-if="volume.length">
        <h3 class="lf-heading">Séries por músculo<small>nesta semana</small></h3>
        <ul class="bars">
          <li v-for="item in all ? volume : volume.slice(0, SHOWN)" :key="item.muscleGroup">
            <span>{{ MUSCLE_LABELS[item.muscleGroup] }}</span>
            <i aria-hidden="true">
              <u :style="{ width: share(item.sets) }" />
              <s v-if="item.previousWeekSets" :style="{ left: share(item.previousWeekSets) }" />
            </i>
            <b
              >{{ item.sets }} <small>{{ delta(item.deltaSets) }}</small></b
            >
          </li>
        </ul>
        <p class="key">
          <span v-if="volume.some((item) => item.previousWeekSets)"><i />semana passada</span>
          <button v-if="volume.length > SHOWN" type="button" @click="all = !all">
            {{ all ? 'Ver menos' : `Ver os ${volume.length} músculos` }}
          </button>
        </p>
      </template>

      <template v-if="record && view">
        <h3 class="lf-heading">Recordes</h3>
        <section class="record">
          <div class="tp-nav">
            <button
              type="button"
              aria-label="Exercício anterior"
              :disabled="records.length < 2"
              @click="step(-1)"
            >
              ‹
            </button>
            <label>
              <strong>{{ record.exerciseName }} <span aria-hidden="true">▾</span></strong>
              <span class="lf-small">{{ MEASURE[view.unit] ?? 'Mais repetições em cada treino' }}</span>
              <select v-model="picked" aria-label="Exercício">
                <option v-for="item in records" :key="item.exerciseKey" :value="item.exerciseKey">
                  {{ item.exerciseName }}
                </option>
              </select>
            </label>
            <button
              type="button"
              aria-label="Próximo exercício"
              :disabled="records.length < 2"
              @click="step(1)"
            >
              ›
            </button>
          </div>
          <PhoneTrainingChart :key="record.exerciseKey" :points="view.points" :unit="view.unit" />
          <dl class="marks">
            <div>
              <dt>{{ record.sessionsCount === 1 ? 'treino' : 'treinos' }}</dt>
              <dd>{{ record.sessionsCount }}</dd>
            </div>
            <div>
              <dt>{{ view.weighted ? 'mais repetições' : 'recorde' }}</dt>
              <dd>{{ view.weighted ? record.bestReps : view.best }}</dd>
            </div>
            <div v-if="view.weighted">
              <dt>máx. estimada</dt>
              <dd>{{ oneRepText(record) }}</dd>
            </div>
          </dl>
        </section>
      </template>
      <div v-else class="lf-blank">
        <PhoneTrainingMedal name="plants" />
        <p>
          <strong>As marcas nascem do treino</strong>
          Depois do primeiro treino guardado, a carga de cada exercício aparece aqui.
        </p>
      </div>
    </template>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import type { Training } from '../composables/useTraining';
import type { TrainingGym } from '../composables/useTrainingSession';
import { liftedText, oneRepText, plural, recordView } from '../phoneTrainingPages';
import { MUSCLE_LABELS } from '../training.types';
import PhoneTrainingChart from './PhoneTrainingChart.vue';
import PhoneTrainingMedal from './PhoneTrainingMedal.vue';
import './PhoneTrainingPages.css';

const props = defineProps<{ training: Training; gym: TrainingGym }>();
defineEmits<{ close: [] }>();
const { analytics, busy } = props.gym;

/** quantos músculos cabem antes do gráfico sem precisar rolar muito */
const SHOWN = 5;
const MEASURE: Record<string, string> = {
  kg: 'Maior carga de cada treino, em kg',
  s: 'Maior tempo de cada treino, em segundos',
  min: 'Maior tempo de cada treino, em minutos',
};

const totals = computed(() => {
  const week = analytics.value;
  if (!week) return [];
  const sessions = week.sessionsThisWeek;
  return [
    { value: `${sessions}`, unit: sessions === 1 ? 'treino' : 'treinos' },
    { value: `${week.totalWorkingSetsThisWeek}`, unit: 'séries' },
    liftedText(week.totalVolumeKgThisWeek),
    { value: `${week.cardioSummary.weekMinutes}`, unit: 'min cardio' },
  ];
});

const all = ref(false);
const volume = computed(() =>
  [...(analytics.value?.weeklyMuscleVolume ?? [])]
    .filter((item) => item.sets || item.previousWeekSets)
    .sort((a, b) => b.sets - a.sets),
);
const most = computed(() =>
  Math.max(1, ...volume.value.flatMap((item) => [item.sets, item.previousWeekSets])),
);
const share = (sets: number) => `${(sets / most.value) * 100}%`;
const delta = (n: number) => (n ? `${n > 0 ? '+' : '−'}${Math.abs(n)}` : 'igual');

const records = computed(() => analytics.value?.exerciseRecords ?? []);
const chosen = ref('');
const picked = computed({
  get: () => record.value?.exerciseKey ?? '',
  set: (key: string) => (chosen.value = key),
});
const record = computed(
  () => records.value.find((r) => r.exerciseKey === chosen.value) ?? records.value[0],
);
const view = computed(() => (record.value ? recordView(record.value) : null));
function step(by: 1 | -1) {
  const at = records.value.findIndex((r) => r.exerciseKey === picked.value);
  const count = records.value.length;
  chosen.value = records.value[(at + by + count) % count]!.exerciseKey;
}
</script>

<style scoped>
dl {
  margin: 0;
}

dl > div {
  display: flex;
  flex-direction: column-reverse;
  align-items: center;
  min-width: 0;
}

dt {
  color: #6d4c2c;
  font-size: 0.69rem;
  line-height: 1.3;
  text-align: center;
}

dd {
  margin: 0;
}

.totals {
  display: grid;
  flex: none;
  grid-template-columns: repeat(4, 1fr);
  border: 1.25px solid #c49a55;
  border-radius: 10px;
  background: #fffaf0aa;
}

.totals > div {
  padding: 8px 2px 7px;
}

.totals > div + div {
  border-left: 1.25px solid #d9bd86;
}

.totals dd {
  color: #5a2412;
  font: 400 1.32rem/1.05 var(--font-guild-title);
  white-space: nowrap;
}

/* ---------- séries por músculo ---------- */
.bars {
  display: grid;
  flex: none;
  gap: 11px;
}

.bars li {
  display: grid;
  grid-template-columns: 82px minmax(0, 1fr) 62px;
  gap: 9px;
  align-items: center;
  font-size: 0.8rem;
  font-weight: 500;
}

.bars li > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bars i {
  position: relative;
  height: 11px;
  border-radius: 0 4px 4px 0;
  background: #dcc18f88;
}

.bars u {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 0 4px 4px 0;
  background: #a33322;
}

/* o risco de onde parou na semana passada */
.bars s {
  position: absolute;
  top: -3px;
  bottom: -3px;
  width: 2px;
  margin-left: -1px;
  background: #3a2412;
  box-shadow: 0 0 0 1.5px #fbf0d6;
}

.bars b {
  font-size: 0.76rem;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  text-align: right;
}

.bars small {
  color: #6d4c2c;
  font-size: 1em;
  font-weight: 400;
}

.key {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  margin-top: -4px;
  color: #6d4c2c;
  font-size: 0.71rem;
}

.key span {
  display: flex;
  gap: 6px;
  align-items: center;
}

.key i {
  width: 2px;
  height: 13px;
  background: #3a2412;
}

.key button {
  margin: -8px 0 -8px auto;
  color: #7a2416;
  font: 600 0.76rem var(--font-guild-body);
}

/* ---------- a linha de um exercício ---------- */
.record {
  flex: none;
  padding-bottom: 9px;
  border: 1.25px solid #c49a55;
  border-radius: 12px;
  background: #fffaf0b8;
  box-shadow: 0 2px 4px #46280a22;
}

.record .tp-nav {
  border: 0;
  border-bottom: 1.25px solid #d9bd86;
  border-radius: 12px 12px 0 0;
  background: none;
  box-shadow: none;
}

.tp-nav label {
  position: relative;
  min-width: 0;
}

.tp-nav select {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
}

.tp-nav label:focus-within {
  border-radius: 6px;
  outline: 3px solid #b0451f;
}

.marks {
  display: grid;
  grid-auto-columns: 1fr;
  grid-auto-flow: column;
  margin: 2px 10px 0;
  padding-top: 7px;
  border-top: 1px solid #d9bd86;
}

.marks dd {
  color: #3a2412;
  font-size: 0.88rem;
  font-weight: 700;
}

@media (max-height: 780px) {
  .bars {
    gap: 4px;
  }

  .totals > div {
    padding: 5px 2px 4px;
  }
}
</style>
