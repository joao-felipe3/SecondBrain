<!--
  A semana de treino no celular: os sete dias numa linha do tempo, com o treino de hoje aberto. Tocar num treino abre a
  folha dele (feito, pulado, mudar de dia, reservar na Agenda).
-->
<template>
  <PhoneAcademyPage
    title="Semana"
    :sub="sub"
    art="training-week"
    back-label="Voltar ao Campo de Treino"
    @close="$emit('close')"
  >
    <div class="tp-nav">
      <button type="button" aria-label="Semana anterior" :disabled="busy" @click="stepWeek(-1)">
        ‹
      </button>
      <p>
        <strong>{{ weekRange(weekStart) }}</strong>
        <span class="lf-small">{{ weekLabel(microcycle, weekStart, todayMondayKey()) }}</span>
      </p>
      <button type="button" aria-label="Próxima semana" :disabled="busy" @click="stepWeek(1)">›</button>
    </div>

    <p v-if="!microcycle" class="lf-text">
      {{
        loading || busy
          ? 'Buscando a sua semana…'
          : 'A semana não carregou. Veja a internet e tente de novo.'
      }}
    </p>
    <ol v-else class="line">
      <template v-for="day in days" :key="day.key">
        <li v-if="!day.sessions.length" class="rest">
          <PhoneTrainingShield tone="rest" />
          <span>{{ day.today ? 'Hoje' : day.name }} · descanso</span>
          <button type="button" :aria-label="`Novo treino ${onDay(day.key)}`" @click="newOn = day.key">
            <i aria-hidden="true">+</i>
          </button>
        </li>
        <li v-for="item in day.sessions" :key="item.id" :class="{ now: item === current }">
          <button type="button" class="line-day" @click="openId = item.id">
            <PhoneTrainingShield :tone="tone(item, day)" :cardio="item.kind === 'cardio'" />
            <span class="line-words">
              <small v-if="item === current">Hoje às {{ hourText(item.plannedMinute) }}</small>
              <strong>{{ item.title }}</strong>
              <small v-if="item !== current">{{ when(item, day) }}</small>
            </span>
            <em v-if="ENDED[item.status]">{{ ENDED[item.status] }}</em>
            <span v-else class="tp-go" aria-hidden="true">›</span>
          </button>
          <template v-if="item === current">
            <PhoneTrainingPlan :exercises="item.plannedExercises" />
            <div class="lf-row">
              <button type="button" class="lf-go" @click="$emit('start', item)">
                <Play :size="14" fill="currentColor" aria-hidden="true" />
                {{ gym.activeDraft.value?.microcycleSessionId === item.id ? 'Continuar' : 'Treinar' }}
              </button>
              <button type="button" class="lf-plain" @click="openId = item.id">Mudar dia</button>
            </div>
            <p v-if="energy" class="energy"><PhoneHourglass />{{ energy }}</p>
          </template>
        </li>
      </template>
    </ol>

    <template #foot>
      <button type="button" class="lf-plain" :disabled="!microcycle" @click="newOn = firstFree">
        + Novo treino
      </button>
    </template>

    <PhoneTrainingSession
      v-if="open"
      :session="open"
      :days="days"
      :busy="busy"
      :error="error"
      @close="openId = ''"
      @start="$emit('start', open)"
      @status="(status) => updateSession(open!.id, { status })"
      @move="(date) => move(open!.id, date)"
      @reserve="reserveSessionInRoutine(open.id)"
      @remove="removeOpen"
    />
    <PhoneTrainingSessionForm
      v-if="newOn"
      :date="newOn"
      :days="days"
      :exercises="exercises"
      :intensity="microcycle?.weekIntensity ?? 'medium'"
      :busy="busy"
      :error="error"
      :save="addSession"
      @close="newOn = ''"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Play } from 'lucide-vue-next';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import { todayDateKeyLocal, todayMondayKey } from '~/features/home/kitchen.types';
import type { Training } from '../composables/useTraining';
import type { TrainingGym } from '../composables/useTrainingSession';
import { hourText } from '../phoneTraining';
import {
  energyLine,
  onDay,
  plural,
  weekDays,
  weekLabel,
  weekRange,
  type WeekDay,
} from '../phoneTrainingPages';
import type { MicrocycleSession, TrainingSessionStatus } from '../training.types';
import PhoneHourglass from './PhoneHourglass.vue';
import PhoneTrainingPlan from './PhoneTrainingPlan.vue';
import PhoneTrainingSession from './PhoneTrainingSession.vue';
import PhoneTrainingSessionForm from './PhoneTrainingSessionForm.vue';
import PhoneTrainingShield, { type ShieldTone } from './PhoneTrainingShield.vue';
import './PhoneTrainingPages.css';

const props = defineProps<{ training: Training; gym: TrainingGym }>();
defineEmits<{ close: []; start: [session: MicrocycleSession] }>();

const {
  weekStart,
  microcycle,
  exercises,
  dayImpact,
  loading,
  busy,
  error,
  lastRecoveryAlert,
  stepWeek,
  addSession,
  updateSession,
  rescheduleSession,
  reserveSessionInRoutine,
  deleteSession,
} = props.training;

const ENDED: Partial<Record<TrainingSessionStatus, string>> = { done: 'feito', skipped: 'pulado' };

const today = todayDateKeyLocal();
const days = computed(() => weekDays(microcycle.value, weekStart.value, today));
const sessions = computed(() => days.value.flatMap((day) => day.sessions));
const isOpen = (session: MicrocycleSession) => !ENDED[session.status];
/** o treino de hoje que ainda falta: fica aberto na linha do tempo */
const current = computed(() => days.value.find((day) => day.today)?.sessions.find(isOpen));
const energy = computed(() => energyLine(dayImpact.value));

const sub = computed(() => {
  const marked = sessions.value.filter((s) => s.status !== 'skipped');
  if (!marked.length) return 'Nenhum treino marcado';
  const done = marked.filter((s) => s.status === 'done').length;
  return `${done} de ${plural(marked.length, 'treino feito', 'treinos feitos')}`;
});

function tone(session: MicrocycleSession, day: WeekDay): ShieldTone {
  if (session.status === 'skipped') return 'rest';
  if (session.status === 'done') return 'done';
  return day.today ? 'now' : 'planned';
}
const when = (session: MicrocycleSession, day: WeekDay) =>
  `${day.today ? 'Hoje' : day.name}${isOpen(session) ? ` às ${hourText(session.plannedMinute)}` : ''} · ${session.durationMinutes} min`;

const openId = ref('');
const open = computed(() => sessions.value.find((s) => s.id === openId.value));

/** o dia em que o treino novo começa marcado: vazio quando o formulário está fechado */
const newOn = ref('');
const firstFree = computed(() => {
  const free = days.value.find((day) => !day.past && !day.sessions.length);
  return (free ?? days.value.find((day) => !day.past) ?? days.value[0]!).key;
});

async function move(id: string, date: string) {
  await rescheduleSession(id, date);
  // o cuidado com o descanso já aparece na folha, em palavras simples
  lastRecoveryAlert.value = null;
}

async function removeOpen() {
  const session = open.value;
  if (!session) return;
  const sure = await askConfirm({
    title: 'Remover este treino?',
    message: `"${session.title}" sai da semana.`,
    confirmText: 'Remover',
    danger: true,
  });
  if (sure && (await deleteSession(session.id))) openId.value = '';
}
</script>

<style scoped>
.line {
  position: relative;
  display: grid;
  gap: 5px;
  --peg-fill: #f6e7c4;
  --peg-rim: #b9935a;
  --peg-leaf: #8a6a44;
}

/* o fio que costura os dias */
.line::before {
  content: '';
  position: absolute;
  top: 20px;
  bottom: 20px;
  left: 19px;
  border-left: 2px dashed #c9a46a;
}

.line li {
  position: relative;
}

.line .shield {
  width: 40px;
  height: 40px;
}

.line-day,
.rest {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr) auto;
  gap: 11px;
  align-items: center;
  width: 100%;
  padding: 3px 0;
  color: inherit;
  text-align: left;
}

.line-day strong {
  display: block;
  font-size: 0.88rem;
  font-weight: 600;
  line-height: 1.24;
  overflow-wrap: anywhere;
}

.line-day small {
  color: #6d4c2c;
  font-size: 0.74rem;
}

.line-day em {
  color: #8a5f2c;
  font-size: 0.74rem;
  font-style: normal;
}

.tp-go {
  color: #8a5f2c;
  font-size: 1.15rem;
}

.rest {
  padding: 0;
  color: #7c5c36;
  font-size: 0.8rem;
}

.rest .shield {
  height: 50px;
  margin-block: -10px;
}

.rest button {
  display: grid;
  place-items: center;
  width: 44px;
  margin: -4px -7px -4px 0;
}

.rest i {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 1.4px dashed #b9935a;
  border-radius: 50%;
  color: #8a5f2c;
  font: normal 600 1rem/1 var(--font-guild-body);
}

.now {
  display: grid;
  gap: 8px;
  margin: 1px 0;
  padding: 7px 11px 11px;
  border: 1.5px solid #9a3524;
  border-radius: 12px;
  background: #f8dfc9;
  box-shadow:
    0 0 0 3px #e0552f1c,
    0 3px 8px #46280a33;
}

.now .line-day {
  width: calc(100% + 11px);
  margin-left: -11px;
}

.now .line-day small {
  color: #8a3a20;
  font-weight: 600;
}

.now .line-day strong {
  font-size: 0.95rem;
}

.now .shield {
  height: 44px;
}

.energy {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 2px;
  padding-top: 7px;
  border-top: 1px solid #c9857088;
  color: #6d4c2c;
  font-size: 0.74rem;
  --glass: 21px;
}

@media (max-height: 780px) {
  .line {
    gap: 1px;
  }

  .line .shield {
    height: 33px;
  }

  .line .rest .shield {
    height: 44px;
    margin-block: -11px;
  }

  .now {
    gap: 6px;
    padding: 4px 11px 9px;
  }

  .rest button {
    margin-block: -9px;
  }
}
</style>
