<template>
  <!-- O familiar do herói na cena: chega andando, fica no lugar dele e comemora a vitória -->
  <div
    class="pixel-fighter is-familiar"
    :style="{ left: `${(arrived ? spot[0] : OFFSTAGE) * zoom}px`, top: `${spot[1] * zoom}px` }"
  >
    <span class="pixel-shadow" />
    <ActionSpritePlayer
      :manifest-url="`/sprites/familiars/${familiar}/manifest.json`"
      :action="action"
      :zoom="zoom"
      :flip="facesLeft && (moving || action !== 'run')"
      :size="48"
      fallback-mode="emoji"
      fallback-emoji="🐾"
      force-motion
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import type { FamiliarId } from '~/features/hero/composables/storyPeople';

/** px de arte à esquerda da cena, de onde ele vem */
const OFFSTAGE = -40;
const WALK_MS = 1600;
const CHEER_MS = 1300;

const props = defineProps<{
  familiar: FamiliarId;
  /** onde ele fica, em px de arte: o meio e a linha dos pés */
  spot: [number, number];
  zoom: number;
  facesLeft?: boolean;
  victorious?: boolean;
  /** o lugar dele está mudando: ele vai atrás correndo */
  moving?: boolean;
}>();

const arrived = ref(false);
const walking = ref(true);
const cheering = ref(false);
const action = computed(() =>
  walking.value || props.moving ? 'run' : cheering.value ? 'victory' : 'idle',
);

let start: ReturnType<typeof setTimeout> | undefined;
let stop: ReturnType<typeof setTimeout> | undefined;
let calm: ReturnType<typeof setTimeout> | undefined;

function walkIn() {
  clearTimeout(start);
  clearTimeout(stop);
  arrived.value = false;
  walking.value = true;
  // um instante fora da cena, para a travessia começar de lá
  start = setTimeout(() => (arrived.value = true), 50);
  stop = setTimeout(() => (walking.value = false), 50 + WALK_MS);
}
onMounted(walkIn);
watch(
  () => props.victorious,
  (won) => {
    clearTimeout(calm);
    cheering.value = !!won;
    if (won) calm = setTimeout(() => (cheering.value = false), CHEER_MS);
  },
);
onBeforeUnmount(() => [start, stop, calm].forEach((timer) => clearTimeout(timer)));
</script>

<style scoped src="./pixelArena.css"></style>
<style scoped>
.pixel-fighter.is-familiar {
  z-index: 2;
  transition:
    left 1.6s linear,
    top 1.6s linear;
}
</style>
