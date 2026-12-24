<template>
  <section class="plan" aria-label="Plano">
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
        Escolha um projeto para vir primeiro por 4, 6 ou 8 semanas, com uma meta de horas. O resto segue
        em ritmo de manutenção.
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
        <h4>Semana {{ plan.week }} de {{ plan.weeks }}</h4>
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
        <p v-if="plan.main.weekGoal < plan.main.goal" class="hint">
          {{
            plan.main.eased
              ? 'A meta está menor só nesta semana, por um ajuste que você aceitou.'
              : 'A meta está menor por causa da semana leve.'
          }}
        </p>
        <p v-if="plan.habit">
          {{ plan.habit.name ?? 'Hábito apagado' }}: {{ plan.habit.done }}
          {{ plan.habit.done === 1 ? 'vez' : 'vezes' }} nesta semana.
        </p>
        <p v-if="plan.others" class="hint">Fora do plano: {{ duration(plan.others) }} nesta semana.</p>
        <CyclePlanNumbers :numbers="plan.current" />
      </div>

      <div v-if="plan.history.length > 1" class="block">
        <h4>Semanas</h4>
        <ul class="weeks">
          <li v-for="(week, index) in plan.history" :key="week.from">
            <span>{{ index + 1 }}ª · {{ weekLabel(week) }}</span>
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
        <button type="button" :class="plan.over ? 'link' : 'btn'" @click="editing = true">Mudar</button>
        <button type="button" class="link" @click="stopping = true">Parar</button>
      </div>
      <p v-if="failed" class="hint" role="status">
        Não foi possível guardar agora. Confira se os projetos do plano continuam abertos.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import {
  cyclePlan as plan,
  loadCyclePlan,
  saveCyclePlan,
  stopCyclePlan,
} from '~/composables/useCyclePlan';
import { useSuggestions } from '~/composables/useSuggestions';
import { workTypeTitle } from '~/composables/utils/workType';
import { duration } from '~/features/journal/utils/journal';
import CyclePlanForm from '~/features/mirror/components/CyclePlanForm.vue';
import CyclePlanNumbers from '~/features/mirror/components/CyclePlanNumbers.vue';
import WeekFitCard from '~/features/mirror/components/WeekFitCard.vue';
import {
  averageText,
  progressPercent,
  progressText,
  repeatInput,
  sideName,
} from '~/features/mirror/utils/cyclePlan';
import { dayLabel, weekLabel } from '~/features/mirror/utils/load';

const { isOn } = useSuggestions();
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
  font-family: 'Poppins', sans-serif;
  font-size: 0.9rem;
}
.track {
  height: 0.5rem;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(74, 42, 12, 0.18);
}
.fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: #7a1d10;
}
.weeks {
  gap: 0.2rem;
}
.weeks li {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
</style>
