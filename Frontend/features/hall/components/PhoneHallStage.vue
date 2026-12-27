<!--
  Recorte ao vivo do mesmo palco animado do Saguão web (Entrada-expandida.webp, tochas e lareira em
  flipbook de 16 quadros, poeira dourada/fagulhas e NPCs/marionetes como Mestra Agda e o gato Brasa).
  Mantém o áudio ambiente desligado no celular porque o cabeçalho mobile não tem botão de mudo.
-->
<template>
  <div class="hall-live-clip" aria-hidden="true">
    <div class="hall-live-stage">
      <img
        :src="backgroundImageUrl"
        alt=""
        class="master-bg"
        width="5056"
        height="3392"
        fetchpriority="high"
        decoding="sync"
        draggable="false"
      />

      <GuildParticlesCanvas />
      <GuildVfxLayer />

      <div class="live-scene-space" :style="fgStyle">
        <GuildNpcLayer layer="foreground" :arm-audio="false" />
      </div>

      <GuildVfxLayer part="hearth-glow" />

      <div class="live-scene-space" :style="baseStyle">
        <GuildNpcLayer :arm-audio="false" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import GuildNpcLayer from '~/features/hall/components/GuildNpcLayer.vue';
import GuildParticlesCanvas from '~/features/hall/components/GuildParticlesCanvas.vue';
import GuildVfxLayer from '~/features/hall/components/GuildVfxLayer.vue';
import { HALL_STAGE_MODES, sceneSpaceStyle } from '~/composables/scene/useSceneSpace';

const backgroundImageUrl = '/imagens/Entrada-expandida.webp';
const desktopSpace = sceneSpaceStyle(HALL_STAGE_MODES.desktop);
const baseStyle = computed(() => ({ zIndex: '2', ...desktopSpace }));
const fgStyle = computed(() => ({ zIndex: '5', ...desktopSpace }));
</script>

<style scoped>
.hall-live-clip {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  container-type: size;
  pointer-events: none;
  background: #2a190e;
  filter: brightness(1.08) saturate(1.1) contrast(1.03);
}

/* Janela 16:9 travada ao centro (0.5975, 0.48): mantém escala exata tanto em 50dvh quanto expandida */
.hall-live-stage {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 266.67%;
  width: max(266.67cqw, calc(106cqh * 16 / 9));
  aspect-ratio: 16 / 9;
  transform: translate(-59.75%, -48%);
  pointer-events: none;
}

/* Mesmas transformações do .master-bg em hall-page.css (espelha HALL_STAGE_MODES.desktop) */
.master-bg {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 59.5% 66%;
  transform: scale(1.7);
  transform-origin: 59.5% 66%;
  pointer-events: none;
  user-select: none;
}

.live-scene-space {
  position: absolute;
  pointer-events: none;
}

.hall-live-clip :deep(.hall-vignette-hit) {
  display: none;
}

.hall-live-clip :deep(.hall-vignette) {
  pointer-events: none;
}
</style>
