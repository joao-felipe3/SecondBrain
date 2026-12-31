<template>
  <div class="viewport">
    <!-- OVERLAY DE TRANSIÇÃO DE LUZ (FADE DIEGÉTICO DURANTE CAMERA ZOOM) -->
    <div class="light-transition-overlay" :class="{ 'is-active': isTransitioning }"></div>

    <!-- CÂMERA: centraliza o palco na tela -->
    <div class="hall-camera">
      <!-- CONTAINER SAFE ZONE 16:9 (WORLD SPACE - PROPORÇÃO TRAVADA 16:9) -->
      <div
        class="safe-zone"
        ref="safeZoneEl"
        :class="{
          'is-camera-zooming': isTransitioning,
          'is-stepping-back': isCityPeek,
        }"
        :style="isTransitioning ? { transformOrigin: zoomTransformOrigin } : undefined"
      >
        <!-- IMAGEM DE FUNDO MASTER (16:9) -->
        <img
          :src="backgroundImageUrl"
          alt="Saguão da Guilda Master Background"
          class="master-bg"
          width="5056"
          height="3392"
          fetchpriority="high"
          decoding="sync"
        />

        <!-- O CHÃO → A CIDADE (/city). Antes do resto: quem está em cima do chão continua clicável -->
        <GuildCityFloor
          :is-transitioning="isTransitioning"
          @peek="(on) => (isCityPeek = on)"
          @update-tooltip="(msg) => (hoverTooltip = msg)"
          @click="handleCityClick"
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
            v-if="gameOn"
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
          <!-- PORTA NO ALTO DA ESCADA → SALÃO DE CRÔNICAS (/chronicles) -->
          <GuildStairDoorPortal
            :is-transitioning="isTransitioning"
            :force-open="isStairDoorHovered"
            @hover="onStairDoorHover"
            @click="handleStairDoorClick"
            @update-tooltip="(msg) => (hoverTooltip = msg)"
          />
          <!-- ESCADA EM CARACOL → SALA DE EVOLUÇÃO (/evolution) -->
          <GuildSpiralStairPortal
            :is-transitioning="isTransitioning"
            :force-open="isSpiralStairLit"
            @hover="onSpiralStairHover"
            @click="handleSpiralStairClick"
            @update-tooltip="(msg) => (hoverTooltip = msg)"
          />
          <!-- PORTA DUPLA DO MEZANINO → CALENDÁRIO: abre com o hover do mezanino e da flâmula -->
          <GuildCalendarDoor :open="isStairsHovered" />
          <GuildNpcLayer @update-tooltip="(msg) => (hoverTooltip = msg)" />
          <!-- MISSÕES DO DIA escritas na folha de pergaminho pintada no balcão -->
          <GuildCounterLedger @update-tooltip="(msg) => (hoverTooltip = msg)" @open="openReception" />
        </GuildSceneSpace>

        <!-- NPCS VIVOS & BALÕES DE FALA -->
        <GuildNpcSpeechBubble v-if="isPresent('dwarf-crate')" />

        <!-- ARCO DA ESQUERDA (MURAL DE MISSÕES) -->
        <GuildArchPortal
          :is-hovered="isLeftArchHovered"
          @click="handleLeftArchClick"
          @hover="onLeftArchHover"
          @leave="onLeftArchLeave"
        />

        <!-- HOTSPOTS DIEGÉTICOS (BIBLIOTECA, ESCADARIA/FLÂMULA, WIDGET DO LIVRO, EASTER EGGS) -->
        <GuildDiegeticHotspots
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
          <div v-if="hoverTooltip && !isLeftArchHovered" class="diegetic-tooltip-container">
            <UiParchmentCard class="tooltip-parchment-box">
              <span class="tooltip-text">{{ hoverTooltip }}</span>
            </UiParchmentCard>
          </div>
        </Transition>
      </div>
    </div>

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

      <!-- MODAL DIEGÉTICO DE METRICAS (GRIMÓRIO DE REGISTRO) -->
      <GuildReceptionDesk />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, onActivated, onDeactivated, nextTick } from 'vue';
import { preloadHallAssets } from '~/features/hall/composables/useHallLife';
import { useRouter } from 'vue-router';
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
import GuildReceptionDesk from '~/features/hall/components/GuildReceptionDesk.vue';
import { useGameOn } from '~/composables/useGameSwitch';
import GuildBackDoorPortal from '~/features/hall/components/GuildBackDoorPortal.vue';
import GuildCityFloor from '~/features/hall/components/GuildCityFloor.vue';
import GuildDayDoorPortal from '~/features/hall/components/GuildDayDoorPortal.vue';
import GuildCalendarDoor from '~/features/hall/components/GuildCalendarDoor.vue';
import GuildSpiralStairPortal from '~/features/hall/components/GuildSpiralStairPortal.vue';
import GuildStairDoorPortal from '~/features/hall/components/GuildStairDoorPortal.vue';

const router = useRouter();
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
/** Com o jogo desligado, a porta da Taverna é só cenário. */
const gameOn = useGameOn();
// Porta do fundo (Taverna): fica acesa durante a transição, como as outras portas
const isBackDoorHovered = ref(false);
// Porta do mezanino (Gabinete do Dia): idem
const isDayDoorHovered = ref(false);
// Porta no alto da escada (Salão de Crônicas): idem
const isStairDoorHovered = ref(false);
// Escada em caracol (Sala de Evolução): idem
const isSpiralStairLit = ref(false);
const hoverTooltip = ref<string | null>(null);
/** Ponteiro no chão do salão: a câmera dá um passo atrás, a caminho da cidade. */
const isCityPeek = ref(false);
const { isReady: bootstrapReady } = useAppBootstrap();
const hallAssetLoading = ref(!bootstrapReady.value);
const hallAssetLoaded = ref(0);
const hallAssetTotal = ref(1);
let stopHallPreload: (() => void) | null = null;

const backgroundImageUrl = '/imagens/Entrada-expandida.webp';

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
  transformOrigin: string,
  destination: string,
  playTransitionSound: () => void,
) {
  if (isNavigating.value) return;
  isNavigating.value = true;
  prefetchSceneRoute(destination);

  try {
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
      isStairDoorHovered.value = false;
      isSpiralStairLit.value = false;
      isCityPeek.value = false;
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
  await navigateThroughPortal('16% 45%', '/tasks', () => {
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
  await navigateThroughPortal('48% 25%', '/calendar', () => {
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
  await navigateThroughPortal('85% 45%', '/projects', () => {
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
  await navigateThroughPortal('56% 23%', '/day', () => {
    playSFX('footsteps-stone');
  });
}

function onStairDoorHover() {
  prefetchSceneRoute('/chronicles');
  if (!isNavigating.value) zoomTransformOrigin.value = '36.5% 24%';
}

/** Porta no alto da escada → Salão de Crônicas. */
async function handleStairDoorClick() {
  if (isNavigating.value) return;

  isStairDoorHovered.value = true;
  await navigateThroughPortal('36.5% 24%', '/chronicles', () => {
    playSFX('footsteps-stone');
  });
}

function onSpiralStairHover() {
  prefetchSceneRoute('/evolution');
  if (!isNavigating.value) zoomTransformOrigin.value = '96% 35%';
}

/** Escada em caracol → Sala de Evolução. */
async function handleSpiralStairClick() {
  if (isNavigating.value) return;

  isSpiralStairLit.value = true;
  await navigateThroughPortal('96% 35%', '/evolution', () => {
    playSFX('footsteps-stone');
  });
}

function onBackDoorHover() {
  prefetchSceneRoute('/shop');
  if (!isNavigating.value) zoomTransformOrigin.value = '46.2% 44%';
}

async function handleCityClick() {
  if (isNavigating.value) return;
  isCityPeek.value = true;
  // sem origem própria: afasta pelo mesmo ponto do passo atrás
  await navigateThroughPortal('', '/city', () => playSFX('footsteps-stone'));
}

/** Porta do fundo do salão central → Taverna da Guilda (a loja de recompensas). */
async function handleBackDoorClick() {
  if (isNavigating.value) return;

  isBackDoorHovered.value = true;
  try {
    await navigateThroughPortal('46.2% 44%', '/shop', () => {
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
  isStairDoorHovered.value = false;
  isSpiralStairLit.value = false;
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

<style scoped src="../styles/hall-page.css"></style>
