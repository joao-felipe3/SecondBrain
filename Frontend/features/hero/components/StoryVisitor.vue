<template>
  <!-- Alguém da história na cena, no lugar do monstro: respira e, de tempos em tempos, faz o seu gesto -->
  <div
    class="pixel-fighter is-visitor"
    :style="{ left: `${spot[0] * zoom}px`, top: `${spot[1] * zoom}px` }"
  >
    <span class="pixel-shadow" />
    <ActionSpritePlayer
      :manifest-url="`/sprites/people/${person}/manifest.json`"
      :action="gesturing ? 'gesture' : 'idle'"
      :zoom="zoom"
      :flip="gesturing && turns"
      :size="64"
      fallback-mode="emoji"
      fallback-emoji="🧑"
      force-motion
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import {
  STORY_PEOPLE,
  type StoryPerson,
  type StoryPersonId,
} from '~/features/hero/composables/storyPeople';

const FIRST_MS = 900;
const GESTURE_MS = 1700;
const REST_MS = 4300;

const props = defineProps<{
  person: StoryPersonId;
  /** onde fica, em px de arte: o meio e a linha dos pés */
  spot: [number, number];
  zoom: number;
}>();

const turns = computed(() => !!(STORY_PEOPLE[props.person] as StoryPerson).turns);
const gesturing = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
function next(ms: number) {
  timer = setTimeout(() => {
    gesturing.value = !gesturing.value;
    next(gesturing.value ? GESTURE_MS : REST_MS);
  }, ms);
}
onMounted(() => next(FIRST_MS));
onBeforeUnmount(() => clearTimeout(timer));
</script>

<style scoped src="./pixelArena.css"></style>
<style scoped>
.pixel-fighter.is-visitor {
  z-index: 1;
}
.pixel-fighter.is-visitor .pixel-shadow {
  width: calc(var(--z) * 34);
  height: calc(var(--z) * 8);
}
</style>
