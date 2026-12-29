<!--
  Topo da Taverna no celular: o quadro entre as prateleiras (`tavern-room` em `scripts/phone-art.py`), com as chamas do
  computador sobre as duas tochas pintadas. O nome da sala e as moedas vão no pergaminho, por cima desta cena.
-->
<template>
  <div class="shop-stage" aria-hidden="true">
    <div class="room-stage">
      <img class="room-art" :src="ART_URL" alt="" decoding="async" />
      <div v-for="(f, k) in flames" :key="k" class="flame is-torch" :style="f">
        <div class="flame-glow" />
        <div class="fire-sprite" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { SHOP_FLAMES } from '~/features/shop/composables/useShopScene';

const ART_URL = '/imagens/phone/tavern-room.webp';
/** O recorte, em pixels da arte inteira */
const CUT = { x: 750, y: 324, w: 2292, h: 1167 };
const pct = (v: number) => `${(v * 100).toFixed(3)}%`;

const flames = SHOP_FLAMES.filter((f) => f.x > CUT.x && f.x < CUT.x + CUT.w).map((f, k) => {
  const h = (f.base - f.top) / (90 / 96);
  const w = (h * 64) / 96;
  return {
    left: pct((f.x - w / 2 - CUT.x) / CUT.w),
    top: pct((f.top - CUT.y) / CUT.h),
    width: pct(w / CUT.w),
    '--flame-delay': `${((k * 0.37) % 1.1).toFixed(2)}s`,
  };
});
</script>

<style scoped src="~/assets/css/fire-strip.css"></style>
<style scoped src="~/assets/css/flame-glow.css"></style>
<style scoped src="~/assets/css/scene-flame.css"></style>
<style scoped>
.shop-stage {
  position: absolute;
  inset: 0 0 11px;
  overflow: hidden;
  container-type: size;
  pointer-events: none;
}

/* o palco tem a proporção do recorte e cobre a faixa: as chamas ficam presas à pintura */
.room-stage {
  position: absolute;
  top: 50%;
  left: 50%;
  width: max(100cqw, 196.4cqh);
  aspect-ratio: 2292 / 1167;
  transform: translate(-50%, -50%);
}

.room-art {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
