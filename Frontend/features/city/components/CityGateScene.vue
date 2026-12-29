<template>
  <main
    class="city-gate"
    :class="`is-${lightPeriod}`"
    :data-light-period="lightPeriod"
    @keydown.esc="showDestiny = false"
  >
    <header class="gate-heading">
      <div>
        <p class="eyebrow">Athenodora · Fora dos muros</p>
        <h1>Portão da Cidade</h1>
        <p class="gate-intro">
          As estradas além das muralhas levam às regiões da Campanha. Cada foco com aventura na Guilda
          abre novos trechos da trilha.
        </p>
      </div>
      <span class="gate-light-label" :aria-label="`Iluminação: ${lightLabels[lightPeriod]}`">
        {{ lightLabels[lightPeriod] }}
      </span>
    </header>

    <div class="gate-grid">
      <section v-if="!gameOn" class="gate-panel" aria-labelledby="gate-off-title">
        <h2 id="gate-off-title">Expedições pausadas no modo minimalista</h2>
        <p class="gate-panel-copy">
          As regiões da Campanha e a Aventura fora dos muros ficam disponíveis quando a gamificação está
          ativa. Suas salas da Guilda continuam funcionando normalmente.
        </p>
      </section>

      <template v-else>
        <section class="gate-panel" aria-labelledby="campaign-map-title">
          <div class="gate-panel-head">
            <h2 id="campaign-map-title">Mapa da Campanha</h2>
            <button v-if="destiny" type="button" class="gate-action" @click="showDestiny = true">
              Ver Mapa de Destinos
            </button>
          </div>
          <p class="gate-panel-copy">
            A névoa se dissipa conforme você alcança novas regiões fora dos muros de Athenodora.
          </p>

          <div class="gate-campaign-stage">
            <CampaignMap :region="campaignRegionIndex" :max-zoom="2" />
          </div>

          <p v-if="isLoading" class="gate-panel-copy" role="status">Carregando progresso da campanha…</p>
          <div v-else-if="hasError" class="gate-alert" role="alert">
            <span>Não foi possível carregar as marcas da campanha.</span>
            <button type="button" class="gate-action" @click="loadProgress">Tentar novamente</button>
          </div>
          <template v-else-if="progress">
            <p
              v-if="progress.regions.length === 0 && progress.milestones.length === 0"
              class="gate-panel-copy"
            >
              Sua expedição ainda não começou. Escolha uma aventura ao iniciar um foco na Guilda para
              cruzar o Portão.
            </p>
            <ol v-if="progress.regions.length" class="gate-region-list" aria-label="Regiões alcançadas">
              <li
                v-for="region in progress.regions"
                :key="region.id"
                class="gate-pill"
                :class="`is-${region.status}`"
                :aria-current="region.status === 'active' ? 'step' : undefined"
              >
                <span>{{ REGIONS[region.id].name }}</span>
                <span class="gate-pill-status">
                  {{ region.status === 'completed' ? 'Concluída' : 'Em andamento' }}
                </span>
              </li>
            </ol>
            <ul
              v-if="progress.milestones.length"
              class="gate-milestone-list"
              aria-label="Marcos conquistados"
            >
              <li v-for="milestone in progress.milestones" :key="milestone" class="gate-milestone-pill">
                <span aria-hidden="true">✓</span>
                {{ CAMPAIGN_MILESTONE_LABELS[milestone] }}
              </li>
            </ul>
          </template>
        </section>

        <section v-if="adventureView" class="gate-panel" aria-labelledby="current-expedition-title">
          <div class="gate-panel-head">
            <h2 id="current-expedition-title">Trilha atual · {{ currentRegion.name }}</h2>
            <button
              v-if="nextRegion"
              type="button"
              class="gate-action"
              :disabled="busy"
              @click="moveToNextRegion"
            >
              Seguir para {{ nextRegion.to }}
            </button>
          </div>

          <ul class="gate-stats" aria-label="Resumo da expedição">
            <li class="gate-stat-pill">
              Progresso: {{ Math.min(adventureView.focusDone, adventureView.length) }}/{{
                adventureView.length
              }}
              focos
            </li>
            <li class="gate-stat-pill">Ervas: {{ adventureView.herbs }}</li>
            <li class="gate-stat-pill">Poções: {{ adventureView.potions }}</li>
            <li v-if="currentRegion.stock" class="gate-stat-pill">
              {{ stockLabel }}: {{ adventureView.stock }}
            </li>
          </ul>

          <div class="gate-adventure-board">
            <AdventureMap :view="adventureView" />
            <AdventurePlaces />
          </div>
        </section>
      </template>
    </div>

    <nav class="gate-actions" aria-label="Navegação do Portão">
      <NuxtLink to="/city/plaza" class="gate-action">
        <span aria-hidden="true">←</span>
        Voltar à Praça Central
      </NuxtLink>
      <NuxtLink to="/city" class="gate-action secondary"> Ver mapa de Athenodora </NuxtLink>
      <NuxtLink to="/" class="gate-action secondary"> Entrar na Guilda </NuxtLink>
    </nav>

    <div
      v-if="showDestiny && destiny"
      class="gate-destiny-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Mapa de Destinos"
      @click.self="showDestiny = false"
    >
      <div class="gate-destiny-sheet">
        <div class="gate-destiny-head">
          <button type="button" class="gate-action secondary" @click="showDestiny = false">
            Fechar destinos
          </button>
        </div>
        <DestinyMap
          :run="destiny.run"
          :steps="destiny.steps"
          :title="destiny.title"
          :bonds="destiny.bonds"
        />
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { notify } from '~/composables/ui/useNotice';
import AdventureMap from '~/features/adventure/components/AdventureMap.vue';
import AdventurePlaces from '~/features/adventure/components/AdventurePlaces.vue';
import { REGIONS, regionOf } from '~/features/adventure/composables/regions';
import { useAdventure } from '~/features/adventure/composables/useAdventure';
import { useCampaignProgress } from '~/features/adventure/composables/useCampaignProgress';
import CampaignMap from '~/features/hero/components/CampaignMap.vue';
import DestinyMap from '~/features/hero/components/DestinyMap.vue';
import { cityLightPeriodForHour, type CityLightPeriod } from '../cityLight';
import { CAMPAIGN_MILESTONE_LABELS, campaignRegionIndexOf, destinyContextOf } from '../cityGateSummary';

const props = defineProps<{ gameOn: boolean }>();

const lightLabels: Record<CityLightPeriod, string> = {
  dawn: 'Amanhecer',
  day: 'Dia',
  dusk: 'Entardecer',
  night: 'Noite',
};

const lightPeriod = ref<CityLightPeriod>('day');
const showDestiny = ref(false);
let lightTimer: ReturnType<typeof setInterval> | undefined;

const { progress, isLoading, hasError, load: loadProgress } = useCampaignProgress();
const { view: adventureView, busy, load: loadAdventure, travel } = useAdventure();

const campaignRegionIndex = computed(() => campaignRegionIndexOf(adventureView.value, progress.value));
const currentRegion = computed(() => regionOf(adventureView.value?.region));
const nextRegion = computed(() =>
  adventureView.value?.nextRegion ? REGIONS[adventureView.value.nextRegion] : null,
);
const stockLabel = computed(() =>
  (currentRegion.value.stock ?? '').replace(/^./, (char) => char.toUpperCase()),
);
const destiny = computed(() => destinyContextOf(adventureView.value));

async function moveToNextRegion() {
  const destination = adventureView.value?.nextRegion;
  await travel();
  if (destination && adventureView.value?.region === destination) {
    notify(`Você seguiu para ${REGIONS[destination].to}. O próximo foco com quest continua a jornada.`);
    void loadProgress();
  }
}

function updateLighting() {
  lightPeriod.value = cityLightPeriodForHour(new Date().getHours());
}

onMounted(() => {
  updateLighting();
  lightTimer = setInterval(updateLighting, 60_000);
  if (props.gameOn) {
    void loadProgress();
    void loadAdventure();
  }
});

watch(
  () => props.gameOn,
  (enabled) => {
    if (enabled) {
      void loadProgress();
      void loadAdventure();
    }
  },
);

onBeforeUnmount(() => {
  if (lightTimer) clearInterval(lightTimer);
});
</script>

<style scoped src="./CityGateScene.css"></style>
