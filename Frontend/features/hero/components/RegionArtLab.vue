<template>
  <!-- Galeria de aprovação: as peças ampliadas sem borrar, por região, com os selos embaixo -->
  <section ref="gallery" class="region-art" aria-label="Arte das regiões 2 a 4">
    <h2>Arte das regiões 2 a 4</h2>
    <div class="region-tabs">
      <button
        v-for="r in REGION_ART"
        :key="r.id"
        type="button"
        :aria-pressed="region.id === r.id"
        @click="region = r"
      >
        {{ r.name }}
      </button>
    </div>
    <ul class="pieces">
      <li v-for="(label, id) in region.pieces" :key="id">
        <span class="frame">
          <img
            :src="`/sprites/regions/${region.id}/${id}.webp`"
            :alt="label"
            @load="enlarge($event.target as HTMLImageElement)"
          />
        </span>
        {{ label }}
      </li>
      <li v-if="region.id === 'ruinas'">
        <span class="frame">
          <ActionSpritePlayer
            manifest-url="/sprites/regions/arquivista-restaurando/manifest.json"
            action="idle"
            :zoom="1"
            :size="128"
            fallback-mode="emoji"
            fallback-emoji="📖"
            force-motion
          />
        </span>
        Arquivista restaurando
      </li>
    </ul>
    <h3>Selos do Mapa de Destinos</h3>
    <ul class="pieces">
      <li v-for="id in region.seals" :key="id">
        <span class="frame"
          ><img
            :src="`/sprites/regions/selos/${id}.webp`"
            :alt="id"
            @load="enlarge($event.target as HTMLImageElement)"
        /></span>
        {{ id }}
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import { REGION_ART, type RegionArt } from '~/features/hero/composables/regionArt';

const BOX = 144;
const region = shallowRef<RegionArt>(REGION_ART[0]!);

/** escala inteira, para o pixel não entortar */
function enlarge(img: HTMLImageElement) {
  if (!img.naturalWidth) return;
  const times = Math.max(1, Math.floor(BOX / Math.max(img.naturalWidth, img.naturalHeight)));
  img.style.width = `${img.naturalWidth * times}px`;
}

// a primeira região vem pronta do servidor e pode carregar antes de o @load existir
const gallery = ref<HTMLElement | null>(null);
onMounted(() => gallery.value?.querySelectorAll('img').forEach(enlarge));
</script>

<style scoped>
.region-art {
  margin-top: 2rem;
}
.region-art h2 {
  margin: 0 0 0.6rem;
  font-size: 1.1rem;
}
.region-art h3 {
  margin: 1rem 0 0.6rem;
  font-size: 0.95rem;
}
.region-tabs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.8rem;
}
.region-tabs button {
  padding: 0.35rem 0.8rem;
  border-radius: 6px;
  font: inherit;
  font-size: 0.85rem;
  color: hsl(25, 45%, 16%);
  background: linear-gradient(180deg, hsl(45, 85%, 72%), hsl(40, 75%, 56%));
  border: 1px solid hsl(38, 70%, 30%);
  cursor: pointer;
}
.region-tabs button[aria-pressed='true'] {
  outline: 2px solid hsl(0, 0%, 100%);
}
.pieces {
  display: flex;
  flex-wrap: wrap;
  gap: 0.8rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.pieces li {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.3rem;
  width: 10rem;
  font-size: 0.8rem;
  text-align: center;
}
.frame {
  display: grid;
  place-items: center;
  width: 10rem;
  height: 10rem;
  border-radius: 6px;
  background: hsl(15, 12%, 22%);
  overflow: hidden;
}
.frame img {
  image-rendering: pixelated;
}
</style>
