<!-- A folha de um treino marcado: feito ou pulado, mudar de dia, reservar na Agenda, remover e treinar. -->
<template>
  <PhoneAcademyBottom :title="session.title" @close="$emit('close')">
    <p class="lf-small sub">{{ sub }}</p>
    <PhoneTrainingPlan :exercises="session.plannedExercises" :shown="5" />
    <PhoneAcademySeg
      :model-value="status"
      :options="STATUSES"
      label="Como ficou este treino"
      :disabled="busy"
      @update:model-value="(value) => act(() => $emit('status', value))"
    />

    <template v-if="status === 'planned'">
      <template v-if="days.some((day) => !day.past)">
        <p class="tp-label">Mudar de dia</p>
        <PhoneTrainingDays
          :model-value="session.date"
          :days="days"
          label="Mudar de dia"
          :disabled="busy"
          @update:model-value="move"
        />
      </template>
      <PhoneTrainingRest :advice="advice" :busy="busy" @move="move" />
      <div class="tp-tip agenda">
        <CalendarCheck
          v-if="session.routineCommitmentId"
          :size="19"
          color="#3f7f4c"
          aria-hidden="true"
        />
        <CalendarClock v-else :size="19" color="#8a5f2c" aria-hidden="true" />
        <span>{{
          session.routineCommitmentId ? 'Horário reservado na Agenda' : 'Ainda não está na Agenda'
        }}</span>
        <button type="button" class="lf-plain" :disabled="busy" @click="act(() => $emit('reserve'))">
          {{ session.routineCommitmentId ? 'Atualizar' : 'Reservar' }}
        </button>
      </div>
    </template>

    <p v-if="acted && !busy && error" class="lf-notice is-error" role="alert">{{ error }}</p>
    <div class="lf-row">
      <button type="button" class="lf-plain is-wide is-danger" :disabled="busy" @click="remove">
        Remover
      </button>
      <button v-if="status === 'planned'" type="button" class="lf-go start" @click="$emit('start')">
        <Play :size="14" fill="currentColor" aria-hidden="true" />Treinar agora
      </button>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { CalendarCheck, CalendarClock, Play } from 'lucide-vue-next';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import { hourText } from '../phoneTraining';
import { restAdvice, type WeekDay } from '../phoneTrainingPages';
import { SESSION_KIND_LABELS, type MicrocycleSession } from '../training.types';
import PhoneTrainingDays from './PhoneTrainingDays.vue';
import PhoneTrainingPlan from './PhoneTrainingPlan.vue';
import PhoneTrainingRest from './PhoneTrainingRest.vue';

type Status = 'planned' | 'done' | 'skipped';
const props = defineProps<{
  session: MicrocycleSession;
  days: WeekDay[];
  busy: boolean;
  error: string | null;
}>();
const emit = defineEmits<{
  close: [];
  start: [];
  status: [status: Status];
  move: [date: string];
  reserve: [];
  remove: [];
}>();

const STATUSES = [
  { id: 'planned', label: 'Marcado' },
  { id: 'done', label: 'Feito' },
  { id: 'skipped', label: 'Pulei' },
] as const;
const status = computed<Status>(() =>
  props.session.status === 'rescheduled' ? 'planned' : props.session.status,
);

const sub = computed(() => {
  const { session } = props;
  const day = props.days.find((d) => d.key === session.date);
  const name = day?.today ? 'Hoje' : (day?.name ?? '');
  const kind = SESSION_KIND_LABELS[session.kind].toLowerCase();
  return `${name} às ${hourText(session.plannedMinute)} · ${kind} · ${session.durationMinutes} min`;
});
const advice = computed(() =>
  restAdvice(
    props.session,
    props.days.flatMap((day) => day.sessions),
    props.days,
  ),
);

/** o erro da página só interessa aqui depois de tocar em algo */
const acted = ref(false);
function act(run: () => void) {
  acted.value = true;
  run();
}
const move = (date: string) => act(() => emit('move', date));
const remove = () => act(() => emit('remove'));
</script>

<style scoped>
.sub {
  margin-top: -8px;
}

.start {
  flex: 1.7;
}

.agenda {
  padding: 5px 5px 5px 11px;
  border-color: #a67e48;
  background: #fffaf0;
}
</style>
