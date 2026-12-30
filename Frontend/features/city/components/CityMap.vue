<template>
  <main
    class="city-map-page"
    :class="[`is-${lightPeriod}`, { 'is-fullscreen-map': showIllustratedMap }]"
    :data-light-period="lightPeriod"
  >
    <section
      v-if="showIllustratedMap"
      class="city-map-atlas"
      :class="{ 'has-focus': focusId !== null }"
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
              :src="mapArt.src"
              :srcset="mapArt.srcset"
              sizes="(max-width: 900px) 1200px, 100vw"
              class="city-map-art"
              @load="rememberArt"
              alt="Mapa isométrico ilustrado da cidade medieval de Athenodora, com a Guilda a oeste, a fonte no centro, o Portão ao norte e prédios em construção a leste e ao sul"
              width="1376"
              height="768"
              loading="lazy"
              decoding="async"
              @error="imageFailed = true"
            />
            <!-- apaga do fundo as bandeirinhas que tremulam; fica sob a luz da hora, como o mapa -->
            <img
              v-if="lifePlace === 'hall'"
              :src="flagsPatch"
              class="city-map-patch"
              alt=""
              aria-hidden="true"
            />
            <div class="city-map-vignette" aria-hidden="true" />
            <div class="city-map-light" aria-hidden="true" />
            <CityMapLife v-if="lifePlace" :place="lifePlace" :art="loadedArt" :night="isNight" />

            <div class="city-map-pins">
              <template v-for="landmark in landmarks" :key="landmark.id">
                <NuxtLink
                  v-if="landmark.room.state === 'open' && landmark.room.path"
                  :to="landmark.room.path"
                  class="map-hotspot is-open"
                  :class="{
                    'is-featured': landmark.featured,
                    'is-highlighted': focusId === landmark.id,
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
                  :class="{ 'is-highlighted': focusId === landmark.id }"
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

      <CityMapShelf
        v-if="isPhone && !imageFailed"
        class="city-map-shelf"
        :landmarks="landmarks"
        :art="loadedArt"
        :selected="selectedId"
        @select="showPlace"
        @enter="playStepSound"
      />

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
                        : place.id === 'training'
                          ? 'Macro, meso e microciclos de treino e catálogo de exercícios'
                          : place.id === 'market'
                            ? 'Lista de compras automática, despensa e Dia de Cozinhar'
                            : place.id === 'home'
                              ? 'Cozinha: cardápio semanal na rotina, receitas e Plano B'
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { GUILD_ROOMS, roomsFor, type GuildRoomId } from '~/composables/ui/useRoomNav';
import { cityLightPeriodForHour, type CityLightPeriod } from '../cityLight';
import { cityMapLandmarks, type CityMapLandmark } from '../cityMapLandmarks';
import { CITY_LIFE_SHAPES, type CityLifeId } from '../cityMapLife';
import CityMapLife from './CityMapLife.vue';
import CityMapShelf from './CityMapShelf.vue';

// a noite tem ilustração própria, alinhada à do dia: contornos e posições valem para as duas
const artOf = (name: string) => ({
  src: `/imagens/city/${name}.webp`,
  srcset: `/imagens/city/${name}-mobile.webp 1680w, /imagens/city/${name}.webp 2752w`,
});
const DAY_ART = artOf('athenodora-map');
const NIGHT_ART = artOf('athenodora-map-night');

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
const isNight = computed(() => lightPeriod.value === 'night');
const mapArt = computed(() => (isNight.value ? NIGHT_ART : DAY_ART));
const flagsPatch = computed(() => `/imagens/city/map-patch-flags${isNight.value ? '-night' : ''}.webp`);
// a camada animada repete o arquivo que a <img> escolheu no srcset: sem novo download nem quadro escuro
const loadedArt = ref(DAY_ART.src);
function rememberArt(event: Event) {
  loadedArt.value = (event.target as HTMLImageElement).currentSrc || mapArt.value.src;
}
// no celular não há hover: o lugar escolhido na faixa de cartões fica aceso no mapa
const { isPhone } = usePhoneLayout();
const selectedId = ref<GuildRoomId>('hall');
const focusId = computed(() => activePlaceId.value ?? (isPhone.value ? selectedId.value : null));
const lifePlace = computed(() => {
  const id = focusId.value;
  return id && id in CITY_LIFE_SHAPES && !imageFailed.value ? (id as CityLifeId) : null;
});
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

function panTo(id: GuildRoomId, behavior: ScrollBehavior) {
  const viewport = viewportRef.value;
  const landmark = landmarks.find((item) => item.id === id);
  if (!viewport || !landmark) return;
  const left = (viewport.scrollWidth * landmark.x) / 100 - viewport.clientWidth / 2;
  viewport.scrollTo?.({ left: Math.round(left), behavior });
}

function showPlace(id: GuildRoomId) {
  selectedId.value = id;
  activePlaceId.value = null;
  panTo(id, 'smooth');
}

// vale na montagem, ao voltar da lista e ao girar o aparelho
watch(
  [isPhone, showIllustratedMap],
  async ([phone, map]) => {
    if (!phone || !map) return;
    await nextTick();
    panTo(selectedId.value, 'auto');
  },
  { immediate: true },
);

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
