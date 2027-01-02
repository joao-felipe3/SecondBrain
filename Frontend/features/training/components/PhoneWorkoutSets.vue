<!-- As séries de um exercício: as feitas, a de agora aberta com a carga e as repetições, e as que faltam. -->
<template>
  <ol ref="list" class="sets">
    <li v-for="(set, i) in exercise.sets" :key="i">
      <section v-if="i === open" class="now" :aria-label="`Série ${i + 1}`">
        <h4>
          <u>{{ i + 1 }}</u> Série {{ i + 1 }} de {{ exercise.sets.length }}
          <small>meta: {{ goalText(exercise.targetReps) }}</small>
        </h4>
        <div class="now-numbers" :class="{ 'is-single': isTimed(exercise) }">
          <PhoneWorkoutStepper
            v-if="!isTimed(exercise)"
            :model-value="set.weightKg"
            label="Carga"
            unit="kg"
            :max="1500"
            weight
            @update:model-value="$emit('weight', i, $event)"
          />
          <PhoneWorkoutStepper
            :model-value="set.reps"
            :label="isTimed(exercise) ? 'Tempo' : 'Repetições'"
            :unit="unit"
            :max="500"
            @update:model-value="$emit('patch', i, { reps: $event })"
          />
        </div>
        <div v-if="set.completed" class="lf-row">
          <button type="button" class="lf-plain is-wide" @click="$emit('undo', i)">Desfazer</button>
          <button type="button" class="lf-go" @click="$emit('choose', null)">Pronto</button>
        </div>
        <button v-else type="button" class="lf-go" @click="$emit('complete', i)">Concluir série</button>
      </section>
      <button
        v-else
        type="button"
        class="set"
        :class="{ 'is-done': set.completed }"
        @click="$emit('choose', i)"
      >
        <u>{{ set.completed ? '✓' : i + 1 }}</u>
        <b>{{ setText(exercise, set) }}</b>
        <span>{{ set.completed ? leftText(set.rir) : i === next ? 'a seguir' : 'a fazer' }}</span>
      </button>
    </li>
  </ol>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { WorkoutExerciseLog, WorkoutSetLog } from '../training.types';
import { goalText, isTimed, leftText, repUnit, setText } from '../phoneTraining';
import PhoneWorkoutStepper from './PhoneWorkoutStepper.vue';

const props = defineProps<{
  exercise: WorkoutExerciseLog;
  /** a série aberta, ou -1 durante o descanso */
  open: number;
  /** a próxima por fazer */
  next: number;
}>();
defineEmits<{
  choose: [index: number | null];
  patch: [index: number, change: Partial<WorkoutSetLog>];
  weight: [index: number, weightKg: number];
  complete: [index: number];
  undo: [index: number];
}>();

const unit = computed(() => repUnit(props.exercise.targetReps));

// com muitas séries, a que abriu pode estar fora da vista
const list = ref<HTMLElement | null>(null);
watch(
  () => props.open,
  async () => {
    await nextTick();
    list.value?.querySelector('.now')?.scrollIntoView?.({ block: 'nearest' });
  },
);
</script>

<style scoped>
.sets {
  display: grid;
  flex: none;
  gap: 8px;
}

.set {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  min-height: 44px;
  padding: 0 11px;
  border: 1.25px solid #c9a46a;
  border-radius: 10px;
  background: #fffaf0aa;
  color: #3a2412;
  font-size: 0.88rem;
  text-align: left;
}

.sets u {
  display: grid;
  flex: none;
  place-items: center;
  width: 25px;
  height: 25px;
  border: 1.6px solid #8a5f2c;
  border-radius: 50%;
  background: #fff7e2;
  color: #6b3a12;
  font: 700 0.76rem/1 var(--font-guild-body);
  text-decoration: none;
}

.set b {
  font-weight: 500;
}

.set span {
  margin-left: auto;
  color: #6d4c2c;
  font-size: 0.75rem;
}

.set.is-done {
  border-color: #7fa580;
  background: #dfe9d2aa;
}

.set.is-done b {
  font-weight: 700;
}

.set.is-done u {
  border-color: #1f4428;
  background: #4b8a55;
  color: #fff6dc;
}

.now {
  padding: 10px 11px 13px;
  border: 1.5px solid #9a3524;
  border-radius: 12px;
  background: #f8dfc9b0;
  box-shadow:
    0 0 0 3px #e0552f1c,
    0 3px 8px #46280a33;
}

.now h4 {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0;
  color: #7a2416;
  font: 700 0.86rem var(--font-guild-body);
}

.now u {
  border: 2px solid #e5b65c;
  background: #b5301c;
  color: #fff0cf;
}

.now small {
  margin-left: auto;
  color: #6d4c2c;
  font-size: 0.74rem;
  font-weight: 500;
}

.now-numbers {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin: 9px 0 11px;
}

.now-numbers.is-single {
  grid-template-columns: 1fr;
}

.now > .lf-go {
  width: 100%;
  min-height: 50px;
  font-size: 0.98rem;
}

@media (max-height: 780px) {
  .sets {
    --stepper: 62px;
    gap: 7px;
  }

  .set {
    min-height: 40px;
  }
}
</style>
