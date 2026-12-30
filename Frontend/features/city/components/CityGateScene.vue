<template>
  <main
    class="city-gate"
    :class="`is-${lightPeriod}`"
    :style="{ '--gate-art': `url(${bannerArt})` }"
    :data-light-period="lightPeriod"
    @keydown.esc="showDestiny = false"
  >
    <!-- o portão pintado, recortado do próprio mapa, faz o cabeçalho -->
    <header class="gate-banner">
      <NuxtLink to="/city" class="gate-pill-link gate-back">‹ Athenodora</NuxtLink>
      <span
        class="gate-pill-link gate-light-label"
        :aria-label="`Iluminação: ${lightLabels[lightPeriod]}`"
      >
        {{ lightLabels[lightPeriod] }}
      </span>
      <span class="gate-standard is-left" aria-hidden="true">⚜&#xfe0e;</span>
      <div class="gate-title">
        <span class="gate-torch" aria-hidden="true" />
        <h1>Portão da Cidade</h1>
        <span class="gate-torch" aria-hidden="true" />
      </div>
      <span class="gate-standard is-right" aria-hidden="true">⚜&#xfe0e;</span>
    </header>

    <span
      v-for="(fly, i) in isPhone ? [] : FIREFLIES"
      :key="i"
      class="gate-fly"
      :style="{ left: `${fly[0]}%`, top: `${fly[1]}%`, animationDelay: `${i * -0.6}s` }"
      aria-hidden="true"
    />

    <div class="gate-grid" :class="{ 'is-off': !gameOn }">
      <section v-if="!gameOn" class="gate-frame gate-off" aria-labelledby="gate-off-title">
        <h2 id="gate-off-title">Expedições pausadas no modo minimalista</h2>
        <p class="gate-note">
          As regiões da Campanha e a Aventura fora dos muros ficam disponíveis quando a gamificação está
          ativa. Suas salas da Guilda continuam funcionando normalmente.
        </p>
        <NuxtLink to="/" class="gate-cta">Entrar na Guilda</NuxtLink>
      </section>

      <template v-else>
        <section class="gate-frame gate-campaign" aria-labelledby="campaign-map-title">
          <h2 id="campaign-map-title" class="gate-ribbon">Mapa da Campanha</h2>
          <button
            v-if="destiny"
            type="button"
            class="gate-pill-link gate-destiny-open"
            @click="showDestiny = true"
          >
            Mapa de Destinos ›
          </button>

          <div class="gate-campaign-stage">
            <CampaignMap
              :region="campaignRegionIndex"
              :max-zoom="2"
              fill
              :tag="isPhone ? '' : 'Você está aqui'"
            />
            <!-- rosa dos ventos, só enfeite -->
            <svg v-if="!isPhone" class="gate-compass" viewBox="-31 -31 62 62" aria-hidden="true">
              <circle class="ring" r="22" />
              <path class="rose" d="M0-28L5-5 28 0 5 5 0 28-5 5-28 0-5-5z" />
              <path class="north" d="M0-28L5-5 0 0-5-5z" />
              <circle class="pin" r="3" />
              <text y="-14">N</text>
            </svg>
          </div>

          <div v-if="!isPhone" class="gate-tally">
            <span>Regiões abertas · {{ openRegions }} de {{ road.length }}</span>
            <span>
              Marcos da jornada · {{ milestonesDone }} de {{ MILESTONE_TOTAL }}
              <span aria-hidden="true">
                {{ '◆'.repeat(milestonesDone) + '◇'.repeat(MILESTONE_TOTAL - milestonesDone) }}
              </span>
            </span>
          </div>

          <!-- os marcos das regiões; o nome só aparece depois que a região abre -->
          <ol class="gate-road" aria-label="Regiões da campanha">
            <li
              v-for="region in road"
              :key="region.id"
              :class="{ 'is-open': region.open, 'is-active': region.active }"
              :aria-current="region.active ? 'step' : undefined"
            >
              <span class="gate-medal" aria-hidden="true">
                <i :style="{ '--column': region.column }" />
              </span>
              <template v-if="region.open">
                <span class="gate-medal-name">{{ region.name }}</span>
                <span v-if="region.status" class="sr-only">{{ region.status }}</span>
              </template>
              <template v-else>
                <span aria-hidden="true">🔒</span>
                <span class="sr-only">Região ainda fechada</span>
              </template>
            </li>
          </ol>

          <p v-if="isLoading" class="gate-note" role="status">Carregando progresso da campanha…</p>
          <div v-else-if="hasError" class="gate-alert" role="alert">
            <span>Não foi possível carregar as marcas da campanha.</span>
            <button type="button" class="gate-action" @click="loadProgress">Tentar novamente</button>
          </div>
          <ul
            v-else-if="progress?.milestones.length"
            class="gate-milestone-list"
            aria-label="Marcos conquistados"
          >
            <li v-for="milestone in progress.milestones" :key="milestone">
              <span aria-hidden="true">✓</span>
              {{ CAMPAIGN_MILESTONE_LABELS[milestone] }}
            </li>
          </ul>
        </section>

        <div class="gate-side">
          <section
            v-if="adventureView"
            class="gate-frame gate-expedition"
            aria-labelledby="current-expedition-title"
          >
            <div class="gate-expedition-head">
              <h2 id="current-expedition-title">{{ currentRegion.name }}</h2>
              <span class="gate-count">{{ trailDone }} / {{ adventureView.length }} focos</span>
              <progress
                class="gate-progress"
                :value="trailDone"
                :max="adventureView.length"
                aria-label="Trechos revelados"
              />
            </div>

            <GateTrail
              :length="adventureView.length"
              :done="trailDone"
              :scene="trailScene"
              :hero="heroArt"
              :tall="!isPhone"
            />
            <p class="sr-only gate-trail-place">{{ trailPlace }}</p>

            <div class="gate-expedition-foot">
              <ul class="gate-stats" aria-label="Resumo da expedição">
                <li v-for="stat in stats" :key="stat.label">
                  <img v-if="stat.icon" :src="stat.icon" alt="" />
                  <i v-else aria-hidden="true">📦</i>
                  <b>{{ stat.value }}</b>
                  <span>{{ stat.label }}</span>
                  <progress
                    v-if="stat.max && !isPhone"
                    class="gate-meter"
                    :value="stat.amount"
                    :max="stat.max"
                    aria-hidden="true"
                  />
                </li>
              </ul>
              <button
                type="button"
                class="gate-trail-toggle"
                :aria-expanded="showTrail"
                @click="showTrail = !showTrail"
              >
                {{ showTrail ? 'Fechar trilha' : 'Trilha ›' }}
              </button>
              <button
                v-if="nextRegion"
                type="button"
                class="gate-action gate-travel"
                :disabled="busy"
                @click="moveToNextRegion"
              >
                Seguir para {{ nextRegion.to }}
              </button>
            </div>

            <div class="gate-adventure-board" :class="{ 'is-open': showTrail }">
              <AdventureMap :view="adventureView" />
              <AdventurePlaces v-if="isPhone" />
            </div>
          </section>

          <!-- os lugares antigos ganham cartão próprio; sem nenhum, ele some -->
          <div v-if="adventureView && !isPhone" class="gate-frame gate-places">
            <AdventurePlaces />
          </div>

          <section
            v-if="adventureView && !isPhone"
            class="gate-frame gate-diary"
            aria-label="Diário de viagem"
          >
            <p class="gate-kicker">
              <span>📖 Diário de viagem</span>
              <small>últimas paradas</small>
            </p>
            <ol>
              <li v-for="(page, i) in pages" :key="i" :class="{ 'is-blank': !page }">
                <b>{{ page?.focus ?? i + 1 }}</b>
                {{ page?.title ?? 'página em branco' }}
              </li>
            </ol>
          </section>

          <!-- o foco começa no Saguão -->
          <div class="gate-cta-row">
            <span class="gate-torch" aria-hidden="true" />
            <NuxtLink to="/" class="gate-cta">
              ⚔ Iniciar um foco
              <small v-if="nextStretch && !isPhone"
                >o próximo foco abre o trecho {{ nextStretch }}</small
              >
            </NuxtLink>
            <span class="gate-torch" aria-hidden="true" />
          </div>
        </div>
      </template>
    </div>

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
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import AdventureMap from '~/features/adventure/components/AdventureMap.vue';
import AdventurePlaces from '~/features/adventure/components/AdventurePlaces.vue';
import { REGIONS, regionOf } from '~/features/adventure/composables/regions';
import { useAdventure, type RegionId } from '~/features/adventure/composables/useAdventure';
import { useCampaignProgress } from '~/features/adventure/composables/useCampaignProgress';
import CampaignMap from '~/features/hero/components/CampaignMap.vue';
import { useClassHero } from '~/features/hero/composables/classHero';
import DestinyMap from '~/features/hero/components/DestinyMap.vue';
import { cityLightPeriodForHour, type CityLightPeriod } from '../cityLight';
import {
  CAMPAIGN_MILESTONE_LABELS,
  campaignRegionIndexOf,
  destinyContextOf,
  regionIndexOf,
} from '../cityGateSummary';
import GateTrail from './GateTrail.vue';

const props = defineProps<{ gameOn: boolean }>();
const { isPhone } = usePhoneLayout();

const lightLabels: Record<CityLightPeriod, string> = {
  dawn: 'Amanhecer',
  day: 'Dia',
  dusk: 'Entardecer',
  night: 'Noite',
};

const FIREFLIES: [number, number][] = [
  [3, 30],
  [5, 62],
  [61, 9],
  [63, 55],
  [98, 20],
  [97, 70],
  [30, 93],
  [58, 95],
];
const MILESTONE_TOTAL = Object.keys(CAMPAIGN_MILESTONE_LABELS).length;

const lightPeriod = ref<CityLightPeriod>('day');
const showDestiny = ref(false);
const showTrail = ref(false);
let lightTimer: ReturnType<typeof setInterval> | undefined;

const { progress, isLoading, hasError, load: loadProgress } = useCampaignProgress();
const { view: adventureView, busy, load: loadAdventure, travel } = useAdventure();

const campaignRegionIndex = computed(() => campaignRegionIndexOf(adventureView.value, progress.value));
const currentRegion = computed(() => regionOf(adventureView.value?.region));
const nextRegion = computed(() =>
  adventureView.value?.nextRegion ? REGIONS[adventureView.value.nextRegion] : null,
);
const destiny = computed(() => destinyContextOf(adventureView.value));
const trailDone = computed(() =>
  Math.min(adventureView.value?.focusDone ?? 0, adventureView.value?.length ?? 0),
);
const trailPlace = computed(() => {
  const last = [...(adventureView.value?.stops ?? [])].reverse().find((stop) => stop.title);
  return last
    ? `Você está em: ${last.title}.`
    : `A névoa ainda cobre ${currentRegion.value.to.toLowerCase()}.`;
});
/** as cinco regiões, na ordem da campanha; as fechadas não dizem o nome */
const road = computed(() =>
  (Object.keys(REGIONS) as RegionId[]).map((id) => {
    const column = regionIndexOf(id);
    const reached = progress.value?.regions.find((region) => region.id === id);
    return {
      id,
      column,
      name: REGIONS[id].name,
      open: column <= campaignRegionIndex.value || !!reached,
      active: column === campaignRegionIndex.value,
      status: reached ? (reached.status === 'completed' ? 'Concluída' : 'Em andamento') : '',
    };
  }),
);
const openRegions = computed(() => road.value.filter((region) => region.open).length);
const milestonesDone = computed(() => progress.value?.milestones.length ?? 0);
const nextStretch = computed(() => {
  const view = adventureView.value;
  return view && trailDone.value < view.length ? trailDone.value + 1 : 0;
});
const trailScene = computed(() => {
  const scene = currentRegion.value.scene;
  return scene ? `/sprites/scenes/${scene.walk}.webp` : '/sprites/adventure/floresta-foco.webp';
});
const classHero = useClassHero();
const heroArt = computed(() => classHero.value.replace('manifest.json', 'idle.webp'));
const stats = computed(() => {
  const view = adventureView.value;
  if (!view) return [];
  const list = [
    {
      label: 'ervas',
      value: view.herbCap ? `${view.herbs} / ${view.herbCap}` : `${view.herbs}`,
      amount: view.herbs,
      max: view.herbCap ?? 0,
      icon: '/sprites/adventure/erva-mana.png',
    },
    {
      label: 'poções',
      value: `${view.potions}`,
      amount: view.potions,
      max: 0,
      icon: '/sprites/adventure/pocao.png',
    },
  ];
  const stock = currentRegion.value.stock;
  if (stock) {
    list.push({
      label: stock,
      value: view.stockCap ? `${view.stock} / ${view.stockCap}` : `${view.stock}`,
      amount: view.stock,
      max: view.stockCap ?? 0,
      icon: '',
    });
  }
  return list;
});
/** três linhas sempre: as paradas com nome, da mais nova, e o resto em branco */
const pages = computed(() => {
  const named = (adventureView.value?.stops ?? []).filter((stop) => stop.title);
  const latest = named.slice(-3).reverse();
  return [0, 1, 2].map((i) => latest[i] ?? null);
});
// no computador a ilustração cobre a tela inteira e pede o arquivo grande
const bannerArt = computed(() => {
  const night = lightPeriod.value === 'night' ? '-night' : '';
  const size = isPhone.value ? '-mobile' : '';
  return `/imagens/city/athenodora-map${night}${size}.webp`;
});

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
