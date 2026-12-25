<template>
  <div class="shop-viewport">
    <PhoneShop v-if="isPhone" @manage="manageOpen = true" @loot="lootOpen = true" />
    <!-- No computador: a Taverna pintada, com a loja escrita no quadro de preços -->
    <div v-else class="stage">
      <img class="bg" :src="SHOP_BG_URL" alt="Taverna da Guilda" decoding="async" draggable="false" />
      <!-- a sala viva: luz e fogo, poeira e fagulhas, objetos do balcão e os baús de loot -->
      <ShopAmbient />
      <ShopParticles />
      <ShopProps />
      <ShopChests :library-open="lootOpen" @open-library="lootOpen = true" />

      <RewardShop @manage="manageOpen = true" />
    </div>

    <RestEasel v-if="!isPhone" />

    <RewardsManager v-model="manageOpen" />
    <LootLibrary v-model="lootOpen" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useUiGuildStore } from '~/stores/uiGuild';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import PhoneShop from '~/features/shop/components/PhoneShop.vue';
import RestEasel from '~/features/shop/components/RestEasel.vue';
import RewardShop from '~/features/shop/components/RewardShop.vue';
import RewardsManager from '~/features/shop/components/RewardsManager.vue';
import LootLibrary from '~/features/loot/components/LootLibrary.vue';
import ShopAmbient from '~/features/shop/components/ShopAmbient.vue';
import ShopParticles from '~/features/shop/components/ShopParticles.vue';
import ShopProps from '~/features/shop/components/ShopProps.vue';
import ShopChests from '~/features/shop/components/ShopChests.vue';
import { SHOP_BG_URL } from '~/features/shop/composables/useShopScene';

const uiGuild = useUiGuildStore();
const { isPhone } = usePhoneLayout();
const manageOpen = ref(false);
/** Biblioteca de loot: mora nos baús da Taverna (e numa linha no celular) */
const lootOpen = ref(false);

onMounted(() => uiGuild.setActiveRoom('shop'));

defineExpose({ manageOpen, lootOpen });
</script>

<style scoped>
.shop-viewport {
  --stage-w: max(100vw, calc(100dvh * 3840 / 2143));
  --stage-h: calc(var(--stage-w) * 2143 / 3840);
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #0d0806;
  color: #f3dcaa;
}

/*
 * Palco com a proporção da arte, ampliado até cobrir a tela (como a Sala de Campanhas). Em janelas mais largas
 * que a arte sobra altura; o corte cai mais embaixo (no tapete) do que em cima, onde ficam os estandartes.
 */
.stage {
  position: absolute;
  left: calc((100vw - var(--stage-w)) / 2);
  top: calc((100dvh - var(--stage-h)) * 0.25);
  width: var(--stage-w);
  height: var(--stage-h);
  container-type: size;
}

.bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
  user-select: none;
}
</style>
