<template>
  <main
    class="city-map-page"
    :class="[`is-${lightPeriod}`, { 'is-fullscreen-map': showIllustratedMap }]"
    :data-light-period="lightPeriod"
  >
    <section
      v-if="showIllustratedMap"
      class="city-map-atlas"
      :class="{ 'has-focus': activePlaceId !== null }"
      aria-label="Mapa ilustrado de Athenodora"
    >
      <header class="city-floating-hud">
        <div class="city-crest-pill">
          <h1>Athenodora</h1>
          <span class="city-light-pill" :aria-label="`Iluminação: ${lightLabels[lightPeriod]}`">
            {{ lightLabels[lightPeriod] }}
          </span>
        </div>

        <button
          type="button"
          class="city-hud-btn city-view-toggle"
          :aria-pressed="false"
          @click="showIllustratedMap = false"
        >
          <span aria-hidden="true">📜</span>
          Lista
        </button>
      </header>

      <figure class="city-map-frame">
        <div ref="viewportRef" class="city-map-viewport">
          <div class="city-map-stage">
            <img
              v-if="!imageFailed"
              :src="MAP_SRC"
              :srcset="MAP_SRCSET"
              sizes="(max-width: 900px) 920px, 100vw"
              class="city-map-art"
              alt="Mapa isométrico ilustrado da cidade medieval de Athenodora, com a Guilda a oeste, a Praça Central no meio, o Portão ao norte e prédios em construção a leste e ao sul"
              width="1376"
              height="768"
              loading="lazy"
              decoding="async"
              @error="imageFailed = true"
            />
            <div class="city-map-vignette" aria-hidden="true" />
            <div class="city-map-light" aria-hidden="true" />

            <div class="city-map-pins">
              <template v-for="landmark in landmarks" :key="landmark.id">
                <NuxtLink
                  v-if="landmark.room.state === 'open' && landmark.room.path"
                  :to="landmark.room.path"
                  class="map-hotspot is-open"
                  :class="{
                    'is-featured': landmark.featured,
                    'is-highlighted': activePlaceId === landmark.id,
                  }"
                  :style="hotspotStyle(landmark)"
                  :aria-label="`${landmark.shortLabel} — ${landmark.hint}`"
                  data-map-pin="true"
                  :data-place-id="landmark.id"
                  data-place-state="open"
                  @mouseenter="activePlaceId = landmark.id"
                  @mouseleave="clearActive(landmark.id)"
                  @focus="activePlaceId = landmark.id"
                  @blur="clearActive(landmark.id)"
                  @click="playStepSound"
                >
                  <span class="hotspot-aura" aria-hidden="true" />
                  <svg
                    class="hotspot-reticle"
                    viewBox="0 0 200 160"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <ellipse class="reticle-ring-outer" cx="100" cy="80" rx="90" ry="68" />
                    <ellipse class="reticle-ring-inner" cx="100" cy="80" rx="79" ry="58" />
                    <polygon class="reticle-gem" points="100,6 106,12 100,18 94,12" />
                    <polygon class="reticle-gem" points="100,142 106,148 100,154 94,148" />
                    <polygon class="reticle-gem" points="4,80 10,74 16,80 10,86" />
                    <polygon class="reticle-gem" points="184,80 190,74 196,80 190,86" />
                  </svg>
                  <span class="hotspot-sparks" aria-hidden="true">
                    <i class="spark spark-1" />
                    <i class="spark spark-2" />
                    <i class="spark spark-3" />
                    <i class="spark spark-4" />
                    <i class="spark spark-5" />
                  </span>
                  <span class="hotspot-beacon">
                    <span class="beacon-sheen" aria-hidden="true" />
                    <span class="map-pin-icon" aria-hidden="true">{{ landmark.room.icon }}</span>
                    <span>{{ landmark.shortLabel }}</span>
                  </span>
                  <div class="hotspot-card" :class="`side-${landmark.cardSide}`" aria-hidden="true">
                    <div class="hotspot-card-head">
                      <strong>{{ landmark.shortLabel }}</strong>
                      <span class="hotspot-card-state is-open">Aberto</span>
                    </div>
                    <p class="hotspot-card-copy">{{ landmark.hint }}</p>
                    <span class="hotspot-card-cta">
                      {{ landmark.cta }}
                      <span class="cta-arrow">→</span>
                    </span>
                  </div>
                </NuxtLink>

                <div
                  v-else
                  class="map-hotspot is-construction"
                  :class="{ 'is-highlighted': activePlaceId === landmark.id }"
                  :style="hotspotStyle(landmark)"
                  data-map-pin="true"
                  :data-place-id="landmark.id"
                  data-place-state="construction"
                  @mouseenter="activePlaceId = landmark.id"
                  @mouseleave="clearActive(landmark.id)"
                >
                  <span class="hotspot-aura" aria-hidden="true" />
                  <span class="hotspot-beacon">
                    <span class="map-pin-icon" aria-hidden="true">{{ landmark.room.icon }}</span>
                    <span>{{ landmark.shortLabel }}</span>
                    <span class="map-pin-tag">Em obra</span>
                  </span>
                  <div class="hotspot-card" :class="`side-${landmark.cardSide}`" aria-hidden="true">
                    <div class="hotspot-card-head">
                      <strong>{{ landmark.shortLabel }}</strong>
                      <span class="hotspot-card-state is-construction">Em obra</span>
                    </div>
                    <p class="hotspot-card-copy">{{ landmark.hint }}</p>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>

        <p class="city-map-pan-hint" aria-hidden="true">← Arraste para explorar Athenodora →</p>
        <figcaption class="sr-only">
          Mapa interativo de Athenodora. Use o botão Lista para abrir a navegação textual completa.
        </figcaption>
      </figure>

      <p v-if="imageFailed" class="city-map-error" role="alert">
        Não foi possível carregar a ilustração do mapa. Use o botão Lista no topo direito para navegar
        pelos lugares.
      </p>
    </section>

    <template v-else>
      <header class="city-list-header">
        <div>
          <p class="eyebrow">Mapa da cidade</p>
          <h1>Athenodora</h1>
          <p>
            A Guilda reúne todas as salas atuais do seu trabalho; a Cidade conecta o que fica fora dela e
            os prédios das próximas fases.
          </p>
        </div>
        <button
          type="button"
          class="city-hud-btn city-view-toggle"
          :aria-pressed="true"
          @click="showIllustratedMap = true"
        >
          <span aria-hidden="true">🗺️</span>
          Voltar ao mapa
        </button>
      </header>

      <div class="city-map-groups" data-city-directory="true">
        <section aria-labelledby="guild-places-heading">
          <div class="city-group-header">
            <h2 id="guild-places-heading">Guilda</h2>
            <span class="city-group-count"> {{ guildPlaces.length }} salas dentro da Guilda </span>
          </div>
          <ul class="place-list">
            <li v-for="room in guildPlaces" :key="room.id">
              <NuxtLink :to="room.path" class="place-card">
                <span class="place-icon" aria-hidden="true">{{ room.icon }}</span>
                <span class="place-copy">
                  <strong>{{ room.label }}</strong>
                  <span>{{ guildSubtitles[room.id] ?? 'Ir para esta sala da Guilda' }}</span>
                </span>
              </NuxtLink>
            </li>
          </ul>
        </section>

        <section aria-labelledby="city-places-heading">
          <div class="city-group-header">
            <h2 id="city-places-heading">Cidade</h2>
            <span class="city-group-count">{{ cityPlaces.length }} lugares fora da Guilda</span>
          </div>
          <ul class="place-list">
            <li v-for="place in cityPlaces" :key="place.id">
              <NuxtLink
                v-if="place.state === 'open' && place.path"
                :to="place.path"
                class="place-card"
                data-place-state="open"
              >
                <span class="place-icon" aria-hidden="true">{{ place.icon }}</span>
                <span class="place-copy">
                  <strong>{{ place.label }}</strong>
                  <span>{{
                    place.id === 'gate'
                      ? 'Fora dos muros: Campanha e Aventura'
                      : place.id === 'academy'
                        ? 'Tutores de estudo, pré-requisitos e roadmaps'
                        : 'Visitar este lugar'
                  }}</span>
                </span>
              </NuxtLink>
              <div v-else class="place-card is-construction" data-place-state="construction">
                <span class="place-icon" aria-hidden="true">{{ place.icon }}</span>
                <span class="place-copy">
                  <strong>{{ place.label }}</strong>
                  <span>Em construção</span>
                </span>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { GUILD_ROOMS, roomsFor, type GuildRoomId } from '~/composables/ui/useRoomNav';
import { cityLightPeriodForHour, type CityLightPeriod } from '../cityLight';
import { cityMapLandmarks, type CityMapLandmark } from '../cityMapLandmarks';

const MAP_SRC = '/imagens/city/athenodora-map.webp';
const MAP_SRCSET =
  '/imagens/city/athenodora-map-mobile.webp 840w, /imagens/city/athenodora-map.webp 1376w';

const lightLabels: Record<CityLightPeriod, string> = {
  dawn: 'Amanhecer',
  day: 'Dia',
  dusk: 'Entardecer',
  night: 'Noite',
};

const guildSubtitles: Partial<Record<GuildRoomId, string>> = {
  hall: 'Entrada principal e foco imediato',
  tasks: 'Missões e contratos do mural',
  projects: 'Projetos, grimórios e notas livres',
  calendar: 'Agenda, prazos e revisão da semana',
  shop: 'Recompensas, itens e descanso',
  day: 'Plano do dia e encerramento',
  chronicles: 'Linha do tempo, Bardo e Mestre',
  evolution: 'Atributos, níveis e progresso do herói',
};

const props = defineProps<{ gameOn: boolean }>();
const guildPlaces = computed(() => roomsFor(props.gameOn).filter(({ area }) => area === 'guild'));
const cityPlaces = GUILD_ROOMS.filter(({ area, id }) => area === 'city' && id !== 'city');
const landmarks = cityMapLandmarks();

const { playFootstepsStoneSound } = useGuildAudio();

const showIllustratedMap = ref(true);
const imageFailed = ref(false);
const lightPeriod = ref<CityLightPeriod>('day');
const activePlaceId = ref<GuildRoomId | null>(null);
const viewportRef = ref<HTMLElement | null>(null);
let lightTimer: ReturnType<typeof setInterval> | undefined;

function hotspotStyle(landmark: CityMapLandmark) {
  return {
    left: `${landmark.x}%`,
    top: `${landmark.y}%`,
    width: `${landmark.width}%`,
    height: `${landmark.height}%`,
    '--badge-top': `${landmark.badgeTop}%`,
  };
}

function playStepSound() {
  playFootstepsStoneSound();
}

function clearActive(id: GuildRoomId) {
  if (activePlaceId.value === id) activePlaceId.value = null;
}

function updateLighting() {
  lightPeriod.value = cityLightPeriodForHour(new Date().getHours());
}

onMounted(() => {
  updateLighting();
  lightTimer = setInterval(updateLighting, 60_000);

  const viewport = viewportRef.value;
  if (viewport && viewport.scrollWidth > viewport.clientWidth) {
    viewport.scrollLeft = Math.round((viewport.scrollWidth - viewport.clientWidth) / 2);
  }
});

onBeforeUnmount(() => {
  if (lightTimer) clearInterval(lightTimer);
});
</script>

<style scoped src="./CityMap.css"></style>
