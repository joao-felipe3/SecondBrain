<template>
  <!-- Biblioteca de loot: a busca e as etiquetas (filtro). Quem busca é a biblioteca. -->
  <div class="ll-toolbar">
    <div class="ll-search">
      <label class="ll-field">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2" />
          <path d="M15.5 15.5 L21 21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
        </svg>
        <input
          :value="query"
          @input="emit('update:query', ($event.target as HTMLInputElement).value)"
          type="search"
          placeholder="Buscar no título, na nota, nos passos…"
          aria-label="Buscar loot"
          @keydown.enter.prevent="emit('search')"
        />
      </label>
      <button type="button" class="ll-btn ll-btn--gold" @click="emit('search')">Buscar</button>
    </div>
    <div v-if="tags.length" class="ll-tags" role="group" aria-label="Etiquetas">
      <button
        v-for="t in tags"
        :key="t.tag"
        type="button"
        class="ll-tag"
        :class="{ 'is-on': tag === t.tag }"
        :style="{ '--gem': gemHue(t.tag) }"
        :aria-pressed="tag === t.tag"
        @click="emit('toggle-tag', t.tag)"
      >
        <i class="ll-gem" aria-hidden="true" />#{{ t.tag }} <small>{{ t.count }}</small>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { gemHue } from '~/features/loot/lootGem';

defineProps<{
  query: string;
  tag: string;
  tags: Array<{ tag: string; count: number }>;
}>();
const emit = defineEmits<{
  'update:query': [value: string];
  search: [];
  'toggle-tag': [tag: string];
}>();
</script>

<style scoped src="./loot-library-shared.css"></style>

<style scoped>
/* ---------- busca e etiquetas ---------- */
.ll-toolbar {
  position: relative;
  z-index: 1;
  margin: 1.1rem 0 0.8rem;
}

.ll-search {
  display: flex;
  gap: 0.6rem;
}

.ll-field {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
}

.ll-field svg {
  position: absolute;
  left: 0.8rem;
  width: 18px;
  height: 18px;
  color: var(--gold);
  pointer-events: none;
}

.ll-field input {
  flex: 1;
  min-height: 2.6rem;
  padding: 0.35rem 0.8rem 0.35rem 2.5rem;
  border: 1px solid rgba(240, 196, 106, 0.5);
  border-radius: 8px;
  outline: none;
  color: var(--ink);
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.45), rgba(20, 6, 8, 0.3));
  box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.5);
  font: inherit;
  font-size: 1.05rem;
  transition:
    border-color 0.2s,
    box-shadow 0.2s;
}

.ll-field input::placeholder {
  color: rgba(243, 228, 196, 0.42);
  font-style: italic;
}

.ll-field input:focus {
  border-color: var(--gold);
  box-shadow:
    inset 0 2px 6px rgba(0, 0, 0, 0.5),
    0 0 0 3px rgba(240, 196, 106, 0.18),
    0 0 18px rgba(255, 190, 90, 0.25);
}

.ll-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.7rem;
}

.ll-tag {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.2rem 0.75rem 0.2rem 0.5rem;
  border: 1px solid rgba(240, 196, 106, 0.32);
  border-radius: 999px;
  color: var(--ink);
  background: rgba(0, 0, 0, 0.3);
  font: inherit;
  font-size: 0.92rem;
  cursor: pointer;
  transition:
    transform 0.15s,
    border-color 0.15s,
    background 0.15s;
}

.ll-tag small {
  color: var(--ink-soft);
  font-family: 'Tome Digits', 'IM Fell English', serif;
}

.ll-tag:hover {
  transform: translateY(-1px);
  border-color: hsl(var(--gem), 70%, 62%);
}

.ll-tag.is-on {
  border-color: hsl(var(--gem), 75%, 65%);
  background: hsla(var(--gem), 60%, 35%, 0.45);
  box-shadow: 0 0 12px hsla(var(--gem), 80%, 60%, 0.35);
}

.ll-tag:focus-visible {
  outline: 2px dashed var(--gold);
  outline-offset: 3px;
}

@media (max-width: 600px) {
  .ll-search {
    flex-direction: column;
  }
}
</style>
