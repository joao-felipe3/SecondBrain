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
          <!-- PORTA DO MEZANINO E ESTANDARTE → GABINETE DO DIA (/day) -->
          <GuildDayDoorPortal
            :is-transitioning="isTransitioning"
            :force-open="isDayDoorHovered"
            @hover="onDayDoorHover"
            @click="handleDayDoorClick"
            @update-tooltip="(msg) => (hoverTooltip = msg)"
          />
          <GuildNpcLayer @update-tooltip="(msg) => (hoverTooltip = msg)" />
          <!-- MISSÕES DO DIA escritas na folha de pergaminho pintada no balcão -->
          <GuildCounterLedger @update-tooltip="(msg) => (hoverTooltip = msg)" @open="openReception" />
        </GuildSceneSpace>

        <!-- NPCS VIVOS & BALÕES DE FALA -->
        <GuildNpcSpeechBubble v-if="isPresent('dwarf-crate')" :is-mobile="isMobile" />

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
        @navigate-day="handleDayDoorClick"
      />

      <!-- MODAL DIEGÉTICO DE METRICAS (GRIMÓRIO DE REGISTRO) -->
      <GuildReceptionDesk />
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
import { useHallRoster } from '~/features/hall/composables/useHallRoster';
import GuildCounterLedger from '~/features/hall/components/GuildCounterLedger.vue';
import GuildNpcSpeechBubble from '~/features/hall/components/GuildNpcSpeechBubble.vue';
import GuildArchPortal from '~/features/hall/components/GuildArchPortal.vue';
import GuildDiegeticHotspots from '~/features/hall/components/GuildDiegeticHotspots.vue';
import GuildTopBanner from '~/features/hall/components/GuildTopBanner.vue';
import GuildMobileJournal from '~/features/hall/components/GuildMobileJournal.vue';
import GuildReceptionDesk from '~/features/hall/components/GuildReceptionDesk.vue';
import GuildBackDoorPortal from '~/features/hall/components/GuildBackDoorPortal.vue';
import GuildDayDoorPortal from '~/features/hall/components/GuildDayDoorPortal.vue';

definePageMeta({
  layout: false,
});

const router = useRouter();
const { isMobile, windowWidth, windowHeight } = useResponsive();
const { isPresent } = useHallRoster();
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
// Porta do mezanino (Gabinete do Dia): idem
const isDayDoorHovered = ref(false);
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
  if (!L) return {} as Record<string, string>;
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
    : ({} as Record<string, string>);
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
      isDayDoorHovered.value = false;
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

function onDayDoorHover() {
  prefetchSceneRoute('/day');
  if (!isNavigating.value) zoomTransformOrigin.value = '56% 23%';
}

/** Porta do mezanino → Gabinete do Dia. */
async function handleDayDoorClick() {
  if (isNavigating.value) return;

  isDayDoorHovered.value = true;
  await navigateThroughPortal(0.56, '56% 23%', '/day', () => {
    if (isMobile.value) playDoorOpenSound(400);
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

<style scoped src="../features/hall/styles/hall-page.css"></style>
