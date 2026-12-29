<!--
  Uma recompensa no cardápio do celular, em uma linha: a vinheta, o nome com o que custa em trabalho e, à direita, o
  preço no botão. A descrição abre ao tocar no nome, para a lista caber na tela.
-->
<template>
  <article class="shop-row" :class="{ 'is-locked': !!blocker }">
    <span class="art" aria-hidden="true">
      <img :src="vignette(reward.name, position)" alt="" />
      <svg v-if="blocker" class="lock" viewBox="0 0 24 24">
        <path d="M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3" />
      </svg>
    </span>

    <component
      :is="details ? 'button' : 'div'"
      :type="details ? 'button' : undefined"
      class="text"
      :aria-expanded="details ? open : undefined"
      @click="open = !open"
    >
      <span class="name">{{ reward.name }}</span>
      <span v-if="pips" class="pips" aria-hidden="true">
        <i v-for="n in reward.weeklyLimit" :key="n" :class="{ on: n <= reward.boughtThisWeek }" />
      </span>
      <span v-if="week" :class="pips ? 'sr-only' : 'week'">{{ week }}</span>
      <span class="work">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9" />
        </svg>
        {{ work }}
      </span>
      <span v-if="details && open" class="details">{{ details }}</span>
    </component>

    <button v-if="!blocker" type="button" class="ph-btn buy verb" :disabled="busy" @click="emit('buy')">
      <span class="price">
        <i aria-hidden="true" />{{ reward.price }}
        <span class="sr-only">{{ reward.price === 1 ? 'moeda' : 'moedas' }}</span>
      </span>
      Resgatar
    </button>
    <div v-else class="buy locked">
      <span class="price">
        <i aria-hidden="true" />{{ reward.price }}
        <span class="sr-only">{{ reward.price === 1 ? 'moeda' : 'moedas' }}</span>
      </span>
      <meter v-if="short" :value="coins" min="0" :max="reward.price" aria-hidden="true" />
      <button type="button" class="ph-btn why" disabled>{{ blocker }}</button>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { purchaseBlocker, type Reward } from '~/composables/useRewards';
import { priceInWork } from '~/composables/utils/priceInWork';
import { vignette } from '~/features/shop/utils/vignette';

const props = defineProps<{ reward: Reward; coins: number; position: number; busy?: boolean }>();
const emit = defineEmits<{ buy: [] }>();

/** Mais losangos do que isto não se contam de olho: vira frase. */
const MAX_PIPS = 7;

const open = ref(false);
const blocker = computed(() => purchaseBlocker(props.reward, props.coins));
/** Só falta juntar moedas: dá para mostrar o quanto já foi. */
const short = computed(() => blocker.value !== null && /^Falta/.test(blocker.value));
const week = computed(() =>
  props.reward.weeklyLimit > 0
    ? `${props.reward.boughtThisWeek} de ${props.reward.weeklyLimit} nesta semana`
    : '',
);
const pips = computed(() => props.reward.weeklyLimit > 0 && props.reward.weeklyLimit <= MAX_PIPS);
/** "cerca de 1 tarefa média e 1 foco" vira "1 tarefa · 1 foco"; o que abre no computador vem junto. */
const work = computed(() => {
  const short = priceInWork(props.reward.price)
    .replace('cerca de ', '')
    .replace(/ médias?/, '')
    .replace(' e ', ' · ');
  return props.reward.sources?.length ? `${short} · ${props.reward.minutes} min no PC` : short;
});
const details = computed(() =>
  [
    props.reward.description,
    props.reward.sources?.length ? `Abre no computador por ${props.reward.minutes} min` : '',
  ]
    .filter(Boolean)
    .join(' · '),
);
</script>

<style scoped>
.shop-row {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) 80px;
  align-items: center;
  gap: 10px;
  min-height: 80px;
  padding: 8px 9px;
  border: 1px solid #a98248;
  border-radius: 14px;
  background:
    linear-gradient(rgba(255, 246, 224, 0.13), rgba(122, 74, 24, 0.09)),
    url(/imagens/phone/cotton.webp) 0 0 / 420px;
  box-shadow:
    inset 0 0 0 3px #f3e3c0,
    inset 0 0 0 4px rgba(184, 146, 90, 0.53),
    0 6px 14px rgba(0, 0, 0, 0.5);
  color: #2c1b0d;
}

/* a vinheta numa janela em arco, com o fecho de latão no alto */
.art {
  position: relative;
  width: 64px;
  height: 64px;
}

.art img {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border: 2px solid #8a5a18;
  border-radius: 32px 32px 7px 7px;
  box-shadow:
    0 0 0 2px #f3e3c0,
    0 0 0 3px #a98248,
    0 3px 6px rgba(0, 0, 0, 0.4);
}

.art::after {
  content: '';
  position: absolute;
  top: -5px;
  left: 50%;
  width: 8px;
  height: 8px;
  background: radial-gradient(circle at 35% 30%, #ffe7ad, #9a6a24 60%, #4a2c0c);
  rotate: 45deg;
  translate: -50%;
}

.is-locked .art img {
  filter: grayscale(0.75) brightness(0.8);
}

.lock {
  position: absolute;
  top: 22px;
  left: 50%;
  box-sizing: content-box;
  width: 15px;
  height: 15px;
  padding: 6px;
  border: 1.5px solid #c99748;
  border-radius: 50%;
  background: rgba(42, 20, 7, 0.87);
  fill: none;
  stroke: #f4d58c;
  stroke-width: 2;
  translate: -50%;
}

.text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 4px;
  min-width: 0;
  min-height: 64px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
}

.name {
  font-size: 0.86rem;
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.pips {
  display: flex;
  gap: 6px;
  padding-left: 2px;
}

.pips i {
  width: 7px;
  height: 7px;
  border: 1.3px solid #9a6a24;
  background: #fff6dc;
  rotate: 45deg;
}

.pips i.on {
  border-color: #8b2e1f;
  background: #8b2e1f;
}

.week,
.work,
.details {
  color: #6b4f30;
  font-size: 0.68rem;
  line-height: 1.3;
}

.work {
  display: flex;
  align-items: center;
  gap: 4px;
}

.work svg {
  flex: none;
  width: 12px;
  height: 12px;
  fill: none;
  stroke: #7a4a14;
  stroke-width: 2;
  stroke-linecap: round;
}

.details {
  font-style: italic;
}

/* o preço vai dentro do botão; um pontilhado separa a coluna do resto da linha */
.buy {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 100%;
  height: 62px;
}

.buy::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 -6px;
  border-left: 1px dashed rgba(169, 130, 72, 0.55);
}

.price {
  display: flex;
  align-items: center;
  gap: 5px;
  font: 400 1.15rem/1.1 var(--font-guild-title);
}

.price i {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #fff0b8, #e0a52e 55%, #8a5a12);
  box-shadow:
    0 0 0 1px #6a420c,
    inset 0 0 0 2px #f7dc93;
}

.verb {
  min-height: 0;
  padding: 2px 3px;
  border: 1px solid #e5b65c;
  border-radius: 14px;
  /* rebites nos quatro cantos */
  background:
    radial-gradient(circle at 5px 5px, #f6d588 2px, transparent 2.6px),
    radial-gradient(circle at calc(100% - 5px) 5px, #f6d588 2px, transparent 2.6px),
    radial-gradient(circle at 5px calc(100% - 5px), #f6d588 2px, transparent 2.6px),
    radial-gradient(circle at calc(100% - 5px) calc(100% - 5px), #f6d588 2px, transparent 2.6px),
    linear-gradient(#9a3524, #631b11);
  box-shadow:
    inset 0 0 0 2px #5a160d,
    inset 0 0 0 3px rgba(229, 182, 92, 0.55),
    0 3px 0 #3d0f08;
  color: #fdeec6;
  font-size: 0.72rem;
  line-height: 1.15;
}

/* o pontilhado do botão fica fora dele */
.verb::before {
  inset: 0 auto 0 -7px;
}

.verb .price {
  color: #ffe29e;
}

.locked {
  color: #6b4f30;
}

.why {
  width: 100%;
  min-height: 0;
  padding: 0;
  border: 0;
  background: none;
  box-shadow: none;
  color: inherit;
  font-size: 0.62rem;
  font-weight: 600;
  line-height: 1.2;
  text-shadow: none;
  opacity: 1;
}

meter {
  width: 100%;
  height: 7px;
  appearance: none;
  border: 0;
  border-radius: 9px;
  background: rgba(138, 100, 48, 0.2);
}

meter::-webkit-meter-bar {
  border: 1px solid #a98248;
  border-radius: 9px;
  background: rgba(138, 100, 48, 0.2);
}

meter::-webkit-meter-optimum-value {
  border-radius: 9px;
  background: linear-gradient(#f0c262, #b9801f);
}

meter::-moz-meter-bar {
  border-radius: 9px;
  background: #b9801f;
}

@media (max-height: 780px) {
  .shop-row {
    min-height: 72px;
    padding-block: 5px;
  }

  .text {
    min-height: 56px;
  }

  .art,
  .buy {
    height: 56px;
  }
}
</style>
