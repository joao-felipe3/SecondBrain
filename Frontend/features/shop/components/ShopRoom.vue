<template>
  <div class="shop-viewport">
    <!-- Desktop e tablet deitado: a Taverna pintada, com a loja escrita no quadro de preços -->
    <div v-if="layoutMode === 'scene'" class="stage">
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

    <!-- Celular e telas estreitas: o quadro de preços num cartão de pergaminho -->
    <div v-else-if="layoutMode === 'mobile'" class="mobile-card">
      <header class="mobile-head">
        <button type="button" class="mobile-back" @click="goBack">‹ Saguão</button>
        <h1>Taverna da Guilda</h1>
      </header>
      <RewardShop />
      <button type="button" class="board-manage" @click="manageOpen = true">
        Cadastrar recompensas
      </button>
      <button type="button" class="mobile-loot" @click="lootOpen = true">🗝️ Baú de loot</button>
    </div>

    <RewardsManager v-model="manageOpen" />
    <LootLibrary v-model="lootOpen" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useUiGuildStore } from '~/stores/uiGuild';
import RewardShop from '~/features/shop/components/RewardShop.vue';
import RewardsManager from '~/features/shop/components/RewardsManager.vue';
import LootLibrary from '~/features/loot/components/LootLibrary.vue';
import ShopAmbient from '~/features/shop/components/ShopAmbient.vue';
import ShopParticles from '~/features/shop/components/ShopParticles.vue';
import ShopProps from '~/features/shop/components/ShopProps.vue';
import ShopChests from '~/features/shop/components/ShopChests.vue';
import { rectStyle } from '~/features/calendar/composables/useCalendarScene';
import { SHOP_BG_URL, SHOP_RECTS, isCompactShop } from '~/features/shop/composables/useShopScene';

const router = useRouter();
const uiGuild = useUiGuildStore();
const manageOpen = ref(false);
/** Biblioteca de loot: mora nos baús da Taverna (e num botão no celular) */
const lootOpen = ref(false);

/** Só decidido no cliente (null no servidor), para o HTML do servidor não divergir do da hidratação. */
const layoutMode = ref<'scene' | 'mobile' | null>(null);
function checkLayout() {
  layoutMode.value = isCompactShop(window.innerWidth, window.innerHeight) ? 'mobile' : 'scene';
}

function goBack() {
  void router.push('/');
}

onMounted(() => {
  uiGuild.setActiveRoom('shop');
  checkLayout();
  window.addEventListener('resize', checkLayout);
});
onBeforeUnmount(() => window.removeEventListener('resize', checkLayout));

defineExpose({ layoutMode, manageOpen, lootOpen });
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

/* ---------- celular ---------- */
.mobile-card {
  position: absolute;
  inset: 12px;
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  overflow-y: auto;
  padding: 1rem 1rem 6rem;
  border-radius: 8px;
  color: #2b1608;
  background: radial-gradient(ellipse at 50% 30%, #f4e4bc 0%, #d8bc82 100%);
  font-family: 'IM Fell English', Georgia, serif;
}

.mobile-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.mobile-head h1 {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.3rem;
}

.mobile-loot {
  align-self: flex-start;
  min-height: 2.6rem;
  padding: 0 1rem;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 6px;
  background: rgba(120, 70, 20, 0.12);
  color: inherit;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.mobile-back {
  min-height: 2.4rem;
  padding: 0 0.7rem;
  border: 1px solid rgba(60, 30, 10, 0.5);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
</style>
