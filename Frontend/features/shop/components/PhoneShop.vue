<!--
  Taverna no celular: placa metálica de moedas no topo, descanso em carvalho com cantoneiras de latão,
  recompensas em fólios de pergaminho com selo dourado de preço e CTA heráldico.
-->
<template>
  <PhoneRoom title="Taverna" eyebrow="Taverna da Guilda" art="shop" art-pos="center 26%" planks>
    <template #status>
      <span class="shop-coin-hud">
        <PhoneIcon name="coin" :size="14" tone="amber" />
        <span>{{ coins }} {{ coins === 1 ? 'moeda' : 'moedas' }}</span>
      </span>
    </template>

    <PhoneRest />

    <PassShelf class="ph-card shop-passes" />

    <div class="shop-section-row">
      <h2 class="shop-section-title">Quadro de Recompensas</h2>
      <PhoneHallFiligree kind="section-scroll" class="shop-section-scroll" />
      <span class="shop-section-rule" aria-hidden="true" />
    </div>

    <article v-for="reward in activeRewards" :key="reward.id" class="ph-card shop-row">
      <div class="ph-card-text">
        <h3 class="ph-card-title">{{ reward.name }}</h3>
        <p class="ph-card-meta shop-work">{{ priceInWork(reward.price) }}</p>
        <p v-if="details(reward)" class="ph-card-meta">{{ details(reward) }}</p>
      </div>
      <strong class="shop-price">
        <PhoneIcon name="coin" :size="13" tone="amber" />
        <span>{{ reward.price }} {{ reward.price === 1 ? 'moeda' : 'moedas' }}</span>
      </strong>
      <PhoneHeroButton
        v-if="!purchaseBlocker(reward, coins)"
        class="shop-redeem"
        :disabled="busyId === reward.id"
        @click="buy(reward.id)"
      >
        Resgatar
      </PhoneHeroButton>
      <button v-else type="button" class="ph-btn shop-redeem-blocked" disabled>
        {{ purchaseBlocker(reward, coins) }}
      </button>
    </article>

    <p v-if="!activeRewards.length" class="ph-empty shop-empty">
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
        <PhoneIcon name="loot" :size="17" tone="amber" /> Baú de loot
      </button>
    </div>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import PhoneHeroButton from '~/components/phone/PhoneHeroButton.vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import PassShelf from '~/features/shop/components/PassShelf.vue';
import PhoneRest from '~/features/shop/components/PhoneRest.vue';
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
.shop-coin-hud {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border: 1.5px solid #c99748;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(64, 34, 15, 0.88), rgba(26, 13, 6, 0.94));
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 184, 0.28),
    0 3px 10px rgba(0, 0, 0, 0.5);
  color: #ffe8b0;
  font: 700 0.82rem/1 var(--font-guild-body);
  font-variant-numeric: tabular-nums;
  text-shadow: none;
}

.shop-section-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 14px 0 9px;
}

.shop-section-title {
  margin: 0;
  color: #fae6bc;
  font: 400 1.04rem/1.15 var(--font-guild-title);
  letter-spacing: 0.02em;
  text-shadow: 0 2px 4px rgba(10, 4, 1, 0.9);
}

.shop-section-scroll {
  flex: none;
  color: #d8a654;
}

.shop-section-rule {
  flex: 1;
  min-width: 12px;
  height: 1px;
  background: linear-gradient(90deg, rgba(216, 166, 84, 0.56), transparent);
}

.shop-row {
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 13px;
  border: 1.5px solid #9e733e;
  border-radius: 8px;
}

.shop-row::before {
  content: '';
  position: absolute;
  inset: 3.5px;
  border: 1px solid rgba(146, 104, 48, 0.24);
  border-radius: 5px;
  pointer-events: none;
}

.shop-passes {
  display: grid;
  align-items: stretch;
  border: 1.5px solid #9e733e;
  border-radius: 8px;
}

.shop-price {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border: 1.5px solid #c9964c;
  border-radius: 999px;
  background: linear-gradient(180deg, #523018 0%, #2b170b 100%);
  box-shadow: inset 0 1px 0 rgba(255, 232, 184, 0.24);
  color: #ffe29e;
  font: 700 0.82rem/1 var(--font-guild-body);
  font-variant-numeric: tabular-nums;
}

.shop-work::first-letter {
  text-transform: uppercase;
}

.shop-redeem {
  max-width: none;
  margin-top: 2px;
}

.shop-redeem-blocked {
  min-height: 44px;
  margin-top: 2px;
  border: 1.5px solid rgba(138, 96, 46, 0.52);
  background: rgba(84, 52, 24, 0.28);
  box-shadow: none;
  color: #5b3d22;
  text-shadow: none;
}

.shop-empty {
  padding: 16px 14px;
  border: 1px solid rgba(201, 151, 72, 0.4);
  border-radius: 8px;
  background:
    linear-gradient(180deg, rgba(58, 30, 13, 0.62), rgba(28, 14, 6, 0.78)),
    url(/imagens/phone/plank.webp) center / 280px auto;
  color: #e8cfa4;
  font-size: 0.9rem;
  text-align: center;
}

.shop-links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.shop-link {
  position: relative;
  min-height: 46px;
  padding: 8px 10px;
  font-size: 0.84rem;
}

.shop-link::after {
  content: '';
  position: absolute;
  inset: 2.5px;
  border: 1px solid rgba(232, 188, 108, 0.3);
  border-radius: 5px;
  pointer-events: none;
}
</style>
