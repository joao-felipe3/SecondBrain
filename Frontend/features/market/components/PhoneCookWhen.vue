<!-- O dia, a hora e a duração de cozinhar, com a reserva na rotina. -->
<template>
  <PhoneAcademyBottom title="Quando cozinhar" close-text="" @close="$emit('close')">
    <p class="lf-small">Para as refeições de {{ weekRange(plan.weekStart) }}</p>
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <PhoneTrainingDays v-model="date" :days="days" label="Dia de cozinhar" :any-day="over" />
    <div class="tp-pair">
      <label class="lf-field">
        Começa às
        <input v-model="time" class="lf-input" type="time" required />
      </label>
      <PhoneWorkoutStepper
        v-model="minutes"
        label="Duração"
        unit="minutos"
        :min="15"
        :max="360"
        :step="15"
      />
    </div>
    <p v-if="plan.routineCommitmentId" class="lf-notice">
      Já está na sua rotina. O horário muda lá também.
    </p>
    <label v-else class="lf-switch is-boxed reserve">
      <span>
        Reservar na rotina
        <small class="lf-small">O app não marca outra coisa nesse horário.</small>
      </span>
      <input v-model="reserve" type="checkbox" role="switch" />
    </label>
    <div class="lf-row">
      <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
      <button type="button" class="lf-go" :disabled="busy || !time || !date" @click="save">
        Guardar
      </button>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { formatMinuteOfDay, todayDateKeyLocal } from '~/features/home/kitchen.types';
import PhoneTrainingDays from '~/features/training/components/PhoneTrainingDays.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import PhoneWorkoutStepper from '~/features/training/components/PhoneWorkoutStepper.vue';
import { weekRange } from '~/features/training/phoneTrainingPages';
import type { useMarketMarks } from '../composables/useMarketMarks';
import type { useMarketPrep } from '../composables/useMarketPrep';
import type { BatchPrepPlan } from '../market.types';
import { cookDays } from '../phoneMarket';

const props = defineProps<{
  plan: BatchPrepPlan;
  market: ReturnType<typeof useMarketPrep>;
  marks: ReturnType<typeof useMarketMarks>;
}>();
const emit = defineEmits<{ close: [] }>();
const { busy, error, generatePrepPlan, reservePrepBlock } = props.market;
error.value = null;

const days = cookDays(props.plan.weekStart, props.plan.prepDate, todayDateKeyLocal());
/** a semana inteira já passou: qualquer dia vale, para anotar o que foi feito */
const over = days.every((day) => day.past);
const saved = days.find((day) => day.key === props.plan.prepDate && (over || !day.past));
const date = ref((saved ?? days.find((day) => !day.past))?.key ?? '');
const time = ref(formatMinuteOfDay(props.plan.startMinute));
const minutes = ref(props.plan.durationMinutes);
const reserve = ref(true);

async function save() {
  const [hour = 0, minute = 0] = time.value.split(':').map(Number);
  const payload = {
    prepDate: date.value,
    startMinute: hour * 60 + minute,
    durationMinutes: minutes.value,
  };
  // o dia muda o que vai para a geladeira ou para o congelador: os passos e os lembretes são refeitos junto
  const ok = await props.marks.enqueue(async () => {
    if (!(await generatePrepPlan(payload))) return false;
    if (!reserve.value && !props.plan.routineCommitmentId) return true;
    return !!(await reservePrepBlock(payload));
  });
  if (ok) emit('close');
}
</script>

<style scoped>
.tp-pair {
  align-items: end;
}

.reserve {
  padding-block: 8px;
}
</style>
