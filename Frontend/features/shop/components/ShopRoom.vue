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

      <section
        class="board"
        :style="rectStyle(SHOP_RECTS.list)"
        aria-label="Quadro de preços da Taverna"
      >
        <RewardShop />
        <button type="button" class="board-manage" @click="manageOpen = true">
          Cadastrar recompensas
        </button>
      </section>
    </div>

    <RewardsManager v-model="manageOpen" />
    <LootLibrary v-model="lootOpen" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useUiGuildStore } from '~/stores/uiGuild';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import PhoneShop from '~/features/shop/components/PhoneShop.vue';
import RewardShop from '~/features/shop/components/RewardShop.vue';
import RewardsManager from '~/features/shop/components/RewardsManager.vue';
import LootLibrary from '~/features/loot/components/LootLibrary.vue';
import ShopAmbient from '~/features/shop/components/ShopAmbient.vue';
import ShopParticles from '~/features/shop/components/ShopParticles.vue';
import ShopProps from '~/features/shop/components/ShopProps.vue';
import ShopChests from '~/features/shop/components/ShopChests.vue';
import { rectStyle } from '~/features/calendar/composables/useCalendarScene';
import { SHOP_BG_URL, SHOP_RECTS } from '~/features/shop/composables/useShopScene';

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
  --stage-w: max(100vw, calc(100dvh * 3840 / 2143));
  --stage-h: calc(var(--stage-w) * 2143 / 3840);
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

/* a loja escrita a tinta no pergaminho pintado: letra proporcional ao palco, rolagem se a lista crescer */
.board {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 0.4cqw;
  overflow-y: auto;
  padding: 0.2cqw 0.3cqw;
  color: #2b1608;
  font-family: 'IM Fell English', Georgia, serif;
  font-size: clamp(12px, 0.8cqw, 24px);
  scrollbar-width: thin;
  scrollbar-color: rgba(92, 50, 20, 0.5) transparent;
  /* a lista some suave na borda de baixo do pergaminho quando há mais itens para rolar */
  mask-image: linear-gradient(180deg, #000 86%, transparent 100%);
  padding-bottom: 1.2em;
}

.board :deep(.shop-head h3) {
  font-size: 1.35em;
}

.board :deep(.shop-item) {
  padding: 0.35em 0.5em;
  border-left-color: rgba(92, 50, 20, 0.6);
  background: rgba(120, 70, 20, 0.08);
}

.board :deep(.shop-buy) {
  min-height: 2em;
  min-width: 7em;
  font-size: 0.9em;
}

.board-manage {
  align-self: flex-end;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.9em;
  text-decoration: underline;
  cursor: pointer;
}

/* o quadro de preços fica por cima de tudo o que se mexe na sala */
.board {
  z-index: 2;
}
</style>
