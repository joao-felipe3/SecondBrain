<template>
  <!-- Loja de recompensas (item 7): trocar moedas pelo que você cadastrou. Mora no quadro de preços da Taverna da
       Guilda (/shop), atrás da porta do fundo do saguão. -->
  <section class="shop" aria-label="Loja de recompensas">
    <header class="shop-head">
      <h3>Loja da Guilda</h3>
      <span class="shop-balance" :aria-label="`Saldo: ${coins} moedas`">{{ coins }} moedas</span>
    </header>

    <PassShelf />

    <p v-if="loading && !activeRewards.length" class="shop-empty">Abrindo a loja…</p>
    <p v-else-if="!activeRewards.length" class="shop-empty">
      Nenhuma recompensa no quadro ainda. Que tal uma pausa longa, um doce, um episódio?
    </p>
    <ul v-else class="shop-list">
      <li v-for="reward in activeRewards" :key="reward.id" class="shop-item">
        <div class="shop-info">
          <strong>{{ reward.name }}</strong>
          <span v-if="reward.description">{{ reward.description }}</span>
          <small class="shop-work">{{ priceInWork(reward.price) }}</small>
          <small v-if="reward.sources?.length">Abre por {{ reward.minutes }} min</small>
          <small v-if="reward.weeklyLimit > 0">
            {{ reward.boughtThisWeek }}/{{ reward.weeklyLimit }} nesta semana
          </small>
        </div>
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
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import PassShelf from '~/features/shop/components/PassShelf.vue';
import { purchaseBlocker, useRewards } from '~/composables/useRewards';
import { useCharacter } from '~/composables/useCharacter';
import { priceInWork } from '~/composables/utils/priceInWork';

const { activeRewards, loading, ensureRewards, redeemReward } = useRewards();
const { snapshot, ensureCharacter } = useCharacter();
const coins = computed(() => snapshot.value?.coins ?? 0);
const busyId = ref<string | null>(null);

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
.shop {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.shop-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}

.shop-head h3 {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
}

.shop-balance,
.shop-price {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 800;
}

.shop-empty {
  margin: 0.5rem 0;
  font-style: italic;
}

.shop-list {
  display: grid;
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.shop-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  padding: 0.6rem 0.7rem;
  border-left: 3px solid rgba(160, 110, 30, 0.55);
  background: rgba(160, 110, 30, 0.08);
}

.shop-info {
  display: flex;
  flex: 1 1 12rem;
  flex-direction: column;
}

.shop-info span,
.shop-info small {
  opacity: 0.8;
}

.shop-work::first-letter {
  text-transform: uppercase;
}

.shop-buy {
  min-height: 2.2rem;
  min-width: 7.5rem;
  padding: 0.35rem 0.9rem;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 6px;
  color: #fff3d6;
  background: linear-gradient(180deg, hsl(40, 60%, 36%), hsl(36, 62%, 26%));
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
  cursor: pointer;
}

.shop-buy:disabled {
  cursor: not-allowed;
  color: inherit;
  background: transparent;
  opacity: 0.75;
}
</style>
