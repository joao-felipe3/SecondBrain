<template>
  <!-- Coleção de butins: tudo o que já caiu das missões difíceis (itens, XP e, até 12/2026, moedas) e os itens do herói que ainda
       faltam, como silhuetas com a dica de como conseguir. -->
  <div class="lc-root">
    <div class="lc-stats">
      <span
        ><b>{{ drops.length }}</b> {{ drops.length === 1 ? 'butim' : 'butins' }}</span
      >
      <span class="lc-dot" aria-hidden="true">◆</span>
      <span
        ><b>{{ ownedItems }}</b> de {{ entries.length }} itens</span
      >
      <span v-if="best" class="lc-dot" aria-hidden="true">◆</span>
      <span v-if="best"
        >melhor: <b :class="`is-${best.key}`">{{ best.label }}</b></span
      >
    </div>

    <h3 class="lc-title">Itens do herói</h3>
    <ul class="lc-items">
      <li
        v-for="entry in entries"
        :key="entry.item.id"
        class="lc-item"
        :class="[`rarity-${entry.meta.rarity}`, { 'is-locked': entry.state === 'locked' }]"
      >
        <span class="lc-art" aria-hidden="true"
          ><img :src="entry.item.src" alt="" loading="lazy"
        /></span>
        <strong>{{ entry.state === 'locked' ? '???' : entry.item.name }}</strong>
        <span class="lc-sub">
          {{ entry.state === 'locked' ? entry.requirement : RARITY_LABEL[entry.meta.rarity] }}
        </span>
      </li>
    </ul>

    <h3 class="lc-title">Histórico de butins</h3>
    <p v-if="loading && !drops.length" class="lc-note">Abrindo o baú…</p>
    <p v-else-if="!settings.lootDropsEnabled" class="lc-note">
      O butim está desligado. Para voltar a ganhar, ligue em Configurações → Jogo.
    </p>
    <p v-else-if="!drops.length" class="lc-note">
      Nenhum butim ainda. Conclua uma missão de dificuldade 3 ou mais, ou a prevenção de um risco, para
      ganhar o primeiro.
    </p>
    <ul v-if="drops.length" class="lc-list">
      <li v-for="drop in drops" :key="drop.id" class="lc-drop" :class="`is-${drop.rarity}`">
        <span class="lc-icon" aria-hidden="true">{{ ICON[drop.kind] }}</span>
        <div class="lc-text">
          <strong>{{ prize(drop) }}</strong>
          <span class="lc-sub">{{ rarityLabel(drop.rarity) }} · {{ drop.taskName || 'missão' }}</span>
        </div>
        <time v-if="drop.at" class="lc-date" :datetime="drop.at">{{ dateOf(drop.at) }}</time>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { LOOT_RARITIES, useLoot } from '~/composables/useLoot';
import type { LootDropView } from '~/composables/utils/character';
import { currentCharacter } from '~/composables/useCharacter';
import { useSettings } from '~/composables/useSettings';
import { itemById } from '~/features/hero/composables/useHeroAvatar';
import { RARITY_LABEL, inventoryEntries, ownedCount } from '~/features/hero/composables/heroInventory';
import { usePlayerStore } from '~/stores/player';

const ICON = { item: '🛡️', coins: '🪙', xp: '✨' } as const;

const { fetchDrops } = useLoot();
const player = usePlayerStore();
const { effective: settings } = useSettings();
const drops = ref<LootDropView[]>([]);
const loading = ref(false);

const entries = computed(() =>
  inventoryEntries({
    level: player.level,
    achievements: currentCharacter.value?.achievements,
    lootItems: currentCharacter.value?.lootItems,
    equipped: player.equipped,
  }),
);
const ownedItems = computed(() => ownedCount(entries.value));

const rarityLabel = (key: string) => LOOT_RARITIES.find((r) => r.key === key)?.label ?? key;
/** a maior raridade já ganha */
const best = computed(() => {
  const rank = (key: string) => LOOT_RARITIES.findIndex((r) => r.key === key);
  const top = [...drops.value].sort((a, b) => rank(b.rarity) - rank(a.rarity))[0];
  return top ? { key: top.rarity, label: rarityLabel(top.rarity) } : null;
});

function prize(drop: LootDropView): string {
  if (drop.kind === 'item') return itemById(drop.itemId)?.name ?? 'Item do herói';
  if (drop.kind === 'coins') return `+${drop.coins} moedas`;
  return `+${drop.xp} XP`;
}

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });

onMounted(async () => {
  loading.value = true;
  try {
    drops.value = await fetchDrops();
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.lc-root {
  --c-comum: 190, 150, 80;
  --c-incomum: 90, 190, 110;
  --c-raro: 90, 150, 235;
  --c-epico: 175, 110, 235;
  --c-lendario: 255, 150, 50;
  color: #f1dfb4;
  font-family: 'IM Fell English', Georgia, serif;
}

.lc-stats {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem;
  margin: 0 0 1rem;
  padding: 0.35rem 1rem;
  border: 1px solid rgba(212, 165, 55, 0.4);
  border-radius: 999px;
  width: fit-content;
  margin-inline: auto;
}
.lc-stats b {
  color: #ffd97a;
}
.lc-dot {
  color: #d4a537;
}

.lc-title {
  margin: 1rem 0 0.6rem;
  font-family: 'IM Fell English SC', Georgia, serif;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  font-size: 0.95rem;
  color: #d4a537;
}

.lc-items {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 0.7rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.lc-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  padding: 0.7rem 0.5rem;
  border: 1px solid rgba(var(--rc, 190, 150, 80), 0.7);
  border-radius: 10px;
  background: linear-gradient(180deg, rgba(var(--rc, 190, 150, 80), 0.16), rgba(0, 0, 0, 0.35));
  text-align: center;
}
.lc-item.rarity-comum {
  --rc: var(--c-comum);
}
.lc-item.rarity-incomum {
  --rc: var(--c-incomum);
}
.lc-item.rarity-raro {
  --rc: var(--c-raro);
}
.lc-art {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
}
.lc-art img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
.lc-item.is-locked {
  opacity: 0.75;
  --rc: 120, 100, 90;
}
.lc-item.is-locked .lc-art img {
  filter: brightness(0) opacity(0.55);
}
.lc-sub {
  font-size: 0.85rem;
  font-style: italic;
  color: #cdb888;
}

.lc-note {
  margin: 0.4rem 0;
  font-style: italic;
  color: #cdb888;
}

.lc-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.lc-drop {
  --rc: var(--c-comum);
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.5rem 0.8rem;
  border: 1px solid rgba(var(--rc), 0.7);
  border-left-width: 5px;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.3);
}
.lc-drop.is-incomum {
  --rc: var(--c-incomum);
}
.lc-drop.is-raro {
  --rc: var(--c-raro);
}
.lc-drop.is-epico {
  --rc: var(--c-epico);
}
.lc-drop.is-lendario {
  --rc: var(--c-lendario);
  box-shadow: 0 0 14px rgba(var(--c-lendario), 0.45);
}
.lc-icon {
  font-size: 1.5rem;
}
.lc-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.lc-text strong {
  color: rgb(var(--rc));
  filter: brightness(1.25);
}
.lc-date {
  font-size: 0.85rem;
  color: #cdb888;
  white-space: nowrap;
}
</style>
