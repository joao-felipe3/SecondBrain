<template>
  <!--
    Inventário do herói: uma carta por item, com raridade, história e como conquistar. O equipamento muda o desenho
    do herói; o loot (conhecimento guardado das tarefas) é outra coisa e fica na biblioteca, no botão de baixo.
  -->
  <section aria-labelledby="hero-inventory-title">
    <h3 id="hero-inventory-title" class="section-title">
      Inventário · {{ owned }} de {{ entries.length }} itens
    </h3>

    <ul class="cards">
      <li
        v-for="entry in entries"
        :key="entry.item.id"
        class="card"
        :class="[`rarity-${entry.meta.rarity}`, `is-${entry.state}`]"
      >
        <span class="slot-tag">{{ SLOT_LABEL[entry.item.slot] }}</span>
        <span class="art" aria-hidden="true">
          <img :src="entry.item.src" alt="" loading="lazy" />
        </span>
        <strong class="name">{{ entry.item.name }}</strong>
        <span class="rarity">{{ RARITY_LABEL[entry.meta.rarity] }}</span>
        <p v-if="entry.meta.lore" class="lore">{{ entry.meta.lore }}</p>

        <p v-if="entry.state === 'locked'" class="requirement">
          <span aria-hidden="true">🔒</span>
          {{ entry.requirement }}
          <template v-if="entry.progress">
            ({{ entry.progress.current }}/{{ entry.progress.target }})
          </template>
          <em v-if="settings.lootDropsEnabled" class="alt">Ou cair em um butim de missão difícil.</em>
        </p>
        <button
          v-else
          type="button"
          class="action"
          :aria-pressed="entry.state === 'equipped'"
          @click="toggle(entry)"
        >
          {{ entry.state === 'equipped' ? '✓ Equipado' : 'Equipar' }}
        </button>
      </li>
    </ul>

    <div class="loot">
      <button type="button" class="loot-btn" @click="emit('open-loot')">🗝️ Biblioteca de loot</button>
      <span class="loot-note">modelos guardados das suas missões</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import { useSettings } from '~/composables/useSettings';
import {
  RARITY_LABEL,
  SLOT_LABEL,
  inventoryEntries,
  ownedCount,
  type InventoryEntry,
} from '~/features/hero/composables/heroInventory';
import { usePlayerStore } from '~/stores/player';

const emit = defineEmits<{ 'open-loot': [] }>();

const player = usePlayerStore();
const { effective: settings } = useSettings();

const entries = computed(() =>
  inventoryEntries({
    level: player.level,
    achievements: currentCharacter.value?.achievements,
    lootItems: currentCharacter.value?.lootItems,
    equipped: player.equipped,
  }),
);
const owned = computed(() => ownedCount(entries.value));

function toggle(entry: InventoryEntry) {
  if (entry.state === 'equipped') player.unequip(entry.item.slot);
  else player.equip(entry.item.id);
}
</script>

<style scoped>
.cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.card {
  --rarity: hsl(30, 30%, 42%);

  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  padding: 1.1rem 0.4rem 0.5rem;
  text-align: center;
  background: hsla(35, 50%, 75%, 0.4);
  border: 2px solid var(--rarity);
  border-radius: 8px;
}

.card.rarity-incomum {
  --rarity: hsl(140, 35%, 33%);
}
.card.rarity-raro {
  --rarity: hsl(265, 40%, 45%);
}

.card.is-equipped {
  background: linear-gradient(180deg, hsl(45, 85%, 78%), hsl(40, 70%, 62%));
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
}

.slot-tag {
  position: absolute;
  top: 0.25rem;
  left: 0.35rem;
  font-size: 0.6rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ink-soft);
}

.art {
  display: grid;
  place-items: center;
  width: 3.6rem;
  height: 3.6rem;
}

.art img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

/* bloqueado: só a silhueta */
.card.is-locked .art img {
  filter: brightness(0) opacity(0.4);
}

.name {
  font-size: 0.85rem;
  line-height: 1.15;
}

.rarity {
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--rarity);
}

.lore {
  margin: 0;
  font-size: 0.68rem;
  font-style: italic;
  line-height: 1.25;
  color: var(--ink-soft);
}

.requirement {
  margin: 0.2rem 0 0;
  font-size: 0.7rem;
  line-height: 1.25;
  color: var(--ink);
}

.action {
  margin-top: 0.25rem;
  padding: 0.2rem 0.7rem;
  font: inherit;
  font-size: 0.78rem;
  color: var(--ink);
  background: hsla(35, 50%, 70%, 0.6);
  border: 1px dashed rgba(92, 58, 30, 0.55);
  border-radius: 6px;
  cursor: pointer;
}

.action:hover {
  background: hsla(35, 60%, 65%, 0.85);
}

.action:focus-visible,
.loot-btn:focus-visible {
  outline: 2px solid var(--guild-wax-gold, hsl(42, 85%, 45%));
  outline-offset: 2px;
}

.card.is-equipped .action {
  font-weight: 700;
  border-style: solid;
  border-color: hsl(38, 70%, 35%);
}

.loot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  margin-top: 0.7rem;
}

.loot-btn {
  padding: 0.3rem 0.7rem;
  font: inherit;
  font-size: 0.85rem;
  color: var(--ink);
  background: hsla(35, 50%, 70%, 0.45);
  border: 1px dashed rgba(92, 58, 30, 0.55);
  border-radius: 6px;
  cursor: pointer;
}

.loot-btn:hover {
  background: hsla(35, 60%, 65%, 0.7);
}

.loot-note {
  font-size: 0.75rem;
  font-style: italic;
  color: var(--ink-soft);
}

@media (max-width: 420px) {
  .cards {
    grid-template-columns: 1fr;
  }
}
</style>
