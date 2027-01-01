<!--
  O alto da Academia no celular: a mesa dos sábios (recorte do salão pintado), a placa com o nome e a estante, onde cada
  trilha é um tomo. Sobrando espaço, livros sem título e uma vela habitam a prateleira.
-->
<template>
  <header class="academy-top">
    <div class="top-scene" aria-hidden="true">
      <div class="top-art">
        <i class="top-glow is-lamp" />
        <i class="top-glow is-candles" />
      </div>
    </div>
    <NuxtLink to="/city" class="top-back"><span aria-hidden="true">‹</span> Mapa</NuxtLink>
    <div class="top-beam">
      <h1 class="top-plate">Academia dos Sábios</h1>
    </div>

    <div class="top-shelf">
      <div ref="row" class="tomes" role="group" aria-label="Suas trilhas de estudo">
        <button
          v-for="tome in tomes"
          :key="tome.id"
          type="button"
          class="tome"
          :class="{ 'is-active': tome.active }"
          :style="{ width: `${tome.w}px`, '--tall': tome.tall, '--leather': tome.color }"
          :aria-pressed="tome.active"
          :aria-label="tome.label"
          @click="$emit('select', tome.id)"
        >
          <span class="tome-title" :style="{ '--n': tome.spine.length }" aria-hidden="true">{{
            tome.spine
          }}</span>
          <i v-if="tome.due && !tome.active" class="tome-due" aria-hidden="true" />
        </button>
      </div>
      <p v-if="loading && !tracks.length" class="shelf-note" role="status">Abrindo a estante…</p>
      <!-- o que não cabe na largura quebra para a linha de baixo, escondida -->
      <div v-else class="shelf-decor" aria-hidden="true">
        <template v-for="n in 4" :key="n">
          <span class="lying" :class="{ 'has-candle': n % 2 }"><i /><i /><i /></span>
          <span class="standing"><i /><i /><i /></span>
        </template>
      </div>
      <button type="button" class="shelf-new" aria-label="Nova trilha" @click="$emit('create')">
        + Trilha
      </button>
    </div>
    <div class="top-board" aria-hidden="true" />
  </header>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { StudyTrack } from '../academy.types';
import { spineTitle, trackColor } from './academyBooks';

const props = defineProps<{
  tracks: StudyTrack[];
  activeId: string | null;
  dueCounts: Record<string, number>;
  loading: boolean;
}>();
defineEmits<{ select: [id: string]; create: [] }>();

const WIDTHS = [40, 35, 37, 35];
const HEIGHTS = [0.8, 0.7, 0.76, 0.67];

const tomes = computed(() =>
  props.tracks.map((track, i) => {
    const due = props.dueCounts[track.id] ?? 0;
    const { completedModules, totalModules } = track.summary;
    return {
      id: track.id,
      active: track.id === props.activeId,
      w: WIDTHS[i % WIDTHS.length]!,
      tall: HEIGHTS[i % HEIGHTS.length]!,
      color: trackColor(track.id),
      spine: spineTitle(track.title),
      /** há cartões para hoje: um pingo de cera (na trilha aberta quem conta é o índice) */
      due: due > 0,
      label: `${track.title}, ${completedModules}/${totalModules} módulos${due ? `, ${due} para revisar` : ''}`,
    };
  }),
);

/** com muitas trilhas a estante desliza de lado: a escolhida fica sempre à vista */
const row = ref<HTMLElement | null>(null);
watch(
  () => [props.activeId, props.tracks.length],
  async () => {
    await nextTick();
    const el = row.value;
    const tome = el?.querySelector<HTMLElement>('.is-active');
    if (el && tome) el.scrollTo?.({ left: tome.offsetLeft - (el.clientWidth - tome.offsetWidth) / 2 });
  },
  { immediate: true },
);
</script>

<style scoped src="./PhoneAcademyTop.css"></style>
