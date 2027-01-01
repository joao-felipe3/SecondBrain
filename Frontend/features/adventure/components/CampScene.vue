<template>
  <!-- O acampamento pintado, com o herói, o familiar e quem está na conversa em volta do fogo -->
  <div ref="frame" class="camp-scene" aria-hidden="true">
    <div class="pixel-fighter is-camper" :style="place(HERO_SPOT)">
      <span class="pixel-shadow" />
      <ActionSpritePlayer
        :manifest-url="heroManifest"
        action="idle"
        :zoom="zoom"
        :size="48"
        fallback-mode="emoji"
        force-motion
      />
    </div>
    <StoryVisitor
      v-if="partner"
      :manifest="partner"
      :spot="SEATS[0]!"
      :zoom="zoom"
      :quiet="!partnerTalks"
    />
    <StoryVisitor
      v-for="(person, seat) in cast"
      :key="person"
      :class="{ 'is-unseen': unseen && person === speaker }"
      :person="person"
      :spot="SEATS[partner ? seat + 1 : seat]!"
      :zoom="zoom"
      :quiet="person !== speaker"
    />
    <SceneFamiliar :key="shownFamiliar" :familiar="shownFamiliar!" :spot="FAMILIAR_SPOT" :zoom="zoom" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import ActionSpritePlayer, {
  type SpriteManifest,
} from '~/features/hero/components/ActionSpritePlayer.vue';
import { useClassHero, useHeroFamiliar } from '~/features/hero/composables/classHero';
import SceneFamiliar from '~/features/hero/components/SceneFamiliar.vue';
import StoryVisitor from '~/features/hero/components/StoryVisitor.vue';
import type { FamiliarId, StoryPersonId } from '~/features/hero/composables/storyPeople';

const props = defineProps<{
  cast: StoryPersonId[];
  speaker?: StoryPersonId | null;
  familiar: FamiliarId;
  /** o personagem querido: o lugar de frente para o herói é sempre dele */
  partner?: SpriteManifest;
  partnerTalks?: boolean;
  /** Nara é só um vulto na névoa até alguém ir atrás dela */
  unseen?: boolean;
}>();

/** `pausa-px.webp` tem 480×270; os lugares são o meio e a linha dos pés, nessa grade */
const WIDTH = 480;
const HERO_SPOT: [number, number] = [212, 174];
const FAMILIAR_SPOT: [number, number] = [252, 196];
const SEATS: [number, number][] = [
  [322, 158],
  [362, 190],
  [128, 190],
  [398, 160],
  [176, 142],
];

const heroManifest = useClassHero();
const shownFamiliar = useHeroFamiliar(computed(() => props.familiar));
const frame = ref<HTMLElement | null>(null);
const zoom = ref(1);
const place = ([x, y]: [number, number]) => ({
  left: `${x * zoom.value}px`,
  top: `${y * zoom.value}px`,
});

let resize: ResizeObserver | null = null;
const fit = () => (zoom.value = (frame.value?.clientWidth || WIDTH) / WIDTH);
onMounted(() => {
  fit();
  if (typeof ResizeObserver !== 'undefined' && frame.value) {
    resize = new ResizeObserver(fit);
    resize.observe(frame.value);
  }
});
onBeforeUnmount(() => resize?.disconnect());
</script>

<style scoped src="../../hero/components/pixelArena.css"></style>
<style scoped>
.camp-scene {
  position: relative;
  width: 100%;
  /* cabe na tela de foco sem esconder a conversa */
  max-width: calc(34vh * 16 / 9);
  min-width: 240px;
  margin: 0.4rem auto 0;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border: 2px solid #8a6231;
  border-radius: 10px;
  background: url('/sprites/scenes/pausa-px.webp') 0 0 / 100% 100%;
  image-rendering: pixelated;
  --z: 1px;
}
.camp-scene :deep(.is-unseen) {
  filter: brightness(0.15);
}
</style>
