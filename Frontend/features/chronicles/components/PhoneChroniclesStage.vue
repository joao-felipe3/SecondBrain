<!--
  O topo vivo do Salão de Crônicas no celular: a parede com os papéis (`scripts/phone_chronicles.py`), o fogo das
  tochas e, com o jogo ligado, o Bardo e o Mestre. A `.scene` é a sala inteira de 2560×1440 posta atrás do recorte,
  então as peças do computador caem no lugar sem conta própria.
-->
<template>
  <div class="chron-stage" aria-hidden="true">
    <div class="room-stage">
      <img class="room-art" :src="ART_URL" alt="" decoding="async" />
      <div class="scene">
        <ChroniclesFlames />
        <ChroniclesLife v-if="game" :mouth="mouth" :singing="singing" silent />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import ChroniclesFlames from '~/features/chronicles/components/ChroniclesFlames.vue';
import ChroniclesLife from '~/features/chronicles/components/ChroniclesLife.vue';

defineProps<{ game: boolean; mouth?: number; singing?: boolean }>();

const ART_URL = '/imagens/phone/chronicles-room.webp';
</script>

<style scoped>
.chron-stage {
  position: absolute;
  inset: 0 0 11px;
  overflow: hidden;
  container-type: size;
  pointer-events: none;
}

/* o palco tem a proporção do recorte e cobre a faixa do topo */
.room-stage {
  position: absolute;
  top: 0;
  left: 50%;
  width: max(100cqw, 158cqh);
  aspect-ratio: 1920 / 1215;
  transform: translateX(-50%);
}

.room-art {
  display: block;
  width: 100%;
  height: 100%;
}

/* o recorte começa em (380, 205) da sala e mede 1920×1215 */
.scene {
  position: absolute;
  top: -16.872%;
  left: -19.792%;
  width: 133.333%;
  height: 118.519%;
}
</style>
