<!-- O cardio da semana no celular: os minutos no braseiro, uma chama por zona e as últimas atividades. -->
<template>
  <PhoneAcademyPage
    title="Cardio"
    :sub="fit3Available ? 'Corrida, caminhada e Fit3' : 'Corrida, caminhada e bicicleta'"
    art="training-fire"
    back-label="Voltar ao Campo de Treino"
    @close="$emit('close')"
  >
    <section class="fire">
      <div class="total">
        <PhoneTrainingMedal name="brazier" />
        <p>
          <strong>{{ week?.weekMinutes ?? 0 }} <small>min</small></strong>
          <span class="lf-small">{{ summary }}</span>
        </p>
      </div>
      <ul>
        <li v-for="(zone, i) in ZONES" :key="zone.id">
          <PhoneFlame :size="18 + i * 5" :out="!week?.zones[zone.id]" />
          <b>{{ week?.zones[zone.id] ? `${week.zones[zone.id]} min` : '–' }}</b>
          {{ zone.label.toLowerCase() }}
        </li>
      </ul>
    </section>

    <div class="lf-row">
      <button type="button" class="lf-go log" @click="form = 'hand'">+ Registrar</button>
      <button v-if="fit3Available" type="button" class="lf-plain is-wide" @click="form = 'fit3'">
        <Watch :size="18" aria-hidden="true" />Da Fit3
      </button>
    </div>

    <template v-if="week?.recent.length">
      <h3 class="lf-heading">Últimas</h3>
      <ul class="tp-rows">
        <li v-for="item in week.recent" :key="item.workoutId" class="tp-row">
          <span class="tp-round">
            <PhoneFlame :size="16 + zoneLevel(item.cardio.zone) * 2.4" :out="!item.cardio.zone" />
          </span>
          <span>
            <strong>{{ item.cardio.modality || item.title }}</strong>
            <span class="lf-small">{{ details(item.date, item.cardio) }}</span>
          </span>
          <span class="much">
            <b>{{ item.cardio.durationMinutes }} min</b>
            <template v-if="item.cardio.distanceKm">{{ km(item.cardio.distanceKm) }}</template>
          </span>
        </li>
      </ul>
    </template>
    <p v-else class="lf-small lf-center empty">
      {{
        analytics || busy
          ? 'Nenhuma atividade ainda. A primeira acende o braseiro.'
          : 'As atividades não carregaram. Veja a internet e tente de novo.'
      }}
    </p>

    <PhoneTrainingCardioForm
      v-if="form"
      :fit3="fit3Available"
      :read-now="form === 'fit3'"
      :read="readFit3CardioWindow"
      :busy="busy"
      :error="error"
      :save="logQuickCardio"
      @close="form = ''"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Watch } from 'lucide-vue-next';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import type { Training } from '../composables/useTraining';
import type { TrainingGym } from '../composables/useTrainingSession';
import { plural, ZONES, zoneLevel } from '../phoneTrainingPages';
import type { CardioEntry } from '../training.types';
import PhoneFlame from './PhoneFlame.vue';
import PhoneTrainingCardioForm from './PhoneTrainingCardioForm.vue';
import PhoneTrainingMedal from './PhoneTrainingMedal.vue';
import './PhoneTrainingPages.css';

const props = defineProps<{ training: Training; gym: TrainingGym }>();
defineEmits<{ close: [] }>();
const { analytics, busy, error, fit3Available, logQuickCardio, readFit3CardioWindow } = props.gym;

const form = ref<'' | 'hand' | 'fit3'>('');
const week = computed(() => analytics.value?.cardioSummary);
const km = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;

const summary = computed(() => {
  const { weekSessions: count = 0, weekDistanceKm: distance = 0 } = week.value ?? {};
  if (!count) return 'Nada nesta semana ainda';
  return `${plural(count, 'atividade', 'atividades')}${distance ? ` e ${km(distance)}` : ''} nesta semana`;
});

function details(date: string, cardio: CardioEntry): string {
  const parts = [formatShortDate(date)];
  if (cardio.zone) parts.push(`zona ${zoneLevel(cardio.zone)}`);
  if (cardio.avgHeartRateBpm) parts.push(`${cardio.avgHeartRateBpm} bpm`);
  if (cardio.source === 'fit3_health_connect') parts.push('pela Fit3');
  return parts.join(' · ');
}
</script>

<style scoped>
.fire {
  flex: none;
  padding: 12px 14px 10px;
  border: 1.25px solid #c49a55;
  border-radius: 12px;
  background: radial-gradient(ellipse 60% 120% at 12% 30%, #ffce7a99, transparent), #efdcae99;
  --medal: 60px;
}

.total {
  display: flex;
  gap: 18px;
  align-items: center;
  padding-left: 5px;
}

.total strong {
  display: block;
  color: #5a2412;
  font: 400 2rem/1.05 var(--font-guild-title);
}

.total small {
  font-size: 1.05rem;
}

.fire ul {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  align-items: end;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid #c9a46a88;
}

.fire li {
  display: grid;
  gap: 2px;
  justify-items: center;
  color: #6d4c2c;
  font-size: 0.7rem;
  line-height: 1.25;
}

.fire b {
  color: #3a2412;
  font-size: 0.76rem;
}

.log {
  flex: 1.5;
}

.much {
  color: #6d4c2c;
  font-size: 0.74rem;
  text-align: right;
}

.much b {
  display: block;
  color: #3a2412;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.empty {
  padding: 18px 20px;
}
</style>
