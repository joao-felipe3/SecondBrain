<template>
  <div ref="viewportEl" class="viewport" :class="{ 'is-mobile-view': isMobile }">
    <!-- OVERLAY DE TRANSIÇÃO DE LUZ (FADE DIEGÉTICO DURANTE CAMERA ZOOM) -->
    <div class="light-transition-overlay" :class="{ 'is-active': isTransitioning }"></div>

    <!-- CÂMERA: no mobile é o "mundo" (a imagem inteira) que o dedo arrasta na horizontal -->
    <div ref="cameraEl" class="hall-camera" :style="cameraStyle">
      <!-- CONTAINER SAFE ZONE 16:9 (WORLD SPACE - PROPORÇÃO TRAVADA 16:9) -->
      <div
        class="safe-zone"
        ref="safeZoneEl"
        :class="{
          'is-camera-zooming': isTransitioning,
        }"
        :style="{
          ...safeZoneStyle,
          transformOrigin: zoomTransformOrigin,
        }"
      >
        <!-- IMAGEM DE FUNDO MASTER (DESKTOP 16:9 / MOBILE PORTRAIT) -->
        <img
          :src="backgroundImageUrl"
          alt="Saguão da Guilda Master Background"
          class="master-bg"
          width="5056"
          height="3392"
          fetchpriority="high"
          decoding="sync"
        />

        <!-- CANVAS DE PARTÍCULAS & VFX (LAREIRA E POEIRA DOURADA 60 FPS) -->
        <GuildParticlesCanvas />

        <!-- CAMADA DE EFEITOS VISUAIS DE ILUMINAÇÃO & LABAREDAS 2D (VFX LAYER) -->
        <GuildVfxLayer />

        <!-- VIDA NA CENA (primeiro plano): silhuetas que ficam na frente do fogo/tochas do GuildVfxLayer -->
        <GuildSceneSpace :z-index="5">
          <GuildNpcLayer layer="foreground" />
        </GuildSceneSpace>

        <!-- brilho da lareira por cima das vinhetas da frente (a área delas pulsa junto com o chão em volta) -->
        <GuildVfxLayer part="hearth-glow" />

        <!-- VIDA NA CENA: contêiner alinhado à imagem de fundo (frações da imagem) -->
        <GuildSceneSpace>
          <!-- PORTA DO FUNDO DO SALÃO CENTRAL → TAVERNA DA GUILDA (/shop). Antes das vinhetas: os NPCs das
               mesas da frente continuam clicáveis por cima dela -->
          <GuildBackDoorPortal
            :is-transitioning="isTransitioning"
            :force-open="isBackDoorHovered"
            @hover="onBackDoorHover"
            @click="handleBackDoorClick"
            @update-tooltip="(msg) => (hoverTooltip = msg)"
          />
          <GuildNpcLayer @update-tooltip="(msg) => (hoverTooltip = msg)" />
          <!-- MISSÕES DO DIA escritas na folha de pergaminho pintada no balcão -->
          <GuildCounterLedger @update-tooltip="(msg) => (hoverTooltip = msg)" @open="openReception" />
        </GuildSceneSpace>

        <!-- NPCS VIVOS & BALÕES DE FALA -->
        <GuildNpcSpeechBubble :is-mobile="isMobile" />

        <!-- ARCO DA ESQUERDA (MURAL DE MISSÕES) -->
        <GuildArchPortal
          :is-mobile="isMobile"
          :is-hovered="isLeftArchHovered"
          @click="handleLeftArchClick"
          @hover="onLeftArchHover"
          @leave="onLeftArchLeave"
        />

        <!-- HOTSPOTS DIEGÉTICOS (BIBLIOTECA, ESCADARIA/FLÂMULA, WIDGET DO LIVRO, EASTER EGGS) -->
        <GuildDiegeticHotspots
          :is-mobile="isMobile"
          :is-transitioning="isTransitioning"
          :is-right-door-hovered="isRightDoorHovered"
          :is-stairs-hovered="isStairsHovered"
          @open-reception="openReception"
          @right-door-hover="onRightDoorHover"
          @right-door-leave="onRightDoorLeave"
          @right-door-click="handleRightDoorClick"
          @stairs-hover="onStairsHover"
          @stairs-leave="onStairsLeave"
          @stairs-click="handleStairsClick"
          @update-tooltip="(msg) => (hoverTooltip = msg)"
        />

        <!-- TOOLTIP DIEGÉTICO FLUTUANTE (DESKTOP) -->
        <Transition name="fade-tooltip">
          <div v-if="hoverTooltip && !isMobile && !isLeftArchHovered" class="diegetic-tooltip-container">
            <UiParchmentCard class="tooltip-parchment-box">
              <span class="tooltip-text">{{ hoverTooltip }}</span>
            </UiParchmentCard>
          </div>
        </Transition>
      </div>
    </div>

    <!-- DICA DE ARRASTE (mobile, primeira visita): some no primeiro arraste -->
    <Transition name="fade-tooltip">
      <div v-if="isMobile && showPanHint" class="pan-hint" aria-hidden="true">
        <span class="pan-hint-arrow">‹</span>
        <span class="pan-hint-text">Arraste para explorar o salão</span>
        <span class="pan-hint-arrow">›</span>
      </div>
    </Transition>

    <Transition name="fade-tooltip">
      <div v-if="hallAssetLoading" class="hall-asset-loader" role="status" aria-live="polite">
        <span>Preparando o Saguão</span>
        <progress :value="hallAssetLoaded" :max="hallAssetTotal || 1"></progress>
      </div>
    </Transition>

    <!-- CAMADA 3: HUD ANCORADO NA TELA FÍSICA (SCREEN SPACE) -->
    <div class="guild-hud-layer">
      <!-- BANNER SUPERIOR DE BOAS-VINDAS À GUILDA + MUTE CONTROL -->
      <GuildTopBanner :is-muted="isMuted" @toggle-mute="toggleMute" />

      <!-- BARRA FLUTUANTE DE NAVEGAÇÃO DIÁRIA (MOBILE) -->
      <GuildMobileJournal
        :is-mobile="isMobile"
        @open-reception="openReception"
        @play-door-open="playDoorOpenSound"
        @navigate-tasks="handleLeftArchClick"
        @navigate-projects="handleRightDoorClick"
        @navigate-calendar="handleStairsClick"
        @navigate-shop="handleBackDoorClick"
      />

      <!-- MODAL DIEGÉTICO DE METRICAS (GRIMÓRIO DE REGISTRO) -->
      <GuildReceptionDesk />

      <!-- FICHA DO HERÓI (abre pelo medalhão do banner) -->
      <HeroCharacterSheet />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, onActivated, onDeactivated, nextTick } from 'vue';
import { mobileStageLayout } from '~/composables/scene/useSceneSpace';
import { preloadHallAssets } from '~/features/hall/composables/useHallLife';
import { useHallPan } from '~/features/hall/composables/useHallPan';
import { useRouter } from 'vue-router';
import { useResponsive } from '~/composables/ui/useResponsive';
import { useUiGuildStore } from '~/stores/uiGuild';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { prefetchSceneRoute } from '~/composables/ui/useRoutePrefetch';
import { useAppBootstrap } from '~/composables/ui/useAppBootstrap';

import UiParchmentCard from '~/components/ui/diegetic/UiParchmentCard.vue';
import GuildParticlesCanvas from '~/features/hall/components/GuildParticlesCanvas.vue';
import GuildVfxLayer from '~/features/hall/components/GuildVfxLayer.vue';
import GuildSceneSpace from '~/features/hall/components/GuildSceneSpace.vue';
import GuildNpcLayer from '~/features/hall/components/GuildNpcLayer.vue';
import GuildCounterLedger from '~/features/hall/components/GuildCounterLedger.vue';
import GuildNpcSpeechBubble from '~/features/hall/components/GuildNpcSpeechBubble.vue';
import GuildArchPortal from '~/features/hall/components/GuildArchPortal.vue';
import GuildDiegeticHotspots from '~/features/hall/components/GuildDiegeticHotspots.vue';
import GuildTopBanner from '~/features/hall/components/GuildTopBanner.vue';
import GuildMobileJournal from '~/features/hall/components/GuildMobileJournal.vue';
import GuildReceptionDesk from '~/features/hall/components/GuildReceptionDesk.vue';
import GuildBackDoorPortal from '~/features/hall/components/GuildBackDoorPortal.vue';
import HeroCharacterSheet from '~/features/hero/components/HeroCharacterSheet.vue';

definePageMeta({
  layout: false,
});

const router = useRouter();
const { isMobile, windowWidth, windowHeight } = useResponsive();
const uiGuildStore = useUiGuildStore();
const taskStore = useTaskStore();
const projectStore = useProjectStore();
const {
  isMuted,
  toggleMute,
  playSFX,
  playDoorOpenSound,
  playPortalHumSound,
  playPennantFlutterSound,
  playCoinsSound,
} = useGuildAudio();

// Estado da Animação de Transição (Camera Zoom)
const isTransitioning = ref(false);
const isNavigating = ref(false);
const zoomTransformOrigin = ref('16% 45%');
const safeZoneEl = ref<HTMLElement | null>(null);
let isHallActive = true;

// Estado de Hover/Ativação do Arco da Esquerda (SVG Path)
const isLeftArchHovered = ref(false);
// Estado de Hover/Ativação da Escadaria Central / Mezanino (Flâmula & Calendário)
const isStairsHovered = ref(false);
// Estado de Hover/Ativação do Portal da Direita (Biblioteca)
const isRightDoorHovered = ref(false);
// Porta do fundo (Taverna): fica acesa durante a transição, como as outras portas
const isBackDoorHovered = ref(false);
const hoverTooltip = ref<string | null>(null);
const { isReady: bootstrapReady } = useAppBootstrap();
const hallAssetLoading = ref(!bootstrapReady.value);
const hallAssetLoaded = ref(0);
const hallAssetTotal = ref(1);
let stopHallPreload: (() => void) | null = null;

// Mesma cena no desktop e no mobile: no mobile o palco 16:9 é o do desktop, só que maior e
// dentro de um "mundo" arrastável (a imagem inteira, com abóbadas e lustres no topo)
const backgroundImageUrl = '/imagens/Entrada-expandida.webp';

const mobileLayout = computed(() =>
  isMobile.value ? mobileStageLayout(windowWidth.value, windowHeight.value) : null,
);

const px = (n: number) => `${n.toFixed(2)}px`;
const safeZoneStyle = computed<Record<string, string>>(() => {
  const L = mobileLayout.value;
  if (!L) return {};
  return {
    position: 'absolute',
    left: px(L.stageLeft),
    top: px(L.stageTop),
    width: px(L.stageW),
    height: px(L.stageH),
    maxWidth: 'none',
    maxHeight: 'none',
  };
});
const cameraStyle = computed<Record<string, string>>(() => {
  const L = mobileLayout.value;
  return L
    ? { width: px(L.worldW), display: 'block', inset: 'auto', left: '0', top: '0', height: '100%' }
    : {};
});

// câmera arrastável (só mobile) + dica de arraste na primeira visita
const viewportEl = ref<HTMLElement | null>(null);
const cameraEl = ref<HTMLElement | null>(null);
const PAN_HINT_KEY = 'guild-hall-pan-hint-seen';
const showPanHint = ref(false);
function hidePanHint() {
  showPanHint.value = false;
  try {
    localStorage.setItem(PAN_HINT_KEY, '1');
  } catch {
    /* armazenamento bloqueado: a dica só volta na próxima visita */
  }
}
const { panTo, centerOn } = useHallPan({
  surface: viewportEl,
  camera: cameraEl,
  bounds: computed(() => {
    const L = mobileLayout.value;
    return L ? { min: L.panMin, max: L.panMax, start: L.panStart } : null;
  }),
  onFirstDrag: hidePanHint,
});

/** no mobile, leva a câmera até o ponto do palco (frações) antes do zoom do portal */
async function bringIntoView(stageX: number, duration = 260) {
  const L = mobileLayout.value;
  if (!L) return;
  await panTo(centerOn(L.stageLeft + stageX * L.stageW), duration);
}

function waitForCameraTransition(): Promise<void> {
  const element = safeZoneEl.value;
  if (!element) return Promise.resolve();

  return new Promise((resolve) => {
    let timeout: ReturnType<typeof setTimeout>;
    const finish = () => {
      clearTimeout(timeout);
      element.removeEventListener('transitionend', onTransitionEnd);
      resolve();
    };
    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.target === element && event.propertyName === 'transform') {
        finish();
      }
    };

    element.addEventListener('transitionend', onTransitionEnd);
    timeout = setTimeout(finish, 260);
  });
}

async function navigateThroughPortal(
  stageX: number,
  transformOrigin: string,
  destination: string,
  playTransitionSound: () => void,
) {
  if (isNavigating.value) return;
  isNavigating.value = true;
  prefetchSceneRoute(destination);

  try {
    await bringIntoView(stageX);
    if (!isHallActive) return;

    zoomTransformOrigin.value = transformOrigin;
    playTransitionSound();
    isTransitioning.value = true;
    await nextTick();
    const transitionDone = waitForCameraTransition();
    await new Promise((resolve) => setTimeout(resolve, 90));

    if (isHallActive) {
      await Promise.all([transitionDone, router.push(destination)]);
    }
  } finally {
    if (isHallActive) {
      isTransitioning.value = false;
      isNavigating.value = false;
      isLeftArchHovered.value = false;
      isStairsHovered.value = false;
      isRightDoorHovered.value = false;
    }
  }
}

// Eventos do Arco da Esquerda (Mural de Missões)
function onLeftArchHover() {
  isLeftArchHovered.value = true;
  prefetchSceneRoute('/tasks');
  if (!isNavigating.value) {
    zoomTransformOrigin.value = '16% 45%';
  }
}

function onLeftArchLeave() {
  if (!isNavigating.value) {
    isLeftArchHovered.value = false;
  }
}

// Clique/Toque no Arco da Esquerda -> Portal Glow + Camera Zoom + SFX + Redirecionamento para /tasks
async function handleLeftArchClick() {
  if (isNavigating.value) return;

  isLeftArchHovered.value = true;
  await navigateThroughPortal(0.16, '16% 45%', '/tasks', () => {
    if (isMobile.value) {
      playPortalHumSound();
    }
    playSFX('footsteps-stone');
  });
}

// Eventos da Escadaria Central / Mezanino (Cartografia & Calendário)
function onStairsHover() {
  isStairsHovered.value = true;
  prefetchSceneRoute('/calendar');
  if (!isNavigating.value) {
    zoomTransformOrigin.value = '48% 25%';
  }
}

function onStairsLeave() {
  if (!isNavigating.value) {
    isStairsHovered.value = false;
  }
}

async function handleStairsClick() {
  if (isNavigating.value) return;

  isStairsHovered.value = true;
  await navigateThroughPortal(0.48, '48% 25%', '/calendar', () => {
    if (isMobile.value) {
      playPennantFlutterSound();
    }
    playSFX('footsteps-stone');
  });
}

// Eventos da Porta da Direita (Biblioteca de Arquivos & Projetos)
function onRightDoorHover() {
  isRightDoorHovered.value = true;
  prefetchSceneRoute('/projects');
  if (!isNavigating.value) {
    zoomTransformOrigin.value = '85% 45%';
  }
}

function onRightDoorLeave() {
  if (!isNavigating.value) {
    isRightDoorHovered.value = false;
  }
}

async function handleRightDoorClick() {
  if (isNavigating.value) return;

  isRightDoorHovered.value = true;
  await navigateThroughPortal(0.85, '85% 45%', '/projects', () => {
    if (isMobile.value) {
      playDoorOpenSound(500);
    }
    playSFX('footsteps-stone');
  });
}

function onBackDoorHover() {
  prefetchSceneRoute('/shop');
  if (!isNavigating.value) zoomTransformOrigin.value = '46.2% 44%';
}

/** Porta do fundo do salão central → Taverna da Guilda (a loja de recompensas). */
async function handleBackDoorClick() {
  if (isNavigating.value) return;

  isBackDoorHovered.value = true;
  try {
    await navigateThroughPortal(0.462, '46.2% 44%', '/shop', () => {
      playDoorOpenSound(400);
      playCoinsSound();
      playSFX('footsteps-stone');
    });
  } finally {
    isBackDoorHovered.value = false;
  }
}

function openReception() {
  // abrir a folha de registro pelo balcão: som de papel, não de porta
  playSFX('paper');
  uiGuildStore.openReceptionModal();
}

onMounted(() => {
  try {
    showPanHint.value = !localStorage.getItem(PAN_HINT_KEY);
  } catch {
    showPanHint.value = true;
  }
  if (bootstrapReady.value) {
    hallAssetLoading.value = false;
  }
  stopHallPreload = preloadHallAssets(undefined, (loaded, total) => {
    hallAssetLoaded.value = loaded;
    hallAssetTotal.value = total;
    if (loaded >= total || bootstrapReady.value) {
      hallAssetLoading.value = false;
    }
  });
  uiGuildStore.setActiveRoom('hall');
  taskStore.loadTasks?.();
  projectStore.loadProjects?.();
});

onActivated(() => {
  isHallActive = true;
  isTransitioning.value = false;
  isNavigating.value = false;
  isLeftArchHovered.value = false;
  isStairsHovered.value = false;
  isRightDoorHovered.value = false;
  uiGuildStore.setActiveRoom('hall');
});

onDeactivated(() => {
  isHallActive = false;
});

onBeforeUnmount(() => {
  isHallActive = false;
  stopHallPreload?.();
  stopHallPreload = null;
});
</script>

<style scoped>
/* VIEWPORT OUTER CONTAINER (100vw x 100vh) */
.viewport {
  width: 100vw;
  height: 100vh;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #000;
  z-index: 100;
}

/* CÂMERA: no desktop só centraliza o palco; no mobile vira o mundo arrastável (estilo inline) */
.hall-camera {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* CONTAINER SAFE ZONE 16:9 (WORLD SPACE - PROPORÇÃO TRAVADA 16:9) */
.safe-zone {
  aspect-ratio: 16 / 9;
  position: relative;
  z-index: 2;
  width: 100vw;
  max-height: calc(100vw * 9 / 16);
  height: 100vh;
  max-width: calc(100vh * 16 / 9);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  overflow: visible;
}

.safe-zone.is-camera-zooming {
  will-change: transform;
}

.safe-zone.is-camera-zooming .master-bg {
  will-change: transform;
}

/* IMAGEM MASTER (5056x3392) DE FUNDO PANORÂMICO COM ZOOM & BLEED OPEN-MATTE */
.master-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: scale(1.7);
  transform-origin: 59.5% 66%;
  object-fit: cover;
  object-position: 59.5% 66%;
  pointer-events: none;
  z-index: 1;
  transition: transform 0.3s ease;
}

/* SUPER ULTRAWIDE (32:9, 5120x1440 e superior - min-aspect-ratio: 2.4/1): Zoom maior para preencher a largura extrema com ancoragem centralizada 50% 50% */
@media (min-aspect-ratio: 2.4/1) {
  .master-bg {
    transform: scale(2.3);
    transform-origin: 50% 50%;
    object-position: 50% 50%;
  }
}

/* MOBILE: a tela não rola; o dedo arrasta a câmera (useHallPan) */
.viewport.is-mobile-view {
  display: block;
  height: 100dvh;
  touch-action: none;
}

/* ESTADO DE ZOOM GPU LEVE NO CLIQUE DO PORTAL */
.safe-zone.is-camera-zooming {
  transform: scale(2.15) translate3d(0, 0, 0);
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.viewport.is-mobile-view .safe-zone.is-camera-zooming {
  transform: scale(1.85) translate3d(0, 0, 0);
}

/* CAMADA 3: HUD ANCORADO NA TELA FÍSICA (SCREEN SPACE) */
.guild-hud-layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 50;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px)
    env(safe-area-inset-left, 0px);
}

/* OVERLAY DE ILUMINAÇÃO TRANSIÇÃO DE TELA (WHITE/GOLD FLASH FADE-IN) */
.light-transition-overlay {
  position: fixed;
  inset: 0;
  background: radial-gradient(
    circle at 16% 45%,
    rgba(255, 235, 175, 0.95) 0%,
    rgba(255, 170, 60, 0.85) 50%,
    rgba(20, 10, 5, 0.95) 100%
  );
  opacity: 0;
  pointer-events: none;
  z-index: 99;
  transition: opacity 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.light-transition-overlay.is-active {
  opacity: 1;
  pointer-events: auto;
}

/* TOOLTIP CONTAINER */
.diegetic-tooltip-container {
  position: absolute;
  bottom: 4%;
  left: 50%;
  transform: translateX(-50%);
  z-index: 20;
  pointer-events: none;
}

.tooltip-parchment-box {
  background: var(--guild-wood-dark, #1c140e) !important;
  color: var(--guild-parchment-base, #f4e4bc) !important;
  border: 1.5px solid var(--guild-gold-glow, #d4af37) !important;
  padding: 0.5rem 1.5rem !important;
  border-radius: 8px !important;
}

.tooltip-text {
  font-family: var(--font-guild-title, serif);
  font-size: 0.95rem;
  font-weight: bold;
}

/* DICA DE ARRASTE (MOBILE) */
.pan-hint {
  position: absolute;
  left: 50%;
  bottom: calc(128px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.45rem 1rem;
  border-radius: 999px;
  background: rgba(28, 20, 14, 0.82);
  border: 1px solid rgba(212, 175, 55, 0.6);
  color: var(--guild-parchment-base, #f4e4bc);
  font-family: var(--font-guild-title, serif);
  font-size: 0.85rem;
  white-space: nowrap;
  pointer-events: none;
}

.pan-hint-arrow {
  font-size: 1.3rem;
  line-height: 1;
  color: var(--guild-gold-glow, #ffc83d);
  animation: panHintNudge 1.2s ease-in-out infinite alternate;
}

.hall-asset-loader {
  position: absolute;
  left: 50%;
  bottom: calc(48px + env(safe-area-inset-bottom, 0px));
  z-index: 45;
  transform: translateX(-50%);
  display: grid;
  gap: 0.35rem;
  width: min(240px, calc(100vw - 48px));
  padding: 0.55rem 0.8rem;
  border-radius: 8px;
  background: rgba(28, 20, 14, 0.88);
  border: 1px solid rgba(212, 175, 55, 0.55);
  color: var(--guild-parchment-base, #f4e4bc);
  font-family: var(--font-guild-title, serif);
  text-align: center;
  pointer-events: none;
}

.hall-asset-loader progress {
  width: 100%;
  height: 4px;
  accent-color: var(--guild-gold-glow, #ffc83d);
}

.pan-hint-arrow:first-child {
  animation-direction: alternate-reverse;
}

@keyframes panHintNudge {
  from {
    transform: translateX(-3px);
  }
  to {
    transform: translateX(3px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .pan-hint-arrow {
    animation: none;
  }
}

.fade-tooltip-enter-active,
.fade-tooltip-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.fade-tooltip-enter-from,
.fade-tooltip-leave-to {
  opacity: 0;
  transform: translate(-50%, 10px);
}
</style>
