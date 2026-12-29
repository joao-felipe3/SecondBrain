<template>
  <main class="city-map-page" :class="`is-${lightPeriod}`" :data-light-period="lightPeriod">
    <header class="city-map-heading">
      <div class="city-map-title-block">
        <p class="eyebrow">Mapa da cidade</p>
        <h1>Athenodora</h1>
        <p>
          Explore os distritos no mapa ilustrado ou use a lista abaixo. Os lugares em construção ainda
          não têm acesso.
        </p>
      </div>

      <div class="city-map-toolbar">
        <span class="city-light-pill" :aria-label="`Iluminação: ${lightLabels[lightPeriod]}`">
          {{ lightLabels[lightPeriod] }}
        </span>
        <button
          type="button"
          class="city-view-toggle"
          :aria-pressed="!showIllustratedMap"
          @click="showIllustratedMap = !showIllustratedMap"
        >
          <span aria-hidden="true">{{ showIllustratedMap ? '📜' : '🗺️' }}</span>
          {{ showIllustratedMap ? 'Só lista acessível' : 'Mostrar mapa ilustrado' }}
        </button>
      </div>
    </header>

    <section v-if="showIllustratedMap" class="city-map-atlas" aria-label="Mapa ilustrado de Athenodora">
      <figure class="city-map-frame">
        <div ref="viewportRef" class="city-map-viewport">
          <div class="city-map-stage">
            <img
              v-if="!imageFailed"
              :src="MAP_SRC"
              :srcset="MAP_SRCSET"
              sizes="(max-width: 900px) 840px, 1376px"
              class="city-map-art"
              alt="Mapa isométrico ilustrado da cidade medieval de Athenodora, com o Distrito da Guilda a oeste, a Praça Central no meio, o Portão ao norte e prédios em construção a leste e ao sul"
              width="1376"
              height="768"
              loading="lazy"
              decoding="async"
              @error="imageFailed = true"
            />
            <div class="city-map-light" aria-hidden="true" />

            <div class="city-map-pins">
              <template v-for="landmark in landmarks" :key="landmark.id">
                <NuxtLink
                  v-if="landmark.room.state === 'open' && landmark.room.path"
                  :to="landmark.room.path"
                  class="map-pin is-open"
                  :class="{
                    'is-featured': landmark.featured,
                    'is-highlighted': activePlaceId === landmark.id,
                  }"
                  :style="{ left: `${landmark.x}%`, top: `${landmark.y}%` }"
                  :aria-label="`${landmark.room.label} — ${landmark.hint}`"
                  data-map-pin="true"
                  :data-place-id="landmark.id"
                  data-place-state="open"
                  @mouseenter="activePlaceId = landmark.id"
                  @mouseleave="clearActive(landmark.id)"
                  @focus="activePlaceId = landmark.id"
                  @blur="clearActive(landmark.id)"
                >
                  <span class="map-pin-icon" aria-hidden="true">{{ landmark.room.icon }}</span>
                  <span>{{ landmark.shortLabel }}</span>
                </NuxtLink>

                <div
                  v-else
                  class="map-pin is-construction"
                  :class="{ 'is-highlighted': activePlaceId === landmark.id }"
                  :style="{ left: `${landmark.x}%`, top: `${landmark.y}%` }"
                  data-map-pin="true"
                  :data-place-id="landmark.id"
                  data-place-state="construction"
                  @mouseenter="activePlaceId = landmark.id"
                  @mouseleave="clearActive(landmark.id)"
                >
                  <span class="map-pin-icon" aria-hidden="true">{{ landmark.room.icon }}</span>
                  <span>{{ landmark.shortLabel }}</span>
                  <span class="map-pin-tag">Em obra</span>
                </div>
              </template>
            </div>
          </div>
        </div>

        <figcaption class="city-map-status-bar">
          <div class="city-map-inspector" aria-live="polite">
            <template v-if="activeLandmark">
              <span aria-hidden="true">{{ activeLandmark.room.icon }}</span>
              <strong>{{ activeLandmark.room.label }}</strong>
              <span>· {{ activeLandmark.hint }}</span>
            </template>
            <template v-else>
              <span>
                Passe ou toque num prédio aberto para ir direto. A lista completa segue logo abaixo.
              </span>
            </template>
          </div>
          <div class="city-map-legend" aria-hidden="true">
            <span class="legend-dot is-open">Aberto</span>
            <span class="legend-dot is-construction">Em construção</span>
          </div>
        </figcaption>
      </figure>

      <p class="city-map-pan-hint" aria-hidden="true">
        ← Arraste o mapa para os lados para explorar todos os bairros →
      </p>
      <p v-if="imageFailed" class="city-map-error" role="alert">
        Não foi possível carregar a ilustração do mapa. Você pode navegar normalmente pela lista abaixo.
      </p>
    </section>

    <div class="city-map-groups" data-city-directory="true">
      <section aria-labelledby="guild-places-heading">
        <div class="city-group-header">
          <h2 id="guild-places-heading">Guilda</h2>
          <span class="city-group-count">{{ guildPlaces.length }} salas abertas</span>
        </div>
        <ul class="place-list">
          <li v-for="room in guildPlaces" :key="room.id">
            <NuxtLink
              :to="room.path"
              class="place-card"
              :class="{ 'is-highlighted': activePlaceId === room.id }"
              @mouseenter="activePlaceId = room.id"
              @mouseleave="clearActive(room.id)"
              @focus="activePlaceId = room.id"
              @blur="clearActive(room.id)"
            >
              <span class="place-icon" aria-hidden="true">{{ room.icon }}</span>
              <span class="place-copy">
                <strong>{{ room.label }}</strong>
                <span>{{ placeSubtitle(room.id, 'Ir para este lugar') }}</span>
              </span>
            </NuxtLink>
          </li>
        </ul>
      </section>

      <section aria-labelledby="city-places-heading">
        <div class="city-group-header">
          <h2 id="city-places-heading">Cidade</h2>
          <span class="city-group-count">{{ cityPlaces.length }} lugares em Athenodora</span>
        </div>
        <ul class="place-list">
          <li v-for="place in cityPlaces" :key="place.id">
            <NuxtLink
              v-if="place.state === 'open' && place.path"
              :to="place.path"
              class="place-card"
              :class="{ 'is-highlighted': activePlaceId === place.id }"
              data-place-state="open"
              @mouseenter="activePlaceId = place.id"
              @mouseleave="clearActive(place.id)"
              @focus="activePlaceId = place.id"
              @blur="clearActive(place.id)"
            >
              <span class="place-icon" aria-hidden="true">{{ place.icon }}</span>
              <span class="place-copy">
                <strong>{{ place.label }}</strong>
                <span>{{
                  place.id === 'gate' ? 'Leva ao Salão de Crônicas' : 'Visitar este lugar'
                }}</span>
              </span>
            </NuxtLink>
            <div
              v-else
              class="place-card is-construction"
              :class="{ 'is-highlighted': activePlaceId === place.id }"
              data-place-state="construction"
              @mouseenter="activePlaceId = place.id"
              @mouseleave="clearActive(place.id)"
            >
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
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { GUILD_ROOMS, roomsFor, type GuildRoomId } from '~/composables/ui/useRoomNav';
import { cityLightPeriodForHour, type CityLightPeriod } from '../cityLight';
import { cityMapLandmarksFor } from '../cityMapLandmarks';

const MAP_SRC = '/imagens/city/athenodora-map.webp';
const MAP_SRCSET =
  '/imagens/city/athenodora-map-mobile.webp 840w, /imagens/city/athenodora-map.webp 1376w';

const lightLabels: Record<CityLightPeriod, string> = {
  dawn: 'Amanhecer',
  day: 'Dia',
  dusk: 'Entardecer',
  night: 'Noite',
};

const props = defineProps<{ gameOn: boolean }>();
const guildPlaces = computed(() => roomsFor(props.gameOn).filter(({ area }) => area === 'guild'));
const cityPlaces = GUILD_ROOMS.filter(({ area, id }) => area === 'city' && id !== 'city');
const landmarks = computed(() => cityMapLandmarksFor(props.gameOn));

const showIllustratedMap = ref(true);
const imageFailed = ref(false);
const lightPeriod = ref<CityLightPeriod>('day');
const activePlaceId = ref<GuildRoomId | null>(null);
const viewportRef = ref<HTMLElement | null>(null);
let lightTimer: ReturnType<typeof setInterval> | undefined;

const activeLandmark = computed(
  () => landmarks.value.find((item) => item.id === activePlaceId.value) ?? null,
);

function placeSubtitle(id: GuildRoomId, fallback: string): string {
  return landmarks.value.find((item) => item.id === id)?.hint ?? fallback;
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
