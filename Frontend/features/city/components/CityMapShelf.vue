<template>
  <!-- faixa de lugares do celular: tocar no cartão leva o mapa até o prédio; "Entrar" abre o lugar -->
  <ul class="shelf" aria-label="Lugares de Athenodora">
    <li
      v-for="landmark in landmarks"
      :key="landmark.id"
      class="shelf-card"
      :class="{ 'is-selected': selected === landmark.id, 'is-off': !canEnter(landmark) }"
      :data-shelf-id="landmark.id"
    >
      <button
        type="button"
        class="shelf-pick"
        :aria-pressed="selected === landmark.id"
        @click="pick(landmark.id, $event)"
      >
        <span class="shelf-art" :style="artStyle(landmark)" aria-hidden="true" />
        <strong>{{ SHORT[landmark.id] ?? landmark.shortLabel }}</strong>
        <span class="sr-only">: mostrar no mapa</span>
      </button>
      <NuxtLink
        v-if="canEnter(landmark)"
        :to="landmark.room.path!"
        class="shelf-enter"
        :aria-label="landmark.cta"
        @click="emit('enter')"
      >
        Entrar ›
      </NuxtLink>
      <span v-else class="shelf-enter">Em obra</span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { GuildRoomId } from '~/composables/ui/useRoomNav';
import type { CityMapLandmark } from '../cityMapLandmarks';

const props = defineProps<{
  landmarks: CityMapLandmark[];
  art: string;
  selected: GuildRoomId;
}>();
const emit = defineEmits<{ select: [id: GuildRoomId]; enter: [] }>();

// o cartão é estreito: os nomes compridos ficam só na plaquinha do mapa
const SHORT: Partial<Record<GuildRoomId, string>> = {
  academy: 'Academia',
  training: 'Treino',
  home: 'Casa',
};

/** o cartão tocado na beirada entra inteiro na faixa */
function pick(id: GuildRoomId, event: Event) {
  emit('select', id);
  const card = (event.currentTarget as HTMLElement).closest('li');
  card?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
}

const canEnter = (landmark: CityMapLandmark) =>
  landmark.room.state === 'open' && Boolean(landmark.room.path);

// recorte do próprio mapa: a largura do cartão mostra 17% da ilustração, centrada no prédio
const CARD = { width: 132, height: 84 };
const ZOOM = 100 / 17;
const artHeight = (CARD.width * ZOOM * 768) / 1376;

function position(center: number, size: number, card: number) {
  const percent = (((center / 100) * size - card / 2) / (size - card)) * 100;
  return `${Math.min(100, Math.max(0, percent)).toFixed(2)}%`;
}

function artStyle(landmark: CityMapLandmark) {
  return {
    backgroundImage: `url(${props.art})`,
    backgroundSize: `${(ZOOM * 100).toFixed(1)}% auto`,
    backgroundPosition: `${position(landmark.x, CARD.width * ZOOM, CARD.width)} ${position(landmark.y, artHeight, CARD.height)}`,
  };
}
</script>

<style scoped>
.shelf {
  display: flex;
  gap: 10px;
  margin: 0;
  padding: 8px 12px 6px;
  overflow-x: auto;
  list-style: none;
  scrollbar-width: none;
}

.shelf::-webkit-scrollbar {
  display: none;
}

.shelf-card {
  flex: none;
  width: 132px;
  overflow: hidden;
  border: 1.5px solid #8d6730;
  border-radius: 14px;
  background: #2b1b11;
  box-shadow: 0 4px 10px rgb(0 0 0 / 50%);
}

.shelf-card.is-selected {
  border-color: #ffd27a;
  box-shadow: 0 0 12px rgb(255 184 77 / 70%);
}

.shelf-pick {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: #ffe3a1;
  text-align: left;
  cursor: pointer;
}

.shelf-art {
  display: block;
  width: 100%;
  height: 84px;
  background-repeat: no-repeat;
}

.shelf-card.is-off .shelf-art {
  filter: grayscale(0.6) brightness(0.7);
}

.shelf-pick strong {
  display: block;
  padding: 4px 9px 0;
  overflow: hidden;
  font: 700 0.88rem/1.25 var(--font-guild-title, serif);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shelf-enter {
  display: block;
  padding: 2px 9px 8px;
  color: #ffd27a;
  font: 600 0.75rem/1.4 var(--font-guild-body, sans-serif);
  text-decoration: none;
}

a.shelf-enter {
  min-height: 30px;
  padding-top: 4px;
}

.shelf-card.is-off .shelf-enter {
  color: #cdb48a;
}

.shelf-pick:focus-visible,
a.shelf-enter:focus-visible {
  outline: 2px solid #ffe3a6;
  outline-offset: -2px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@media (max-height: 520px) {
  .shelf-art {
    display: none;
  }
}
</style>
