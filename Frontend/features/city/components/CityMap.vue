<template>
  <main class="city-map-page">
    <header class="city-map-heading">
      <p class="eyebrow">Mapa da cidade</p>
      <h1>Athenodora</h1>
      <p>Escolha um lugar aberto. Os lugares em construção ainda não têm acesso.</p>
    </header>

    <div class="city-map-groups">
      <section aria-labelledby="guild-places-heading">
        <h2 id="guild-places-heading">Guilda</h2>
        <ul class="place-list">
          <li v-for="room in guildPlaces" :key="room.id">
            <NuxtLink :to="room.path" class="place-card">
              <span class="place-icon" aria-hidden="true">{{ room.icon }}</span>
              <span class="place-copy">
                <strong>{{ room.label }}</strong>
                <span>Ir para este lugar</span>
              </span>
            </NuxtLink>
          </li>
        </ul>
      </section>

      <section aria-labelledby="city-places-heading">
        <h2 id="city-places-heading">Cidade</h2>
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
                  place.id === 'gate' ? 'Leva ao Salão de Crônicas' : 'Visitar este lugar'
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
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { GUILD_ROOMS, roomsFor } from '~/composables/ui/useRoomNav';

const props = defineProps<{ gameOn: boolean }>();
const guildPlaces = computed(() => roomsFor(props.gameOn).filter(({ area }) => area === 'guild'));
const cityPlaces = GUILD_ROOMS.filter(({ area, id }) => area === 'city' && id !== 'city');
</script>

<style scoped>
.city-map-page {
  min-height: 100dvh;
  box-sizing: border-box;
  padding: calc(4.5rem + env(safe-area-inset-top, 0px)) clamp(1rem, 5vw, 3rem) 3rem;
  background:
    radial-gradient(ellipse at 50% 0, rgb(142 89 39 / 30%), transparent 55%),
    linear-gradient(160deg, #25170f, #130d09 75%);
  color: #f4e7cb;
}

.city-map-heading,
.city-map-groups {
  width: min(100%, 68rem);
  margin-inline: auto;
}

.city-map-heading {
  margin-bottom: 2rem;
}

.city-map-heading h1 {
  margin: 0.2rem 0 0.6rem;
  color: #ffe1a1;
  font: 800 clamp(2rem, 6vw, 3.5rem)/1.1 var(--font-guild-title, serif);
}

.city-map-heading p {
  max-width: 42rem;
  margin-block: 0;
  color: #e0ceb0;
}

.city-map-heading .eyebrow {
  color: #d3a75c;
  font: 700 0.8rem/1.2 var(--font-guild-body, sans-serif);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.city-map-groups {
  display: grid;
  gap: 2rem;
}

.city-map-groups h2 {
  margin: 0 0 0.75rem;
  color: #f4d79e;
  font: 700 1.25rem/1.3 var(--font-guild-title, serif);
}

.place-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.place-card {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-height: 4rem;
  box-sizing: border-box;
  padding: 0.75rem 0.9rem;
  border: 1px solid rgb(227 179 103 / 45%);
  border-radius: 0.75rem;
  background: rgb(66 42 25 / 88%);
  color: inherit;
  text-decoration: none;
}

a.place-card:hover,
a.place-card:focus-visible {
  border-color: #ffe1a1;
  background: #58391f;
}

a.place-card:focus-visible {
  outline: 2px solid #ffe1a1;
  outline-offset: 2px;
}

.place-icon {
  flex: none;
  font-size: 1.6rem;
}

.place-copy {
  display: grid;
  gap: 0.2rem;
  min-width: 0;
}

.place-copy strong {
  overflow-wrap: anywhere;
}

.place-copy > span {
  color: #dac59e;
  font-size: 0.82rem;
}

.is-construction {
  border-style: dashed;
  background: rgb(44 34 27 / 72%);
  color: #d5c6ac;
}

@media (max-width: 600px) {
  .city-map-page {
    padding-bottom: calc(4.5rem + env(safe-area-inset-bottom, 0px) + 1.5rem);
  }
}
</style>
