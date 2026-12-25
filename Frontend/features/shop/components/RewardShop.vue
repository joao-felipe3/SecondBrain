<!--
  A loja de recompensas no quadro da Taverna: trocar moedas pelo que a pessoa cadastrou. O que não cabe no pergaminho
  vai para outra página, e os botões de virar ficam no pé do quadro. Os passes ocupam uma linha; a lista completa
  abre no lugar das recompensas.
-->
<template>
  <section class="board" aria-label="Quadro de preços da Taverna">
    <div class="shop" :style="rectStyle(SHOP_RECTS.list)">
      <header class="shop-head">
        <h3 ref="heading" tabindex="-1">{{ passesOpen ? 'Passes' : 'Loja da Guilda' }}</h3>
        <button v-if="passesOpen" type="button" class="shop-back" @click="show(false)">
          Voltar à loja
        </button>
        <span v-else class="shop-balance" :aria-label="`Saldo: ${coins} moedas`"
          >{{ coins }} moedas</span
        >
      </header>
      <PassLine v-if="!passesOpen" @open="show(true)" />

      <div ref="frame" class="shop-frame" :style="{ '--page': page }" @focusin="follow" @wheel="roll">
        <div class="shop-pages">
          <PassShelf v-if="passesOpen" class="shop-passes" />
          <p v-else-if="loading && !activeRewards.length" class="shop-empty">Abrindo a loja…</p>
          <p v-else-if="!activeRewards.length" class="shop-empty">
            Nenhuma recompensa no quadro ainda. Que tal uma pausa longa, um doce, um episódio?
          </p>
          <ul v-else class="shop-list">
            <li v-for="reward in activeRewards" :key="reward.id" class="shop-item">
              <strong :title="reward.name">{{ reward.name }}</strong>
              <span class="shop-price">{{ reward.price }}</span>
              <button
                type="button"
                class="shop-buy"
                :disabled="busyId === reward.id || Boolean(purchaseBlocker(reward, coins))"
                :title="purchaseBlocker(reward, coins) ?? `Trocar ${reward.price} moedas`"
                @click="buy(reward.id)"
              >
                {{ purchaseBlocker(reward, coins) ?? 'Resgatar' }}
              </button>
              <small>{{ details(reward) }}</small>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <div class="shop-foot" :style="rectStyle(SHOP_RECTS.foot)">
      <button
        type="button"
        class="board-manage"
        aria-label="Cadastrar recompensas"
        @click="emit('manage')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V19M5 12H19" /></svg>
        {{ count > 1 ? 'Cadastrar' : 'Cadastrar recompensas' }}
      </button>
      <div v-if="count > 1" class="pager" role="group" aria-label="Páginas do quadro">
        <button type="button" aria-label="Página anterior" :disabled="!page" @click="turn(-1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4L7 12L15 20" /></svg>
        </button>
        <span role="status"><i>Página </i>{{ page + 1 }} de {{ count }}</span>
        <button
          type="button"
          aria-label="Próxima página"
          :disabled="page === count - 1"
          @click="turn(1)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4L17 12L9 20" /></svg>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import PassLine from '~/features/shop/components/PassLine.vue';
import PassShelf from '~/features/shop/components/PassShelf.vue';
import { rectStyle } from '~/features/calendar/composables/useCalendarScene';
import { SHOP_RECTS } from '~/features/shop/composables/useShopScene';
import { purchaseBlocker, useRewards, type Reward } from '~/composables/useRewards';
import { useCharacter } from '~/composables/useCharacter';
import { useColumnPages } from '~/composables/ui/useColumnPages';
import { priceInWork } from '~/composables/utils/priceInWork';

const emit = defineEmits<{ manage: [] }>();

const { activeRewards, loading, ensureRewards, redeemReward } = useRewards();
const { snapshot, ensureCharacter } = useCharacter();
const coins = computed(() => snapshot.value?.coins ?? 0);
const busyId = ref<string | null>(null);

const frame = ref<HTMLElement | null>(null);
const heading = ref<HTMLElement | null>(null);
const passesOpen = ref(false);
const { page, count, turn, follow, roll } = useColumnPages(frame);

function show(passes: boolean) {
  passesOpen.value = passes;
  page.value = 0;
  void nextTick(() => heading.value?.focus());
}

/** O que ela é, quanto trabalho custa, o que abre e quanto resta da semana, em uma linha só. */
function details(reward: Reward) {
  const work = priceInWork(reward.price);
  return [
    reward.description,
    work.charAt(0).toUpperCase() + work.slice(1),
    reward.sources?.length ? `abre por ${reward.minutes} min` : '',
    reward.weeklyLimit > 0 ? `${reward.boughtThisWeek} de ${reward.weeklyLimit} nesta semana` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

async function buy(id: string) {
  if (busyId.value) return;
  busyId.value = id;
  try {
    await redeemReward(id);
  } finally {
    busyId.value = null;
  }
}

onMounted(() => {
  void ensureRewards();
  void ensureCharacter();
});
</script>

<style scoped>
/* por cima de tudo o que se mexe na sala, sem tomar o clique do que está em volta */
.board {
  position: absolute;
  inset: 0;
  z-index: 2;
  font-family: 'IM Fell English', Georgia, serif;
  font-size: clamp(12px, 0.8cqw, 24px);
  pointer-events: none;
}

/* escrita a tinta no pergaminho pintado */
.shop,
.shop-foot {
  position: absolute;
  display: flex;
  pointer-events: auto;
}

.shop {
  flex-direction: column;
  gap: 0.25em;
  color: #2b1608;
}

.shop-head {
  display: flex;
  gap: 0.5em;
  align-items: baseline;
  justify-content: space-between;
}

.shop-head h3 {
  margin: 0;
  outline: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.35em;
  line-height: 1.2;
}

.shop-balance,
.shop-price {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 800;
}

.shop-back {
  min-height: 24px;
  padding: 0;
  text-decoration: underline;
  text-underline-offset: 0.15em;
}

/* `clip`, e não `hidden`: nem o foco do teclado desloca o quadro por conta própria */
.shop-frame {
  flex: 1;
  min-height: 0;
  overflow: clip;
}

/* uma coluna por página; a seguinte fica à direita, fora do pergaminho */
.shop-pages {
  height: 100%;
  columns: 1;
  column-gap: 24px;
  column-fill: auto;
  translate: calc(var(--page) * (-100% - 24px));
  transition: translate 0.35s ease;
}

.shop-empty {
  margin: 0;
  font-style: italic;
}

.shop-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.shop-item {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.6em;
  align-items: center;
  margin-bottom: 0.35em;
  padding: 0.1em 0.5em 0.15em;
  border-left: 3px solid rgba(92, 50, 20, 0.6);
  background: rgba(120, 70, 20, 0.08);
  break-inside: avoid;
}

.shop-item strong {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.15;
}

.shop-item small {
  flex-basis: 100%;
  color: #4a2c14;
  font-size: max(11.5px, 0.86em);
  line-height: 1.2;
}

button {
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.shop-buy {
  min-width: 6.4em;
  min-height: max(24px, 1.8em);
  padding: 0 0.7em;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 6px;
  background: linear-gradient(180deg, hsl(40deg 60% 30%), hsl(36deg 62% 22%));
  color: #fff3d6;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.9em;
  font-weight: 700;
}

.shop-buy:disabled {
  background: transparent;
  color: inherit;
  cursor: not-allowed;
  opacity: 0.8;
}

/* os passes, sem a caixa do celular */
.shop-passes {
  display: block;
  padding: 0;
  border: 0;
}

.shop-passes :deep(:is(li, form, p)) {
  margin-bottom: 0.35em;
  break-inside: avoid;
}

.shop-passes :deep(.pass-list) {
  display: block;
}

.shop-passes :deep(:is(.pass-btn, .pass-select)) {
  min-height: max(24px, 1.8em);
  padding: 0 0.7em;
  font-size: 0.9em;
}

.shop-passes :deep(.pass-hint) {
  font-size: max(11.5px, 0.9em);
}

/* o arco do pé do quadro: uma plaquinha pregada e dois botões de latão */
.shop-foot {
  gap: 0.9em;
  align-items: center;
  justify-content: center;
  color: #ffe9bd;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  white-space: nowrap;
}

.shop-foot svg {
  width: 1em;
  fill: none;
  stroke: currentcolor;
  stroke-width: 3.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.board-manage {
  display: flex;
  gap: 0.4em;
  align-items: center;
  min-height: max(24px, 2em);
  padding: 0 0.8em 0 0.6em;
  border: 1px solid #2a0f05;
  border-radius: 5px;
  background: linear-gradient(180deg, #9a5426, #743a18 55%, #5c2b11);
  box-shadow:
    inset 0 1px 0 rgba(255, 206, 140, 0.55),
    inset 0 0 0 1px rgba(255, 190, 110, 0.18),
    0 2px 4px rgba(20, 6, 2, 0.6);
  text-shadow: 0 1px 2px #2a0f05;
}

.board-manage svg {
  color: #ffd27a;
}

.pager {
  display: flex;
  gap: 0.5em;
  align-items: center;
  text-shadow:
    0 1px 3px #2a0f05,
    0 0 2px #2a0f05;
}

.pager i {
  font-style: normal;
}

.pager button {
  display: grid;
  place-items: center;
  width: max(24px, 2em);
  height: max(24px, 2em);
  border: 1px solid #3a1a08;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 28%, #ffe3a1, #d99f45 45%, #98601d 85%);
  box-shadow:
    inset 0 0 0 1px rgba(255, 236, 186, 0.45),
    0 2px 4px rgba(20, 6, 2, 0.6);
  color: #3a1a08;
}

/* sem página daquele lado: o latão apaga, mas continua no lugar */
.pager button:disabled {
  background: radial-gradient(circle at 35% 28%, #8d6a4a, #6b4a30 60%, #4c3120);
  box-shadow: inset 0 0 0 1px rgba(255, 236, 186, 0.12);
  color: #2f170a;
  cursor: default;
}

.shop-foot button:hover:enabled {
  filter: brightness(1.14);
}

.shop-foot button:active:enabled {
  translate: 0 1px;
}

.shop button:focus-visible {
  outline: 2px solid #6a3412;
  outline-offset: -1px;
}

.shop-foot button:focus-visible {
  outline: 2px solid #ffe19a;
  outline-offset: -1px;
}

/* quadro pequeno: cabe uma recompensa por página, sem parti-la em duas */
@container (max-width: 1150px) {
  .shop {
    gap: 1px;
  }

  .shop-head h3 {
    font-size: 1.1em;
    line-height: 1;
  }

  .shop-foot {
    gap: 0.5em;
  }

  /* no arco pequeno, só o número */
  .pager i {
    position: absolute;
    clip-path: inset(50%);
  }

  .shop-item :is(strong, small) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shop-pages {
    transition: none;
  }
}
</style>
