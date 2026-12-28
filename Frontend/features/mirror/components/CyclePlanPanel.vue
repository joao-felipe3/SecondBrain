<template>
  <EvolutionPanel title="Estou seguindo o meu plano?" state="ready">
    <div class="plan">
      <WeekFitCard v-if="!editing" />
      <p v-if="!read && !failed" class="hint">Abrindo o plano…</p>
      <p v-else-if="!read" class="hint" role="status">
        Não foi possível ler agora.
        <button type="button" class="link" @click="load">Tentar de novo</button>
      </p>
      <CyclePlanForm v-else-if="editing" @close="editing = false" />

      <div v-else-if="!plan" class="block">
        <h4>Um plano de algumas semanas</h4>
        <p>
          Escolha um projeto para vir primeiro por 4, 6 ou 8 semanas, com uma meta de horas. O resto
          segue em ritmo de manutenção.
        </p>
        <div class="actions">
          <button type="button" class="btn" @click="editing = true">Montar um plano</button>
        </div>
      </div>

      <template v-else>
        <div v-if="plan.over" class="block">
          <h4>O plano terminou</h4>
          <p>
            Foram {{ plan.weeks }} semanas, de {{ weekLabel(plan) }}, com {{ averageText(plan) }} por
            semana em média.
          </p>
          <CyclePlanNumbers :numbers="plan.total" />
        </div>
        <div v-else class="block">
          <h4>
            Semana {{ plan.week }} de {{ plan.weeks
            }}<template v-if="intensityTag"> · {{ intensityTag }}</template>
          </h4>
          <p class="hint">{{ weekLabel(plan.current) }}. O plano vai até {{ dayLabel(plan.to) }}.</p>
          <div v-for="{ role, side } in sides" :key="role" class="card">
            <span class="hint">
              {{ role }}<template v-if="side.workType"> · {{ workTypeTitle(side.workType) }}</template>
            </span>
            <strong>{{ sideName(side) }}</strong>
            <span class="track" aria-hidden="true">
              <span class="fill" :style="{ width: `${progressPercent(side)}%` }"></span>
            </span>
            <span>{{ progressText(side) }}</span>
          </div>
          <p v-if="goalNote" class="hint">{{ goalNote }}</p>

          <div class="card rhythm-card">
            <span class="hint">Ritmo e recuperação</span>
            <p>
              Blocos Maker nesta semana: <strong>{{ plan.makerBlocks ?? 0 }}</strong> · sugestão de
              {{ plan.makerMinutes ?? 90 }} min
            </p>
            <p v-if="recoveryDaysLabel" class="hint">
              Dias fixos de recuperação: {{ recoveryDaysLabel }}.
            </p>
            <p v-if="plan.recoveryToday" class="active">
              Hoje é dia de recuperação deliberada (capacidade em 50%).
            </p>
            <div class="actions">
              <button
                v-if="plan.recoveryToday || plan.currentIntensity === 'light'"
                type="button"
                class="btn"
                @click="openRecovery()"
              >
                Fazer Quest de Recuperação
              </button>
              <button
                type="button"
                class="link"
                :disabled="busy"
                @click="toggleTodayRecovery(!plan.recoveryToday)"
              >
                {{ plan.recoveryToday ? 'Tirar hoje da recuperação' : 'Marcar hoje como recuperação' }}
              </button>
            </div>
          </div>

          <p v-if="plan.habit">
            {{ plan.habit.name ?? 'Hábito apagado' }}: {{ plan.habit.done }}
            {{ plan.habit.done === 1 ? 'vez' : 'vezes' }} nesta semana.
          </p>
          <p v-if="plan.others" class="hint">Fora do plano: {{ duration(plan.others) }} nesta semana.</p>
          <CyclePlanNumbers :numbers="plan.current" />
        </div>

        <div v-if="plan.history.length > 1" class="block">
          <h4>Semanas</h4>
          <ul>
            <li v-for="(week, index) in plan.history" :key="week.from" class="row">
              <span>
                {{ index + 1 }}ª · {{ weekLabel(week)
                }}<template v-if="hasWaves && week.intensity">
                  · {{ INTENSITY_SHORT[week.intensity] }}</template
                >
              </span>
              <strong>{{ duration(week.minutes) }}</strong>
            </li>
          </ul>
        </div>

        <p v-if="!plan.over && isOn('cycle-plan')" class="hint">
          As tarefas do plano sobem um pouco no Plano do dia, até a meta da semana.
          <WhyLink id="cycle-plan" />
        </p>

        <div v-if="stopping" class="actions" role="group" aria-label="Parar o plano?">
          <span>Parar o plano? O que você fez continua no diário.</span>
          <button type="button" class="btn" :disabled="busy" @click="stop">Parar</button>
          <button type="button" class="link" @click="stopping = false">Continuar com ele</button>
        </div>
        <div v-else class="actions">
          <button v-if="plan.over" type="button" class="btn" :disabled="busy" @click="repeat">
            Repetir
          </button>
          <button type="button" :class="plan.over ? 'link' : 'btn'" @click="editing = true">
            Mudar
          </button>
          <button type="button" class="link" @click="stopping = true">Parar</button>
        </div>
        <p v-if="failed" class="hint" role="status">
          Não foi possível guardar agora. Confira se os projetos do plano continuam abertos.
        </p>
      </template>
    </div>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import {
  cyclePlan as plan,
  loadCyclePlan,
  saveCyclePlan,
  setCycleRecoveryDay,
  stopCyclePlan,
} from '~/composables/useCyclePlan';
import { useRecovery } from '~/composables/useRecovery';
import { useSuggestions } from '~/composables/useSuggestions';
import { workTypeTitle } from '~/composables/utils/workType';
import { duration } from '~/features/journal/utils/journal';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import CyclePlanForm from '~/features/mirror/components/CyclePlanForm.vue';
import CyclePlanNumbers from '~/features/mirror/components/CyclePlanNumbers.vue';
import WeekFitCard from '~/features/mirror/components/WeekFitCard.vue';
import {
  INTENSITY_LABEL,
  INTENSITY_SHORT,
  averageText,
  isUniformKinds,
  progressPercent,
  progressText,
  recoveryWeekdaysText,
  repeatInput,
  sideName,
  weekGoalNote,
} from '~/features/mirror/utils/cyclePlan';
import { dayLabel, weekLabel } from '~/features/mirror/utils/load';

const { isOn } = useSuggestions();
const { open: openRecovery } = useRecovery();
const read = ref(false);
const failed = ref(false);
const editing = ref(false);
const stopping = ref(false);
const busy = ref(false);

const sides = computed(() => {
  if (!plan.value) return [];
  const { main, support } = plan.value;
  return [{ role: 'Principal', side: main }, ...(support ? [{ role: 'Apoio', side: support }] : [])];
});

const hasWaves = computed(() => !isUniformKinds(plan.value?.weekKinds));
const intensityTag = computed(() => {
  const intensity = plan.value?.currentIntensity;
  if (!intensity) return '';
  return hasWaves.value || intensity !== 'medium' ? INTENSITY_LABEL[intensity] : '';
});
const goalNote = computed(() => (plan.value ? weekGoalNote(plan.value) : ''));
const recoveryDaysLabel = computed(() => recoveryWeekdaysText(plan.value?.recoveryWeekdays));

async function load() {
  failed.value = false;
  read.value = await loadCyclePlan();
  failed.value = !read.value;
}

async function send(request: () => Promise<boolean>) {
  busy.value = true;
  failed.value = !(await request());
  busy.value = false;
}
const repeat = () => send(() => saveCyclePlan(repeatInput(plan.value!)));
const toggleTodayRecovery = (active: boolean) => send(() => setCycleRecoveryDay(active));
async function stop() {
  await send(stopCyclePlan);
  stopping.value = false;
}

onMounted(load);
</script>

<style scoped src="./mirrorPanel.css"></style>
<style scoped>
.plan {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  margin-top: 0.5rem;
}
.track {
  height: 14px;
  overflow: hidden;
  border: 1px solid var(--evo-line, #0a0709);
  border-radius: 3px;
  background: var(--evo-field, #120d0f);
}
.fill {
  display: block;
  height: 100%;
  background: linear-gradient(#ffe9b0, #d99a3c 45%, #9c5f1d);
}
</style>
