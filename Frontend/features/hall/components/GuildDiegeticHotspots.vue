<template>
  <div class="diegetic-hotspots-layer">
    <!-- ÁREA DO MEZANINO → /calendar. A porta dupla que abre atrás dela é o GuildCalendarDoor -->
    <button
      class="staircase-hotspot-zone"
      type="button"
      :aria-label="CALENDAR_TOOLTIP"
      @click="onStairsClick"
      @mouseenter="onStairsHover"
      @mouseleave="onStairsLeave"
      @focus="onStairsHover"
      @blur="onStairsLeave"
    />

    <!-- FLÂMULA PENDURADA NO MEZANINO BALANÇANDO AO FOCAR A ESCADARIA -->
    <GuildStaircasePennant
      :is-hovered="isStairsActive"
      :is-zooming="isTransitioning"
      @hover="onStairsHover"
      @leave="onStairsLeave"
      @click="onStairsClick"
    />

    <!-- HOTSPOT DIREITO: PORTAL ANIMADO DA BIBLIOTECA DA GUILDA (/projects) -->
    <GuildLibraryPortal
      :is-transitioning="isTransitioning"
      :force-open="isRightDoorHovered"
      @hover="onLibraryHover"
      @leave="onLibraryLeave"
      @door-click="onLibraryClick"
    />

    <!-- EASTER EGG: CANECA DE HIDROMEL NA MESA -->
    <div
      class="hotspot-area mead-easter-egg-area"
      :class="{ 'animate-mead-toast': isMeadToasting }"
      @click="triggerMeadInteraction"
      @mouseenter="emit('updateTooltip', '🍺 Brindar com Caneca de Hidromel')"
      @mouseleave="emit('updateTooltip', null)"
    >
      <span v-if="isMeadToasting" class="mead-foam-bubbles">🍺✨ Saúde!</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import GuildLibraryPortal from '~/features/hall/components/GuildLibraryPortal.vue';
import GuildStaircasePennant from '~/features/hall/components/GuildStaircasePennant.vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';

const props = defineProps<{
  isTransitioning?: boolean;
  isRightDoorHovered?: boolean;
  isStairsHovered?: boolean;
}>();

const emit = defineEmits<{
  (e: 'openReception'): void;
  (e: 'updateTooltip', tooltip: string | null): void;
  (e: 'rightDoorHover'): void;
  (e: 'rightDoorLeave'): void;
  (e: 'rightDoorClick'): void;
  (e: 'stairsHover'): void;
  (e: 'stairsLeave'): void;
  (e: 'stairsClick'): void;
}>();

const { playCoinsSound, playPennantFlutterSound } = useGuildAudio();

const CALENDAR_TOOLTIP = '📜 Calendário: os prazos e eventos do mês';

const isStairsHoveredLocal = ref(false);
const isStairsActive = computed(() => isStairsHoveredLocal.value || Boolean(props.isStairsHovered));

function onStairsHover() {
  isStairsHoveredLocal.value = true;
  playPennantFlutterSound();
  emit('updateTooltip', CALENDAR_TOOLTIP);
  emit('stairsHover');
}

function onStairsLeave() {
  isStairsHoveredLocal.value = false;
  emit('updateTooltip', null);
  emit('stairsLeave');
}

function onStairsClick() {
  isStairsHoveredLocal.value = true;
  playPennantFlutterSound();
  emit('stairsClick');
}

function onLibraryHover() {
  emit('updateTooltip', '📜 Acessar Biblioteca de Arquivos e Projetos');
  emit('rightDoorHover');
}

function onLibraryLeave() {
  emit('updateTooltip', null);
  emit('rightDoorLeave');
}

function onLibraryClick() {
  emit('rightDoorClick');
}

const isMeadToasting = ref(false);

// Easter Egg: Caneca de Hidromel
function triggerMeadInteraction() {
  playCoinsSound();
  isMeadToasting.value = true;
  setTimeout(() => {
    isMeadToasting.value = false;
  }, 900);
}
</script>

<style scoped>
/* CAMADA DE HOTSPOTS DIEGÉTICOS ADICIONAIS */
.diegetic-hotspots-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 5;
  transition: transform 0.3s ease;
  /* a camada cobre a cena inteira: sem isso ela engolia o mouse das vinhetas e da folha de missões */
  pointer-events: none;
}

.staircase-hotspot-zone,
.hotspot-area,
.diegetic-hotspots-layer :deep(.staircase-pennant-wrapper) {
  pointer-events: auto;
}

/* SUPER ULTRAWIDE (32:9, 5120x1440 e superior - min-aspect-ratio: 2.4/1): Sincroniza os hotspots com ancoragem 50% 50% e compensação de object-position */
@media (min-aspect-ratio: 2.4/1) {
  .diegetic-hotspots-layer {
    transform: translate(9%, 22.5%) scale(1.353);
    transform-origin: 50% 50%;
  }
}

.hotspot-area {
  position: absolute;
  cursor: pointer;
  text-decoration: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  transition: all 0.3s ease;
  -webkit-tap-highlight-color: transparent;
}

/* HOTSPOT CENTRAL: ESCADARIA & MEZANINO (/calendar) */
.staircase-hotspot-zone {
  position: absolute;
  top: 13%;
  left: 41.5%;
  width: 12.6%;
  height: 25%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  z-index: 5;
  -webkit-tap-highlight-color: transparent;
}

.staircase-hotspot-zone:focus-visible {
  outline: 2px solid hsla(40, 90%, 70%, 0.8);
  outline-offset: 2px;
}

/* EASTER EGG: CANECA DE HIDROMEL NA MESA */
.mead-easter-egg-area {
  top: 108%;
  left: 25%;
  width: 7%;
  height: 14%;
  z-index: 9;
}

.mead-foam-bubbles {
  position: absolute;
  top: -22px;
  font-family: var(--font-guild-title, serif);
  font-weight: bold;
  font-size: 0.9rem;
  color: #fef08a;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.9);
  white-space: nowrap;
  pointer-events: none;
  animation: float-up-gold 0.9s ease-out forwards;
}

/* SUBIDA DO "SAÚDE!" DA CANECA */
@keyframes float-up-gold {
  0% {
    opacity: 0;
    transform: translateY(6px) scale(0.85);
  }
  20% {
    opacity: 1;
    transform: translateY(-8px) scale(1.1);
  }
  80% {
    opacity: 1;
    transform: translateY(-38px) scale(1.02);
  }
  100% {
    opacity: 0;
    transform: translateY(-56px) scale(0.95);
  }
}
</style>
