<template>
  <div class="city-door" :class="{ 'is-lit': lit }">
    <span class="city-door-glow" :style="DOOR_STYLE" aria-hidden="true" />
    <button
      class="city-door-hit"
      type="button"
      :style="HIT_STYLE"
      :title="TOOLTIP"
      aria-label="Abrir a porta do Saguão para a Praça Central de Athenodora"
      :disabled="isTransitioning"
      @mouseenter="onEnter"
      @mouseleave="onLeave"
      @focus="onEnter"
      @blur="onLeave"
      @click="emit('click')"
    >
      <span class="city-door-arch" aria-hidden="true">
        <span class="city-door-leaf" />
        <span class="city-door-knob" />
      </span>
      <span class="city-door-label">Praça Central</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { HALL_IMAGE } from '~/composables/scene/useSceneSpace';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';

defineProps<{ isTransitioning?: boolean }>();
const emit = defineEmits<{
  (event: 'hover'): void;
  (event: 'click'): void;
}>();

const TOOLTIP = 'Praça Central de Athenodora';
const DOOR = { x: 3220, y: 1805, w: 330, h: 455 } as const;
const HIT = { x: 3175, y: 1760, w: 430, h: 540 } as const;
type SceneBox = { x: number; y: number; w: number; h: number };
const pct = (value: number) => `${+(value * 100).toFixed(4)}%`;
const box = (rect: SceneBox) => ({
  left: pct(rect.x / HALL_IMAGE.width),
  top: pct(rect.y / HALL_IMAGE.height),
  width: pct(rect.w / HALL_IMAGE.width),
  height: pct(rect.h / HALL_IMAGE.height),
});
const DOOR_STYLE = box(DOOR);
const HIT_STYLE = box(HIT);
const hovered = ref(false);
const lit = computed(() => hovered.value);
const { playDoorOpenSound, playDoorCloseSound } = useGuildAudio();

function onEnter() {
  if (!lit.value) playDoorOpenSound(450);
  hovered.value = true;
  emit('hover');
}

function onLeave() {
  if (hovered.value) playDoorCloseSound(350);
  hovered.value = false;
}

defineExpose({ DOOR, HIT, TOOLTIP });
</script>

<style scoped>
.city-door {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.city-door-glow,
.city-door-hit {
  position: absolute;
}

.city-door-glow {
  opacity: 0;
  border-radius: 50% 50% 4% 4%;
  background: radial-gradient(ellipse at 50% 62%, rgb(255 208 113 / 48%), transparent 72%);
  filter: blur(8px);
  transition: opacity 0.25s ease;
}

.city-door-hit {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: end;
  gap: 0.2rem;
  padding: 4% 9% 3%;
  overflow: hidden;
  border: 0;
  border-radius: 50% 50% 2% 2%;
  background: linear-gradient(180deg, rgb(87 49 22 / 92%), rgb(33 20 13 / 98%));
  box-shadow:
    inset 0 0 0 2px #c08b48,
    inset 0 0 0 5px rgb(38 23 13 / 95%),
    0 0 0 2px rgb(255 224 162 / 42%),
    0 8px 15px rgb(0 0 0 / 52%);
  color: #ffe4ab;
  cursor: pointer;
  pointer-events: auto;
  -webkit-tap-highlight-color: transparent;
}

.city-door-arch {
  position: absolute;
  inset: 7% 14% 22%;
  overflow: hidden;
  border: 2px solid #d7a258;
  border-bottom: 3px solid #d7a258;
  border-radius: 50% 50% 0 0;
  background:
    linear-gradient(90deg, transparent 49%, rgb(215 162 88 / 65%) 50%, transparent 51%),
    linear-gradient(180deg, rgb(249 197 107 / 48%), rgb(47 27 16 / 97%) 72%);
  box-shadow: inset 0 0 12px rgb(255 218 142 / 26%);
}

.city-door-leaf {
  position: absolute;
  inset: 15% 8% 0;
  border: 1px solid rgb(227 179 103 / 75%);
  border-bottom: 0;
  border-radius: 48% 48% 0 0;
  background: linear-gradient(90deg, rgb(40 22 12 / 15%), rgb(45 25 13 / 78%));
}

.city-door-knob {
  position: absolute;
  right: 28%;
  bottom: 35%;
  width: 4px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #ffd77e;
  box-shadow: 0 0 6px #ffd77e;
}

.city-door-label {
  position: relative;
  z-index: 1;
  max-width: 100%;
  font: 700 clamp(7px, 0.68vw, 12px)/1.1 var(--font-guild-body, sans-serif);
  text-shadow: 0 1px 4px #170c06;
  white-space: nowrap;
}

.is-lit .city-door-glow {
  opacity: 1;
}

.city-door-hit:hover,
.city-door-hit:focus-visible {
  filter: brightness(1.2);
  outline: 2px solid #ffe7b0;
  outline-offset: 3px;
}

.city-door-hit:disabled {
  cursor: default;
}

@media (prefers-reduced-motion: reduce) {
  .city-door-glow {
    transition: none;
  }
}
</style>
