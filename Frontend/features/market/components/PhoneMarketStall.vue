<!-- A barraca: o toldo listrado e um caixote por setor, com quantos itens faltam. Tocar num caixote abre a lista nele. -->
<template>
  <div class="stall">
    <div class="stall-crates" role="group" aria-label="Setores da lista">
      <button
        v-for="crate in crates"
        :key="crate.id"
        type="button"
        class="stall-crate"
        :class="{ 'is-now': crate.id === now }"
        :aria-label="`${crate.label}: ${spoken(crate)}`"
        @click="$emit('pick', crate.id)"
      >
        <PhoneGoods :aisle="crate.id" :crate="crate" />
        <span>{{ crate.label }}</span>
      </button>
    </div>
    <div class="stall-awning" aria-hidden="true" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { GroceryAisle } from '~/features/home/kitchen.types';
import type { Crate } from '../phoneMarket';
import PhoneGoods from './PhoneGoods.vue';

const props = defineProps<{ crates: Crate[] }>();
defineEmits<{ pick: [aisle: GroceryAisle] }>();

const now = computed(() => props.crates.find((crate) => crate.missing)?.id);
function spoken(crate: Crate): string {
  if (crate.missing) return crate.missing === 1 ? 'falta 1 item' : `faltam ${crate.missing} itens`;
  return crate.done ? 'tudo no carrinho' : 'nada na lista';
}
</script>

<style scoped>
.stall {
  position: relative;
  height: var(--rack);
  background:
    linear-gradient(#000a, transparent 40%, transparent 78%, #0006),
    /* a tábua onde os caixotes ficam */
    linear-gradient(#c98a55 0 1.5px, #8f5630 1.5px 6px, #1d0f07 6px 8px) 0 calc(100% - 21px) / 100% 8px
      no-repeat,
    repeating-linear-gradient(90deg, #4a2714 0 54px, #2f170a 54px 56px);
}

.stall-awning {
  position: absolute;
  inset: 0 0 auto;
  height: var(--awning);
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 32' preserveAspectRatio='none'%3E%3Cg stroke='%233a1d0b' stroke-width='1.300'%3E%3Cpath d='M0 0H30V20Q15 42 0 20z' fill='%23b9503f'/%3E%3Cpath d='M30 0H60V20Q45 42 30 20z' fill='%23f0dfb8'/%3E%3C/g%3E%3C/svg%3E")
    50% 0 / calc(100% / 6.5) 100%;
  filter: drop-shadow(0 4px 4px #0008);
  pointer-events: none;
}

.stall-crates {
  display: grid;
  grid-auto-columns: minmax(64px, 1fr);
  grid-auto-flow: column;
  height: 100%;
  padding: 0 max(4px, calc(50% - 350px));
  overflow: auto hidden;
  scrollbar-width: none;
}

.stall-crates::-webkit-scrollbar {
  display: none;
}

.stall-crate {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 1px;
  min-width: 0;
  padding: 0;
  color: #e0c698;
}

.stall-crate .goods {
  width: var(--crate);
}

.stall-crate.is-now::after {
  content: '';
  position: absolute;
  inset: 14px -14px 12px;
  z-index: -1;
  background: radial-gradient(closest-side, #ffc860a0, transparent);
  pointer-events: none;
}

.stall-crate span {
  height: 21px;
  margin-top: 2px;
  font: 500 0.72rem/19px var(--font-guild-body);
  white-space: nowrap;
}

.stall-crate.is-now span {
  color: #ffe2a0;
  font-weight: 700;
}

.stall-crate:focus-visible {
  outline: 3px solid #ffd98a;
  outline-offset: -3px;
}

.stall {
  --awning: 31px;
  --crate: 72px;
}

@media (max-height: 780px) {
  .stall {
    --awning: 23px;
    --crate: 62px;
  }
}

@media (min-width: 600px) {
  .stall-awning {
    background-size: 62px 100%;
  }
}
</style>
