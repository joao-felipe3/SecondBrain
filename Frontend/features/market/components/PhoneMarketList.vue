<!--
  A lista de compras no celular, para usar em pé no mercado: um toque na caixa põe no carrinho, um toque no nome abre os
  detalhes. O que foi marcado espera um pouco no lugar e depois vai para o carrinho, e a lista encurta.
-->
<template>
  <PhoneAcademyPage
    title="Lista de compras"
    :sub="items.length ? `${taken.length} de ${items.length} no carrinho` : 'Nada na lista'"
    art="market-list"
    back-label="Voltar ao Mercado"
    @close="$emit('close')"
  >
    <template #top><PhoneMarketWeek :market="market" :marks="marks" /></template>

    <p v-if="!shopping && loading" class="lf-text">Buscando a lista…</p>
    <div v-else-if="!items.length" class="lf-blank">
      <PhoneMarketMedal name="basket" />
      <p>
        <strong>Nada na lista</strong>
        Ela soma os ingredientes das receitas do cardápio. Você também pode pôr itens à mão.
      </p>
      <button type="button" class="lf-plain" :disabled="busy" @click="enqueue(regenerateShopping)">
        Montar pelo cardápio
      </button>
    </div>
    <div v-else-if="!groups.length" class="lf-blank">
      <PhoneMarketMedal name="basket" />
      <p><strong>Tudo no carrinho</strong>Boas compras! Não falta nada desta semana.</p>
    </div>
    <template v-else>
      <section v-for="group in groups" :key="group.id" class="mk-group" :data-aisle="group.id">
        <h3 class="lf-heading">
          {{ group.label }} <small>{{ group.missing || '✓' }}</small>
        </h3>
        <ul class="mk-rows">
          <li v-for="item in group.items" :key="item.id">
            <PhoneMarketCheck :on="item.checked" :label="item.name" @toggle="check(item.id, $event)" />
            <button
              type="button"
              class="mk-line"
              :class="{ 'is-done': item.checked }"
              :aria-label="`Detalhes de ${item.name}, ${amountText(item.quantity, item.unit)}`"
              @click="openId = item.id"
            >
              <span>
                <strong>{{ item.name }}</strong>
                <small v-if="itemLine(item)">{{ itemLine(item) }}</small>
              </span>
              <em>{{ amountText(item.quantity, item.unit) }}</em>
            </button>
          </li>
        </ul>
      </section>
    </template>

    <template #foot>
      <button v-if="taken.length" type="button" class="in-cart" @click="sheet = 'cart'">
        <i aria-hidden="true">✓</i> {{ taken.length }} no carrinho <span aria-hidden="true">›</span>
      </button>
      <div class="lf-row">
        <button type="button" class="lf-go" @click="sheet = 'new'">+ Item</button>
        <button type="button" class="lf-plain" @click="sheet = 'options'">Opções</button>
      </div>
    </template>

    <PhoneMarketItem v-if="open" :item="open" :market="market" :marks="marks" @close="openId = ''" />
    <PhoneMarketNew v-else-if="sheet === 'new'" :market="market" :marks="marks" @close="sheet = ''" />
    <PhoneMarketOptions
      v-else-if="sheet === 'options'"
      :market="market"
      :marks="marks"
      @close="sheet = ''"
    />
    <PhoneAcademyBottom v-else-if="sheet === 'cart'" title="No carrinho" @close="sheet = ''">
      <p class="lf-small">Tire o visto para o item voltar à lista.</p>
      <ul v-if="taken.length" class="mk-rows">
        <li v-for="item in taken" :key="item.id">
          <PhoneMarketCheck :on="item.checked" :label="item.name" @toggle="check(item.id, $event)" />
          <div class="mk-line">
            <span>
              <strong>{{ item.name }}</strong>
              <small v-if="item.addedToPantry">guardado na despensa</small>
            </span>
            <em>{{ amountText(item.quantity, item.unit) }}</em>
          </div>
        </li>
      </ul>
      <p v-else class="lf-text">O carrinho está vazio.</p>
    </PhoneAcademyBottom>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import type { GroceryAisle } from '~/features/home/kitchen.types';
import type { useMarketMarks } from '../composables/useMarketMarks';
import type { useMarketPrep } from '../composables/useMarketPrep';
import { amountText, itemLine, listGroups } from '../phoneMarket';
import PhoneMarketCheck from './PhoneMarketCheck.vue';
import PhoneMarketItem from './PhoneMarketItem.vue';
import PhoneMarketMedal from './PhoneMarketMedal.vue';
import PhoneMarketNew from './PhoneMarketNew.vue';
import PhoneMarketOptions from './PhoneMarketOptions.vue';
import PhoneMarketWeek from './PhoneMarketWeek.vue';
import './PhoneMarket.css';

const props = defineProps<{
  market: ReturnType<typeof useMarketPrep>;
  marks: ReturnType<typeof useMarketMarks>;
  /** o caixote tocado na barraca */
  aisle?: GroceryAisle;
}>();
defineEmits<{ close: [] }>();
const { shopping, loading, busy, regenerateShopping } = props.market;
const { items, lingering, check, enqueue } = props.marks;

const taken = computed(() => items.value.filter((item) => item.checked));
const groups = computed(() => listGroups(items.value, lingering.value));
const openId = ref('');
const open = computed(() => items.value.find((item) => item.id === openId.value));
const sheet = ref<'' | 'new' | 'options' | 'cart'>('');

onMounted(() => {
  if (props.aisle) document.querySelector(`[data-aisle='${props.aisle}']`)?.scrollIntoView?.();
});
</script>

<style scoped>
.in-cart {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  border: 1.25px dashed #a67e48;
  border-radius: 10px;
  color: #6b3a12;
  font: 600 0.82rem var(--font-guild-body);
}

.in-cart i {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: #3f7f4c;
  color: #fff6dc;
  font-size: 0.75rem;
  font-style: normal;
}

.lf-blank .lf-plain {
  padding: 0 20px;
}
</style>
