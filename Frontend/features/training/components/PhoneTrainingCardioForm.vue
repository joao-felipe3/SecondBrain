<!-- Registrar uma corrida, caminhada ou pedalada: a mão ou com o que a Fit3 leu há pouco. -->
<template>
  <PhoneAcademyBottom title="Registrar cardio" close-text="" @close="$emit('close')">
    <form class="form" @submit.prevent="submit">
      <div class="tp-chips" role="group" aria-label="Atividade">
        <button
          v-for="option in KINDS"
          :key="option"
          type="button"
          :aria-pressed="kind === option"
          @click="kind = option"
        >
          {{ option }}
        </button>
      </div>
      <input
        v-if="kind === 'Outra'"
        v-model="other"
        class="lf-input"
        maxlength="80"
        autocomplete="off"
        aria-label="Nome da atividade"
        placeholder="Ex.: Natação"
      />
      <div class="tp-pair">
        <PhoneWorkoutStepper
          v-model="minutes"
          label="Duração"
          unit="minutos"
          :min="1"
          :max="480"
          :step="5"
        />
        <PhoneWorkoutStepper v-model="distance" label="Distância" unit="km" :max="300" :step="0.5" />
      </div>

      <p class="tp-label">Intensidade</p>
      <div class="zones" role="group" aria-label="Intensidade">
        <button
          v-for="(item, i) in ZONES"
          :key="item.id"
          type="button"
          :aria-pressed="zone === item.id"
          @click="zone = zone === item.id ? null : item.id"
        >
          <PhoneFlame :size="19 + i * 3.5" />{{ item.label }}
        </button>
      </div>
      <p class="lf-small tp-under">
        {{ ZONES.find((item) => item.id === zone)?.hint ?? 'Sem zona: toque numa chama se souber.' }}
      </p>

      <div class="tp-tip">
        <Watch :size="19" color="#7a2416" aria-hidden="true" />
        <span>
          <strong>{{ fromBand ? 'Da Fit3' : 'Batimentos e passos' }}</strong
          ><br />
          <span role="status">{{ readingText }}</span>
        </span>
        <button
          v-if="fit3 && !typing"
          type="button"
          class="lf-plain"
          :disabled="reading"
          @click="readBand"
        >
          {{ fromBand ? 'Ler de novo' : 'Ler' }}
        </button>
        <button v-if="!typing" type="button" class="lf-plain" @click="typing = true">
          {{ heart || steps ? 'Editar' : 'Digitar' }}
        </button>
      </div>
      <div v-if="typing" class="numbers">
        <label v-for="item in NUMBERS" :key="item.label" class="lf-field">
          {{ item.label }}
          <input
            class="lf-input"
            type="text"
            inputmode="numeric"
            :value="item.model.value ?? ''"
            @input="item.model.value = whole($event)"
          />
        </label>
      </div>

      <p v-if="wrong" class="lf-notice is-error" role="alert">{{ wrong }}</p>
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
        <button type="submit" class="lf-go" :disabled="busy || !name">
          {{ busy ? 'Guardando…' : 'Guardar' }}
        </button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, type Ref } from 'vue';
import { Watch } from 'lucide-vue-next';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { todayDateKeyLocal } from '~/features/home/kitchen.types';
import type { Fit3CardioSummary } from '../trainingSession.utils';
import { ZONES } from '../phoneTrainingPages';
import type { CardioEntry, CardioZone } from '../training.types';
import PhoneFlame from './PhoneFlame.vue';
import PhoneWorkoutStepper from './PhoneWorkoutStepper.vue';

const props = defineProps<{
  fit3: boolean;
  /** abriu por "Da Fit3": a leitura começa sozinha */
  readNow: boolean;
  read: (minutes: number) => Promise<Fit3CardioSummary | null>;
  busy: boolean;
  error: string | null;
  save: (input: { title: string; date: string; cardio: CardioEntry }) => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();

const KINDS = ['Caminhada', 'Corrida', 'Bicicleta', 'Outra'] as const;
const kind = ref<(typeof KINDS)[number]>('Caminhada');
const other = ref('');
const name = computed(() => (kind.value === 'Outra' ? other.value.trim() : kind.value));
const minutes = ref(30);
const distance = ref(0);
const zone = ref<CardioZone | null>('z2');

const heart = ref<number | null>(null);
const peak = ref<number | null>(null);
const steps = ref<number | null>(null);
const typing = ref(false);
const NUMBERS: Array<{ label: string; model: Ref<number | null> }> = [
  { label: 'Média (bpm)', model: heart },
  { label: 'Máxima (bpm)', model: peak },
  { label: 'Passos', model: steps },
];
function whole(event: Event): number | null {
  const digits = (event.target as HTMLInputElement).value.replace(/\D/g, '');
  return digits ? Number(digits) : null;
}

const reading = ref(false);
const fromBand = ref(false);
const nothing = ref(false);
const failure = ref<'' | 'read' | 'save'>('');
async function readBand() {
  reading.value = true;
  nothing.value = false;
  failure.value = '';
  const summary = await props.read(minutes.value);
  reading.value = false;
  if (!summary) {
    failure.value = 'read';
    return;
  }
  nothing.value = summary.avgHeartRateBpm === null && !summary.steps;
  if (nothing.value) return;
  heart.value = summary.avgHeartRateBpm;
  peak.value = summary.maxHeartRateBpm;
  steps.value = summary.steps;
  if (summary.zone) zone.value = summary.zone;
  fromBand.value = true;
}
onMounted(() => {
  if (props.readNow) void readBand();
});

const readingText = computed(() => {
  if (reading.value) return 'Lendo a Fit3…';
  const parts = [
    ...(heart.value ? [`${heart.value} bpm`] : []),
    ...(steps.value ? [`${steps.value.toLocaleString('pt-BR')} passos`] : []),
  ];
  if (nothing.value && !parts.length) return `A Fit3 não trouxe nada dos últimos ${minutes.value} min`;
  if (!parts.length)
    return props.fit3 ? `A Fit3 lê os últimos ${minutes.value} min` : 'Só se você quiser';
  return parts.join(' e ');
});

/** limites que o servidor aceita, ditos antes de enviar */
const wrong = computed(() => {
  const beats = [heart.value, peak.value].filter((n): n is number => n !== null);
  if (beats.some((n) => n < 30 || n > 240)) return 'Os batimentos ficam entre 30 e 240 por minuto.';
  return failure.value && !props.busy ? (props.error ?? '') : '';
});

async function submit() {
  if (props.busy || !name.value) return;
  failure.value = '';
  if (wrong.value) return;
  const saved = await props.save({
    title: name.value,
    date: todayDateKeyLocal(),
    cardio: {
      modality: name.value,
      durationMinutes: minutes.value,
      distanceKm: distance.value || null,
      zone: zone.value,
      avgHeartRateBpm: heart.value,
      maxHeartRateBpm: peak.value,
      steps: steps.value,
      source: fromBand.value ? 'fit3_health_connect' : 'manual',
      notes: '',
    },
  });
  if (saved) emit('close');
  else failure.value = 'save';
}
</script>

<style scoped>
.form {
  display: grid;
  gap: 11px;
  min-width: 0;
}

.zones {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}

.zones button {
  display: grid;
  gap: 3px;
  align-content: end;
  justify-items: center;
  height: 64px;
  padding: 0 0 5px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0;
  color: #6b3a12;
  font: 600 0.74rem var(--font-guild-body);
}

.zones button[aria-pressed='true'] {
  border-color: #e5b65c;
  background: #4a1a0e;
  box-shadow: 0 0 0 2px #e5b65c66;
  color: #fdeec6;
}

.tp-tip {
  gap: 9px;
}

.numbers {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.numbers .lf-field {
  font-size: 0.72rem;
}
</style>
