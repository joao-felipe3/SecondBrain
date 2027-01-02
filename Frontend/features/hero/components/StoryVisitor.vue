<template>
  <!-- Alguém da história na cena, no lugar do monstro: respira e, de tempos em tempos, faz o seu gesto -->
  <div
    class="pixel-fighter is-visitor"
    :style="{ left: `${spot[0] * zoom}px`, top: `${spot[1] * zoom}px` }"
  >
    <span v-if="who.hangs" class="rope" />
    <span class="pixel-shadow" />
    <ActionSpritePlayer
      :manifest="manifest"
      :manifest-url="person ? `/sprites/people/${person}/manifest.json` : ''"
      :action="action"
      :zoom="zoom"
      :flip="gesturing && !quiet && !!who.turns"
      :size="64"
      fallback-mode="emoji"
      fallback-emoji="🧑"
      force-motion
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ActionSpritePlayer, {
  type SpriteManifest,
} from '~/features/hero/components/ActionSpritePlayer.vue';
import {
  STORY_PEOPLE,
  type StoryPerson,
  type StoryPersonId,
} from '~/features/hero/composables/storyPeople';

const FIRST_MS = 900;
const GESTURE_MS = 1700;
const REST_MS = 4300;

const props = defineProps<{
  person?: StoryPersonId;
  /** quem não vem do site: o personagem querido, com as folhas guardadas no servidor */
  manifest?: SpriteManifest;
  /** onde fica, em px de arte: o meio e a linha dos pés */
  spot: [number, number];
  zoom: number;
  /** só respira: na roda do acampamento, quem gesticula é quem está falando */
  quiet?: boolean;
}>();

const who = computed((): Partial<StoryPerson> => (props.person ? STORY_PEOPLE[props.person] : {}));
const gesturing = ref(false);
const action = computed(() => {
  // quem tem a pose sentada espera a vez sentado
  if (props.quiet) return props.manifest?.actions.sit ? 'sit' : 'idle';
  return gesturing.value ? 'gesture' : 'idle';
});
let timer: ReturnType<typeof setTimeout> | undefined;
function next(ms: number) {
  timer = setTimeout(() => {
    gesturing.value = !gesturing.value;
    next(gesturing.value ? GESTURE_MS : REST_MS);
  }, ms);
}
onMounted(() => next(FIRST_MS));
// quem toma a palavra gesticula logo, sem esperar a vez no ciclo
watch(
  () => props.quiet,
  (quiet) => {
    if (quiet) return;
    clearTimeout(timer);
    gesturing.value = true;
    next(GESTURE_MS);
  },
);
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
/* continua a corda do desenho até sair da cena */
.rope {
  position: absolute;
  bottom: calc(var(--z) * 111);
  left: calc(50% - var(--z) * 2);
  width: calc(var(--z) * 3);
  height: 100vh;
  background: linear-gradient(90deg, #1a1423 33%, #8a5632 33% 67%, #1a1423 67%);
}
</style>
