<!-- O que se usa de vez em quando num exercício: o esforço da última série, séries a mais ou a menos e tirá-lo. -->
<template>
  <PhoneAcademyBottom :title="exercise.name" @close="$emit('close')">
    <template v-if="rated >= 0">
      <p class="lf-small">Esforço da série {{ rated + 1 }}, de 1 a 10 (RPE)</p>
      <PhoneAcademySeg
        :model-value="String(exercise.sets[rated]!.rpe ?? '')"
        :options="EFFORTS"
        label="Esforço da última série"
        @update:model-value="rate"
      />
    </template>
    <div class="lf-row">
      <button type="button" class="lf-plain is-wide" @click="change(grown)">+ Série</button>
      <button
        type="button"
        class="lf-plain is-wide"
        :disabled="exercise.sets.length < 2 || exercise.sets.at(-1)!.completed"
        @click="change(exercise.sets.slice(0, -1))"
      >
        − Série
      </button>
    </div>
    <button type="button" class="lf-plain" @click="rest">
      Descansar {{ durationText(exercise.restSeconds) }}
    </button>
    <button type="button" class="lf-plain is-danger" @click="$emit('remove')">Tirar do treino</button>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { WorkoutExerciseLog, WorkoutSetLog } from '../training.types';
import { durationText } from '../phoneTraining';
import { buildNextSet } from '../trainingSession.utils';

const props = defineProps<{ exercise: WorkoutExerciseLog }>();
const emit = defineEmits<{ close: []; update: [sets: WorkoutSetLog[]]; rest: []; remove: [] }>();

const EFFORTS = ['5', '6', '7', '8', '9', '10'].map((n) => ({ id: n, label: n }));

/** a última série concluída */
const rated = computed(() => props.exercise.sets.map((set) => set.completed).lastIndexOf(true));
const grown = computed(() => [...props.exercise.sets, buildNextSet(props.exercise)]);

function rate(value: string) {
  emit(
    'update',
    props.exercise.sets.map((set, i) => (i === rated.value ? { ...set, rpe: Number(value) } : set)),
  );
}
function change(sets: WorkoutSetLog[]) {
  emit('update', sets);
  emit('close');
}
function rest() {
  emit('rest');
  emit('close');
}
</script>
