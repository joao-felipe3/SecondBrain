<!--
  Taverna no celular: o quadro da sala no topo, com o nome e as moedas no pergaminho, o descanso ao pé da lareira e o
  cardápio de recompensas, uma por linha.
-->
<template>
  <PhoneRoom title="Taverna" art="tavern-room" class="tavern-room" planks>
    <template #ambient><PhoneShopStage /></template>
    <template #status>
      <span class="shop-coin-hud">
        <i aria-hidden="true" />{{ coins }} {{ coins === 1 ? 'moeda' : 'moedas' }}
      </span>
    </template>

    <PhoneRest />

    <PassShelf class="shop-passes" />

    <h2 class="shop-sign">
      <svg v-for="side in 2" :key="side" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 7h11v13H5zM16 10h3v6h-3M7 4c0 1 1 1 1 2M12 4c0 1 1 1 1 2" />
      </svg>
      Cardápio
    </h2>

    <div class="shop-menu">
      <PhoneRewardRow
        v-for="(reward, i) in activeRewards"
        :key="reward.id"
        :reward="reward"
        :coins="coins"
        :position="i"
        :busy="busyId === reward.id"
        @buy="buy(reward.id)"
      />
    </div>

    <p v-if="!activeRewards.length" class="shop-empty">
      {{
        loading
          ? 'Abrindo a loja…'
          : 'Nenhuma recompensa no quadro ainda. Que tal uma pausa longa, um doce, um episódio?'
      }}
    </p>

    <div class="shop-links">
      <button type="button" class="shop-link" aria-label="Cadastrar recompensas" @click="emit('manage')">
        <span class="medal" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
        </span>
        Recompensa
      </button>
      <button type="button" class="shop-link" @click="emit('loot')">
        <span class="medal" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M4 10h16v9H4zM4 10c0-7 16-7 16 0M11 10v4h2v-4" /></svg>
        </span>
        Baú de loot
      </button>
    </div>

    <div class="shop-counter" aria-hidden="true" />
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import PassShelf from '~/features/shop/components/PassShelf.vue';
import PhoneRest from '~/features/shop/components/PhoneRest.vue';
import PhoneRewardRow from '~/features/shop/components/PhoneRewardRow.vue';
import PhoneShopStage from '~/features/shop/components/PhoneShopStage.vue';
import { useCharacter } from '~/composables/useCharacter';
import { useRewards } from '~/composables/useRewards';

const emit = defineEmits<{ manage: []; loot: [] }>();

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

<style scoped src="./PhoneShop.css"></style>
