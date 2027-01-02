<!-- A ficha de um exercício: o recorde, como fazer, o que usa e o que serve no lugar dele. -->
<template>
  <PhoneAcademyBottom :title="exercise.name" @close="$emit('close')">
    <p class="lf-small sub">{{ capital(muscles) }}</p>
    <div v-if="record" class="tp-tip mark">
      <PhoneTrainingMedal name="plants" />
      <span>
        <strong>{{ recordView(record).best }}</strong> {{ recordText }}<br />
        {{ plural(record.sessionsCount, 'treino', 'treinos') }} com ele, o último em
        {{ formatShortDate(record.lastDate) }}
      </span>
    </div>
    <template v-if="exercise.notes">
      <p class="tp-label">Como fazer</p>
      <p class="lf-text">{{ exercise.notes }}</p>
    </template>
    <template v-for="group in groups" :key="group.label">
      <p class="tp-label">{{ group.label }}</p>
      <ul class="tp-tags">
        <li v-for="word in group.words" :key="word">{{ word }}</li>
      </ul>
    </template>
    <div class="lf-row">
      <button type="button" class="lf-plain is-wide is-danger" :disabled="busy" @click="$emit('remove')">
        Remover
      </button>
      <button type="button" class="lf-plain is-wide edit" :disabled="busy" @click="$emit('edit')">
        Editar
      </button>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import { capital, muscleText, plural, recordView } from '../phoneTrainingPages';
import type { ExerciseItem, ExerciseRecordStat } from '../training.types';
import PhoneTrainingMedal from './PhoneTrainingMedal.vue';

const props = defineProps<{ exercise: ExerciseItem; record?: ExerciseRecordStat; busy: boolean }>();
defineEmits<{ close: []; edit: []; remove: [] }>();

// o servidor só guarda o dia da maior carga, e não o da maior repetição
const recordText = computed(() =>
  props.record?.maxWeightKg
    ? `é o recorde, de ${formatShortDate(props.record.maxWeightDate)}`
    : 'é o recorde',
);
const muscles = computed(() =>
  muscleText([props.exercise.muscleGroup, ...props.exercise.secondaryMuscles]),
);
const groups = computed(() =>
  [
    { label: 'Usa', words: props.exercise.equipment },
    { label: 'No lugar dele', words: props.exercise.substitutes },
  ].filter((group) => group.words.length),
);
</script>

<style scoped>
.sub {
  margin-top: -8px;
}

.mark {
  gap: 17px;
  padding-left: 16px;
  --medal: 40px;
}

.edit {
  flex: 1.6;
}
</style>
