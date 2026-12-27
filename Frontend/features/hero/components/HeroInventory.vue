<template>
  <!--
    Equipamento do herói: uma carta por item. A que ele já tem conta a história do item; a bloqueada diz como conquistar.
    O equipamento muda o desenho do herói; o loot (conhecimento guardado das tarefas) é outra coisa e fica na biblioteca.
  -->
  <section aria-labelledby="hero-inventory-title">
    <div class="section-head">
      <h3 id="hero-inventory-title" class="section-title">Equipamento</h3>
      <span class="note">{{ owned }} de {{ entries.length }}</span>
      <button
        type="button"
        class="btn"
        title="Os modelos guardados das suas missões"
        @click="emit('open-loot')"
      >
        🗝️ Biblioteca de loot
      </button>
    </div>

    <p v-if="settings.lootDropsEnabled && owned < entries.length" class="note hint">
      O que está bloqueado também pode cair no butim de uma missão difícil.
    </p>
    <ul class="cards">
      <li
        v-for="entry in entries"
        :key="entry.item.id"
        class="card"
        :class="[`rarity-${entry.meta.rarity}`, `is-${entry.state}`]"
      >
        <span class="art" aria-hidden="true">
          <img :src="entry.item.src" alt="" loading="lazy" />
        </span>
        <div class="about">
          <strong class="name">{{ entry.item.name }}</strong>
          <span class="kind">
            {{ SLOT_LABEL[entry.item.slot] }},
            <span class="rarity">{{ RARITY_LABEL[entry.meta.rarity].toLowerCase() }}</span>
          </span>
          <p v-if="entry.state === 'locked'" class="words">
            <span aria-hidden="true">🔒</span>
            {{ entry.requirement }}
            <template v-if="entry.progress">
              ({{ entry.progress.current }}/{{ entry.progress.target }})
            </template>
          </p>
          <template v-else>
            <p v-if="entry.meta.lore" class="words">{{ entry.meta.lore }}</p>
            <button
              type="button"
              class="btn action"
              :aria-pressed="entry.state === 'equipped'"
              @click="toggle(entry)"
            >
              {{ entry.state === 'equipped' ? '✓ Equipado' : 'Equipar' }}
            </button>
          </template>
        </div>
      </li>
    </ul>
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

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
  break-inside: avoid;
}

.card {
  --rarity: hsl(28, 35%, 32%);

  display: grid;
  grid-template-columns: 3.25rem minmax(0, 1fr);
  gap: 0.7rem;
  padding: 0.6rem 0.65rem;
  background: var(--slip);
  border: 1px solid var(--line);
  border-radius: 10px;
}

.card.rarity-incomum {
  --rarity: hsl(140, 45%, 23%);
}
.card.rarity-raro {
  --rarity: hsl(265, 42%, 38%);
}

.card.is-equipped {
  background: linear-gradient(180deg, hsl(45, 88%, 82%), hsl(42, 80%, 72%));
  border-color: hsl(38, 70%, 35%);
}

.art {
  height: 4rem;
}

.art img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

/* bloqueado: só a silhueta */
.card.is-locked .art img {
  filter: brightness(0) opacity(0.4);
}

.about {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
}

.name {
  font-size: 0.9rem;
  font-weight: 600;
  line-height: 1.25;
}

.kind {
  font-size: 0.78rem;
  color: var(--ink-soft);
}

.rarity {
  font-weight: 600;
  color: var(--rarity);
}

.words {
  margin: 0.2rem 0 0;
  font-size: 0.78rem;
  line-height: 1.35;
}

.action {
  min-height: 1.9rem;
  margin-top: 0.4rem;
}

/* anda junto das cartas quando a aba vira página */
.hint {
  margin-bottom: 0.5rem;
  break-after: avoid;
}

html.is-phone .cards {
  grid-template-columns: minmax(0, 1fr);
}

html.is-phone .kind,
html.is-phone .words {
  font-size: 0.85rem;
}
</style>
