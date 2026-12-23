<template>
  <section class="load" aria-label="Carga">
    <p v-if="!view && !failed" class="hint">Somando as semanas…</p>
    <p v-else-if="!view" class="hint" role="status">
      Não foi possível ler agora.
      <button type="button" class="link" @click="load">Tentar de novo</button>
    </p>
    <div v-else-if="view.status === 'learning'" class="block">
      <h4>Ainda não sei</h4>
      <p>
        Para comparar a sua semana com o seu costume, ainda preciso de pelo menos
        {{ missingText(view) }}. Até lá, qualquer número enganaria.
      </p>
    </div>
    <template v-else>
      <div class="block">
        <h4>{{ ZONE_TEXT[view.zone].title }}</h4>
        <p>{{ ZONE_TEXT[view.zone].advice }}</p>
        <dl class="numbers">
          <div>
            <dt>Últimos dias</dt>
            <dd>{{ view.acute }}</dd>
          </div>
          <div>
            <dt>Seu costume</dt>
            <dd>{{ view.chronic }}</dd>
          </div>
          <div>
            <dt>Saldo</dt>
            <dd>{{ view.balance > 0 ? '+' : '' }}{{ view.balance }}</dd>
          </div>
        </dl>
        <p class="hint">
          Pontos por dia, até ontem: tempo de trabalho vezes o esforço. Uma hora com esforço 5 vale 30.
          Saldo negativo quer dizer mais cansaço do que o costume.
        </p>
      </div>
      <LightWeekCard v-if="view.lightWeek" :week="view.lightWeek" @change="setLightWeek" />
      <div class="block">
        <h4>Semanas</h4>
        <ul>
          <li v-for="week in view.weeks" :key="week.to" class="card">
            <strong>{{ weekLabel(week) }}</strong>
            <span class="hint">{{ duration(week.minutes) }} · {{ week.load }} pontos</span>
          </li>
        </ul>
      </div>
      <p class="hint">
        Em {{ Math.round(view.rated * 100) }}% do tempo o esforço veio das suas respostas; no resto, é
        uma estimativa.
      </p>
    </template>
    <div v-if="view?.byType.length" class="block">
      <h4>Tipos de trabalho</h4>
      <p class="hint">Últimos 7 dias, até ontem.</p>
      <ul class="types">
        <li v-for="{ type, minutes } in view.byType" :key="type ?? 'none'">
          <span>{{ workTypeTitle(type) }}</span>
          <strong>{{ duration(minutes) }}</strong>
        </li>
      </ul>
      <p v-if="view.byType.some(({ type }) => type === null)" class="hint">
        Para diminuir o “Sem tipo”, escolha o tipo na edição do projeto ou da tarefa.
      </p>
    </div>
    <p v-if="view" class="hint">
      Isto compara a sua semana só com o seu próprio costume. Não é uma avaliação de saúde: se o cansaço
      não passa, procure um profissional.
    </p>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { workTypeTitle } from '~/composables/utils/workType';
import { duration } from '~/features/journal/utils/journal';
import { currentLightWeek, lightWeekOffered } from '~/composables/useLightWeek';
import LightWeekCard from '~/features/mirror/components/LightWeekCard.vue';
import {
  ZONE_TEXT,
  missingText,
  weekLabel,
  type LightWeekView,
  type LoadView,
} from '~/features/mirror/utils/load';

const view = ref<LoadView | null>(null);
const failed = ref(false);

async function load() {
  failed.value = false;
  const { data, error } = await useApi('/mirror/load').get<LoadView>();
  failed.value = !!error || !data?.status;
  if (!failed.value) view.value = data;
}

/** O Plano do dia acompanha na hora. */
function setLightWeek(lightWeek: LightWeekView) {
  view.value = { ...view.value!, lightWeek };
  currentLightWeek.value = lightWeek.active;
}

watch(
  () => !!view.value?.lightWeek?.offer,
  (offered) => {
    lightWeekOffered.value = offered;
  },
);
onBeforeUnmount(() => {
  lightWeekOffered.value = false;
});

onMounted(load);
</script>

<style scoped src="./mirrorPanel.css"></style>
<style scoped>
.types {
  gap: 0.2rem;
}
.types li {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
.numbers {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.45rem;
  margin: 0;
}
.numbers div {
  padding: 0.45rem;
  border: 1px solid rgba(36, 16, 2, 0.22);
  border-radius: 8px;
  background: rgba(255, 249, 232, 0.72);
  text-align: center;
}
.numbers dt {
  color: #5c3a1e;
  font-size: 0.76rem;
}
.numbers dd {
  margin: 0;
  color: #8e1408;
  font-size: 1.2rem;
  font-weight: 700;
}
</style>
