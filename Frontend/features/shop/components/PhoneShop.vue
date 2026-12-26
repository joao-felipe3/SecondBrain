<!--
  Taverna no celular: as moedas ao lado do título e uma recompensa por cartão, com o botão de trocar embaixo do nome.
  No computador a loja é escrita no quadro de preços da cena (`RewardShop` em `ShopRoom`).
-->
<template>
  <PhoneRoom title="Taverna" art="shop" planks>
    <template #status>{{ coins }} {{ coins === 1 ? 'moeda' : 'moedas' }}</template>

    <PhoneRest />

    <PassShelf class="ph-card shop-passes" />

    <article v-for="reward in activeRewards" :key="reward.id" class="ph-card shop-row">
      <div class="ph-card-text">
        <h2 class="ph-card-title">{{ reward.name }}</h2>
        <p class="ph-card-meta shop-work">{{ priceInWork(reward.price) }}</p>
        <p v-if="details(reward)" class="ph-card-meta">{{ details(reward) }}</p>
      </div>
      <strong class="shop-price"
        >{{ reward.price }} {{ reward.price === 1 ? 'moeda' : 'moedas' }}</strong
      >
      <button
        type="button"
        class="ph-btn"
        :disabled="busyId === reward.id || Boolean(purchaseBlocker(reward, coins))"
        @click="buy(reward.id)"
      >
        {{ purchaseBlocker(reward, coins) ?? 'Resgatar' }}
      </button>
    </article>

    <p v-if="!activeRewards.length" class="ph-empty">
      {{
        loading
          ? 'Abrindo a loja…'
          : 'Nenhuma recompensa no quadro ainda. Que tal uma pausa longa, um doce, um episódio?'
      }}
    </p>

    <div class="shop-links">
      <button type="button" class="ph-btn is-wood shop-link" @click="emit('manage')">
        Cadastrar recompensas
      </button>
      <button type="button" class="ph-btn is-wood shop-link" @click="emit('loot')">
        <PhoneIcon name="loot" :size="18" /> Baú de loot
      </button>
    </div>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import PhoneRest from '~/features/shop/components/PhoneRest.vue';
import PassShelf from '~/features/shop/components/PassShelf.vue';
import { useCharacter } from '~/composables/useCharacter';
import { purchaseBlocker, useRewards, type Reward } from '~/composables/useRewards';
import { priceInWork } from '~/composables/utils/priceInWork';

const emit = defineEmits<{ manage: []; loot: [] }>();

const { activeRewards, loading, ensureRewards, redeemReward } = useRewards();
const { snapshot, ensureCharacter } = useCharacter();
const coins = computed(() => snapshot.value?.coins ?? 0);
const busyId = ref<string | null>(null);

function details(reward: Reward) {
  const week =
    reward.weeklyLimit > 0 ? `${reward.boughtThisWeek} de ${reward.weeklyLimit} nesta semana` : '';
  const opens = reward.sources?.length ? `Abre no computador por ${reward.minutes} min` : '';
  return [reward.description, opens, week].filter(Boolean).join(' · ');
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
.shop-row {
  flex-wrap: wrap;
}

.shop-passes {
  display: grid;
  align-items: stretch;
}

.shop-price {
  flex: none;
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border: 1px solid #c9964c;
  border-radius: 999px;
  background: linear-gradient(180deg, #4b2d17, #2b180c);
  color: #ffe29e;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}

.shop-work::first-letter {
  text-transform: uppercase;
}

.shop-links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
}
</style>
