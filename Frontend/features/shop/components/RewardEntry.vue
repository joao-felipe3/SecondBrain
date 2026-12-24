<template>
  <!-- Uma linha do cardápio: nome, pontilhado e preço; embaixo, o que ela dá e quanto trabalho custa. -->
  <li class="rm-entry" :class="{ 'is-off': !reward.active }">
    <div class="rm-line">
      <h3 class="rm-name">{{ reward.name }}</h3>
      <span class="rm-dots" aria-hidden="true"></span>
      <CoinPrice :price="reward.price" />
    </div>
    <div class="rm-detail">
      <div class="rm-terms">
        <p>{{ gives }}</p>
        <p class="rm-work">Vale {{ priceInWork(reward.price) }}.</p>
        <p v-if="!reward.active" class="rm-note">Fora da loja.</p>
        <p v-if="reward.availableFrom" class="rm-note">
          Pode ser resgatada a partir de {{ shortDay(reward.availableFrom) }}.
        </p>
        <p v-if="pending" class="rm-note" role="status">{{ pending }}</p>
      </div>
      <button
        type="button"
        class="rm-btn"
        :data-reward="reward.id"
        :aria-label="`Editar ${reward.name}`"
        @click="emit('edit')"
      >
        Editar
      </button>
    </div>
  </li>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import CoinPrice from '~/features/shop/components/CoinPrice.vue';
import type { Reward } from '~/composables/useRewards';
import { shortDay, sourcesText } from '~/composables/utils/lockSources';
import { priceInWork } from '~/composables/utils/priceInWork';

const props = defineProps<{ reward: Reward }>();
const emit = defineEmits<{ edit: [] }>();

const gives = computed(() => {
  const { sources, minutes, weeklyLimit, boughtThisWeek } = props.reward;
  const what = sources?.length ? `Abre ${sourcesText(sources)} por ${minutes} min` : 'Fora da tela';
  const often = weeklyLimit
    ? `${boughtThisWeek} de ${weeklyLimit} nesta semana`
    : 'sem limite por semana';
  return `${what} · ${often}`;
});

/** Com a trava ligada, o que afrouxa espera o dia seguinte. */
const pending = computed(() => {
  const next = props.reward.pending;
  if (!next) return '';
  const day = shortDay(next.fromDay);
  if (next.remove) return `Sai da loja em ${day}, porque tranca uma fonte.`;
  const opens = next.sources?.length
    ? `abre ${sourcesText(next.sources)} por ${next.minutes} min`
    : 'não abre mais nada';
  const often = next.weeklyLimit ? `${next.weeklyLimit} por semana` : 'sem limite por semana';
  const shelf = next.active === false ? ', fora da loja' : '';
  return `Muda em ${day}: ${next.price} moedas, ${opens}, ${often}${shelf}.`;
});
</script>

<style scoped>
.rm-entry {
  padding: 0.9rem 0;
}

.rm-entry + .rm-entry {
  border-top: 1px solid rgba(63, 34, 10, 0.28);
}

.rm-entry.is-off .rm-line {
  opacity: 0.6;
}

.rm-line {
  display: flex;
  align-items: flex-end;
  gap: 0.6rem;
}

.rm-name {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
  font-family: 'Tome Digits', 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.45rem;
  font-weight: 400;
  line-height: 1.15;
}

.rm-dots {
  flex: 1 1 1.5rem;
  min-width: 1.5rem;
  margin-bottom: 0.35rem;
  border-bottom: 2px dotted rgba(63, 34, 10, 0.55);
}

.rm-detail {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 0.3rem;
}

.rm-terms {
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 1.05rem;
  line-height: 1.4;
}

.rm-terms p {
  margin: 0;
}

.rm-work,
.rm-note {
  color: var(--ink-soft, #3f220a);
  font-style: italic;
}

.rm-note {
  font-weight: 700;
}
</style>
