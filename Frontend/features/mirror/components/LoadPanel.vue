<template>
  <EvolutionPanel title="Estou me cobrando demais?" :state="state" @retry="load">
    <div v-if="view" class="load">
      <div v-if="view.status === 'learning'" class="block">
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
            <li v-for="week in view.weeks" :key="week.to" class="row">
              <strong>{{ weekLabel(week) }}</strong>
              <span>{{ duration(week.minutes) }} · {{ week.load }} pontos</span>
            </li>
          </ul>
        </div>
        <p class="hint">
          Em {{ Math.round(view.rated * 100) }}% do tempo o esforço veio das suas respostas; no resto, é
          uma estimativa.
        </p>
      </template>
      <p class="hint">
        Isto compara a sua semana só com o seu próprio costume. Não é uma avaliação de saúde: se o
        cansaço não passa, procure um profissional.
      </p>
    </div>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { duration } from '~/features/journal/utils/journal';
import { currentLightWeek, lightWeekOffered } from '~/composables/useLightWeek';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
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
const state = computed(() => (view.value ? 'ready' : failed.value ? 'failed' : 'loading'));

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
.load {
  margin-top: 0.5rem;
}
</style>
