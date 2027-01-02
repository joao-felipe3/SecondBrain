<!-- As metas em faixas: as de todo dia e, se a pessoa quiser, outras para o dia de treino e o de descanso. -->
<template>
  <PhoneAcademyBottom title="Metas em faixas" close-text="" @close="$emit('close')">
    <p class="lf-small sub">Só você muda. O app não cria nem reduz metas.</p>
    <PhoneAcademySeg v-model="bucket" :options="BUCKETS" label="Para qual dia" />
    <div class="ranges">
      <div v-for="field in RANGE_FIELDS" :key="`${bucket}-${field.key}`" role="group">
        <span>{{ field.label }}<small v-if="field.key !== 'kcal'"> (g)</small></span>
        <input
          :value="shown(field.key, 'min')"
          class="lf-input"
          inputmode="decimal"
          placeholder="–"
          :aria-label="`${field.label}, no mínimo`"
          @change="type(field.key, 'min', $event)"
        />
        <em>a</em>
        <input
          :value="shown(field.key, 'max')"
          class="lf-input"
          inputmode="decimal"
          placeholder="–"
          :aria-label="`${field.label}, no máximo`"
          @change="type(field.key, 'max', $event)"
        />
      </div>
    </div>
    <p v-if="bucket !== 'defaultRanges' && !hasRange(draft[bucket])" class="lf-small">
      Em branco, valem as faixas de todo dia.
    </p>
    <div class="tp-pair">
      <label class="lf-field">
        Vale desde
        <input v-model="draft.effectiveFrom" type="date" class="lf-input" />
      </label>
      <label class="lf-field">
        Quem definiu
        <input
          v-model="draft.prescribedBy"
          class="lf-input"
          maxlength="100"
          autocomplete="off"
          placeholder="Ex.: nutricionista"
        />
      </label>
    </div>
    <p v-if="crossed" class="lf-notice is-error" role="alert">
      {{ crossed }}: o mínimo está maior que o máximo.
    </p>
    <p v-else-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <div class="lf-row">
      <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
      <button type="button" class="lf-go" :disabled="busy || !!crossed" @click="submit">Guardar</button>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import {
  todayDateKeyLocal,
  type MacroTargetRanges,
  type NutritionTargetSettings,
} from '../kitchen.types';
import {
  buildTargets,
  cloneRanges,
  hasRange,
  parseNumber,
  RANGE_FIELDS,
  type TargetBucket,
} from '../phoneHousePages';

const props = defineProps<{
  targets: NutritionTargetSettings | null;
  busy: boolean;
  error: string | null;
  save: (targets: NutritionTargetSettings) => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();

const BUCKETS: Array<{ id: TargetBucket; label: string }> = [
  { id: 'defaultRanges', label: 'Todo dia' },
  { id: 'trainingDayRanges', label: 'Com treino' },
  { id: 'restDayRanges', label: 'Descanso' },
];
const bucket = ref<TargetBucket>('defaultRanges');
const draft = reactive({
  effectiveFrom: props.targets?.effectiveFrom || todayDateKeyLocal(),
  prescribedBy: props.targets?.prescribedBy ?? '',
  defaultRanges: cloneRanges(props.targets?.defaultRanges),
  trainingDayRanges: cloneRanges(props.targets?.trainingDayRanges),
  restDayRanges: cloneRanges(props.targets?.restDayRanges),
});

type Field = keyof MacroTargetRanges;
const shown = (key: Field, bound: 'min' | 'max') =>
  String(draft[bucket.value][key][bound] ?? '').replace('.', ',');
function type(key: Field, bound: 'min' | 'max', event: Event) {
  const field = event.target as HTMLInputElement;
  const value = parseNumber(field.value);
  draft[bucket.value][key][bound] = value === null ? null : Math.min(10_000, value);
  // o que não virou número volta a ficar em branco
  field.value = shown(key, bound);
}

const crossed = computed(() => {
  for (const { id, label: day } of BUCKETS) {
    for (const { key, label } of RANGE_FIELDS) {
      const { min, max } = draft[id][key];
      if (min !== null && max !== null && min > max) {
        return id === bucket.value ? label : `${day}, ${label.toLowerCase()}`;
      }
    }
  }
  return '';
});

async function submit() {
  const targets = buildTargets({
    ...draft,
    effectiveFrom: draft.effectiveFrom || todayDateKeyLocal(),
  });
  if (await props.save(targets)) emit('close');
}
</script>

<style scoped>
.sub {
  margin-top: -6px;
}

.ranges {
  display: grid;
  gap: 7px;
}

.ranges > div {
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr) 14px minmax(0, 1fr);
  gap: 7px;
  align-items: center;
  font-size: 0.83rem;
  font-weight: 500;
}

.ranges small {
  color: #6d4c2c;
  font-size: 0.74rem;
  font-weight: 400;
}

.ranges em {
  color: #6d4c2c;
  font-style: normal;
  text-align: center;
}

.ranges .lf-input {
  min-height: 44px;
  padding-block: 5px;
  text-align: center;
}

.tp-pair {
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
}

.tp-pair .lf-field,
.tp-pair .lf-input {
  min-width: 0;
}

.tp-pair [type='date'] {
  padding-inline: 8px;
}
</style>
