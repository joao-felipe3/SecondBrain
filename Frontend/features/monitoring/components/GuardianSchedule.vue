<!-- Quando a tela do Guardião pode aparecer: o horário e o que muda com o cronômetro rodando. -->
<template>
  <div v-if="guardian">
    <div class="options" role="group" aria-label="Quando o Guardião pode aparecer">
      <button
        v-for="mode in MODES"
        :key="mode.id"
        type="button"
        class="option"
        :class="{ 'is-current': schedule.mode === mode.id }"
        :aria-pressed="schedule.mode === mode.id"
        :disabled="busy"
        @click="change({ mode: mode.id })"
      >
        {{ mode.label }}
      </button>
    </div>

    <div v-if="schedule.mode === 'custom'" class="line custom">
      <div class="options days" role="group" aria-label="Dias">
        <button
          v-for="day in WEEKDAYS"
          :key="day.id"
          type="button"
          class="option"
          :class="{ 'is-current': schedule.daysOfWeek.includes(day.id) }"
          :aria-label="day.long"
          :aria-pressed="schedule.daysOfWeek.includes(day.id)"
          :disabled="busy"
          @click="toggleDay(day.id)"
        >
          {{ day.short }}
        </button>
      </div>
      <label class="line">
        das
        <input
          :key="failures"
          class="field"
          type="time"
          :value="toClock(schedule.startMinute)"
          @change="changeTime('startMinute', $event)"
        />
      </label>
      <label class="line">
        às
        <input
          :key="failures"
          class="field"
          type="time"
          :value="toClock(schedule.endMinute)"
          @change="changeTime('endMinute', $event)"
        />
      </label>
    </div>
    <p class="note">{{ MODES.find(({ id }) => id === schedule.mode)?.hint }}</p>
    <p v-if="error" class="problem" role="alert">{{ error }}</p>

    <GuardianSoftBlockCard
      :soft-block="guardian.softBlock"
      @change="(softBlock) => attempt(() => updateGuardian({ softBlock }))"
    />

    <GuardianEscalationCard
      :escalation="escalation"
      :state="guardianEscalation"
      :busy="busy"
      @change="(patch) => attempt(() => updateGuardian({ escalation: patch }))"
      @release="(reason) => attempt(() => releaseGuardianEscalation(reason))"
    />
  </div>
  <p v-else class="note" role="status">Carregando o horário…</p>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import {
  useMonitoring,
  type GuardianEscalationConfig,
  type GuardianSchedule,
} from '~/composables/useMonitoring';
import { parseClock, toClock, WEEKDAYS } from '~/composables/utils/routineEditor';
import GuardianEscalationCard from '~/features/monitoring/components/GuardianEscalationCard.vue';
import GuardianSoftBlockCard from '~/features/monitoring/components/GuardianSoftBlockCard.vue';
import { useAttempt } from '~/features/monitoring/composables/useAttempt';

const MODES: ReadonlyArray<{ id: GuardianSchedule['mode']; label: string; hint: string }> = [
  {
    id: 'routine',
    label: 'No trabalho e nas aulas',
    hint: 'Segue a sua rotina. Sem trabalho nem aula nela, vale o dia todo, menos o sono. Fora do horário, o tempo conta, mas nada aparece.',
  },
  {
    id: 'custom',
    label: 'Num horário que eu escolho',
    hint: 'Fora do horário, o tempo conta, mas nada aparece.',
  },
  {
    id: 'always',
    label: 'A qualquer hora',
    hint: 'A tela da intenção pode aparecer em qualquer momento do dia.',
  },
];

const {
  guardian,
  guardianEscalation,
  loadGuardianEscalation,
  releaseGuardianEscalation,
  updateGuardian,
} = useMonitoring();
const { busy, error, failures, attempt } = useAttempt();
const schedule = computed(() => guardian.value!.schedule);
const escalation = computed<GuardianEscalationConfig>(
  () => guardian.value?.escalation ?? { enabled: false, appAction: 'minimize' },
);

onMounted(() => {
  void loadGuardianEscalation();
});

const change = (patch: Partial<GuardianSchedule>) =>
  attempt(() => updateGuardian({ schedule: { ...schedule.value, ...patch } }));

/** A semana nunca fica sem nenhum dia. */
function toggleDay(day: number) {
  const days = schedule.value.daysOfWeek;
  const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort();
  if (next.length) void change({ daysOfWeek: next });
}

function changeTime(field: 'startMinute' | 'endMinute', event: Event) {
  const minute = parseClock((event.target as HTMLInputElement).value);
  if (minute !== null) void change({ [field]: minute });
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.custom {
  gap: 0.6rem 1rem;
  font-size: 0.9rem;
}

.days {
  flex: 1 1 20rem;
}

/* no celular as três escolhas não cabem lado a lado */
html.is-phone [aria-label^='Quando'] {
  grid-auto-flow: row;
}
</style>
