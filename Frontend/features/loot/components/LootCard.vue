<template>
  <!-- Um loot da biblioteca: card de item de RPG com raridade, emblema, a nota como lore, os passos e as ações. -->
  <li class="ll-item" :class="`is-${rarityOf(loot).key}`" :style="{ '--i': Math.min(index, 12) }">
    <div class="ll-item-head">
      <div class="ll-emblem" aria-hidden="true">
        <svg v-if="emblemOf(loot) === 'scroll'" viewBox="0 0 48 48">
          <rect
            x="12"
            y="9"
            width="24"
            height="30"
            rx="1.5"
            fill="#efd9a8"
            stroke="#3a1a08"
            stroke-width="2.2"
          />
          <path d="M17 17 H31 M17 22 H31 M17 27 H27" stroke="#8a5a2a" stroke-width="1.8" />
          <rect
            x="9"
            y="5"
            width="30"
            height="7"
            rx="3.5"
            fill="#c99a5a"
            stroke="#3a1a08"
            stroke-width="2.2"
          />
          <rect
            x="9"
            y="36"
            width="30"
            height="7"
            rx="3.5"
            fill="#c99a5a"
            stroke="#3a1a08"
            stroke-width="2.2"
          />
          <circle cx="33" cy="33" r="4" fill="currentColor" stroke="#3a1a08" stroke-width="1.8" />
        </svg>
        <svg v-else-if="emblemOf(loot) === 'tome'" viewBox="0 0 48 48">
          <rect
            x="10"
            y="6"
            width="28"
            height="36"
            rx="3"
            fill="#6e2620"
            stroke="#2a0c06"
            stroke-width="2.2"
          />
          <path d="M14 6 V42" stroke="#3a120d" stroke-width="2" />
          <rect x="31" y="9" width="5" height="30" fill="#efd9a8" />
          <path
            d="M10 10 l5 -4 M38 10 l-5 -4 M10 38 l5 4 M38 38 l-5 4"
            stroke="#e0a64a"
            stroke-width="2.4"
          />
          <path d="M24 16 l6 8 l-6 8 l-6 -8 z" fill="currentColor" stroke="#2a0c06" stroke-width="1.8" />
        </svg>
        <svg v-else viewBox="0 0 48 48">
          <path
            d="M14 10 H34 L42 20 L24 42 L6 20 Z"
            fill="currentColor"
            stroke="#1d0a06"
            stroke-width="2.2"
          />
          <path
            d="M6 20 H42 M14 10 L19 20 L24 42 L29 20 L34 10 M19 20 L24 10 L29 20"
            fill="none"
            stroke="rgba(255,255,255,0.45)"
            stroke-width="1.4"
          />
          <path d="M14 13 L17 18" stroke="#fff" stroke-width="2" stroke-linecap="round" />
        </svg>
      </div>
      <div class="ll-id">
        <h3 class="ll-name">{{ loot.title }}</h3>
        <p class="ll-rarity">{{ rarityOf(loot).label }} · conhecimento</p>
        <p v-if="loot.sourceTaskName" class="ll-source">De: {{ loot.sourceTaskName }}</p>
      </div>
    </div>

    <p v-if="loot.note" class="ll-note">“{{ loot.note }}”</p>

    <ol v-if="loot.steps.length" class="ll-steps">
      <li v-for="(step, s) in visibleSteps" :key="s">
        <span class="ll-step-n" aria-hidden="true">{{ s + 1 }}</span
        >{{ step }}
      </li>
    </ol>
    <button
      v-if="loot.steps.length > STEPS_PREVIEW"
      type="button"
      class="ll-more"
      @click="emit('toggle-steps', loot._id)"
    >
      {{ expanded ? 'Mostrar menos' : `Ver os ${loot.steps.length} passos` }}
    </button>

    <div v-if="loot.tags.length" class="ll-item-tags">
      <span v-for="t in loot.tags" :key="t" :style="{ '--gem': gemHue(t) }">
        <i class="ll-gem" aria-hidden="true" />#{{ t }}
      </span>
    </div>

    <div class="ll-actions">
      <button
        type="button"
        class="ll-btn ll-btn--gold ll-btn--main"
        :disabled="busy"
        @click="emit('use', loot)"
      >
        Usar numa tarefa nova
      </button>
      <button
        type="button"
        class="ll-btn ll-btn--danger"
        :aria-label="`Apagar ${loot.title}`"
        @click="emit('remove', loot)"
      >
        Apagar
      </button>
    </div>
  </li>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { lootEmblem, lootRarity, type Loot } from '~/composables/useLoot';
import { gemHue } from '~/features/loot/lootGem';

/** passos à vista antes do "ver todos" */
const STEPS_PREVIEW = 4;

const props = defineProps<{
  loot: Loot;
  /** posição na lista, para o atraso da entrada */
  index: number;
  busy: boolean;
  expanded: boolean;
}>();
const emit = defineEmits<{
  use: [loot: Loot];
  remove: [loot: Loot];
  'toggle-steps': [id: string];
}>();

const rarityOf = (loot: Loot) => lootRarity(loot);
const emblemOf = (loot: Loot) => lootEmblem(loot);
const visibleSteps = computed(() =>
  props.expanded ? props.loot.steps : props.loot.steps.slice(0, STEPS_PREVIEW),
);
</script>

<style scoped src="./loot-library-shared.css"></style>

<style scoped>
/* ---------- o loot: card de item de RPG, na cor da raridade ---------- */
.ll-item {
  --rar: 38, 20%, 78%;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 0.95rem 1rem 0.9rem;
  overflow: hidden;
  border: 1px solid hsla(var(--rar), 0.6);
  border-radius: 10px;
  background:
    radial-gradient(120% 60% at 0% 0%, hsla(var(--rar), 0.16), transparent 60%),
    linear-gradient(165deg, rgba(34, 16, 12, 0.94), rgba(12, 5, 6, 0.96));
  box-shadow:
    inset 0 0 0 1px rgba(255, 224, 160, 0.06),
    0 6px 18px rgba(0, 0, 0, 0.5),
    0 0 18px hsla(var(--rar), 0.14);
  animation: llCard 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.1) backwards;
  animation-delay: calc(0.25s + var(--i) * 0.07s);
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    border-color 0.2s ease;
}

.ll-item:hover {
  transform: translateY(-3px);
  border-color: hsla(var(--rar), 0.95);
  box-shadow:
    inset 0 0 0 1px rgba(255, 224, 160, 0.1),
    0 12px 26px rgba(0, 0, 0, 0.55),
    0 0 26px hsla(var(--rar), 0.3);
}

@keyframes llCard {
  from {
    opacity: 0;
    transform: translateY(18px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.ll-item.is-comum {
  --rar: 36, 22%, 76%;
}

.ll-item.is-incomum {
  --rar: 126, 55%, 58%;
}

.ll-item.is-raro {
  --rar: 211, 95%, 64%;
}

.ll-item.is-epico {
  --rar: 272, 90%, 72%;
}

.ll-item.is-lendario {
  --rar: 30, 100%, 60%;
}

/* épicos e lendários: um brilho que corre pela borda */
.ll-item.is-epico::before,
.ll-item.is-lendario::before {
  content: '';
  position: absolute;
  inset: -1px;
  padding: 1.5px;
  border-radius: inherit;
  background: conic-gradient(
    from var(--sweep, 0deg),
    transparent 0deg 250deg,
    hsla(var(--rar), 1) 300deg,
    #fff6d6 320deg,
    transparent 340deg
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box exclude,
    linear-gradient(#000 0 0);
  pointer-events: none;
  animation: llSweep 4s linear infinite;
}

@property --sweep {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}

@keyframes llSweep {
  to {
    --sweep: 360deg;
  }
}

.ll-item-head {
  display: flex;
  gap: 0.85rem;
  align-items: flex-start;
}

.ll-emblem {
  display: grid;
  width: 58px;
  height: 58px;
  flex: none;
  place-items: center;
  border: 2px solid hsla(var(--rar), 0.85);
  border-radius: 8px;
  color: hsl(var(--rar));
  background: radial-gradient(circle at 50% 40%, hsla(var(--rar), 0.35), rgba(0, 0, 0, 0.55) 72%);
  box-shadow:
    inset 0 0 12px rgba(0, 0, 0, 0.7),
    0 0 12px hsla(var(--rar), 0.3);
}

.ll-emblem svg {
  width: 42px;
  height: 42px;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.6));
}

.ll-id {
  min-width: 0;
}

.ll-name {
  margin: 0;
  color: hsl(var(--rar));
  font-family: 'IM Fell English SC', 'IM Fell English', serif;
  font-size: 1.3rem;
  font-weight: 400;
  line-height: 1.15;
  text-shadow:
    0 1px 0 rgba(0, 0, 0, 0.9),
    0 0 12px hsla(var(--rar), 0.35);
  overflow-wrap: anywhere;
}

.ll-rarity {
  margin: 0.1rem 0 0;
  color: hsla(var(--rar), 0.85);
  font-size: 0.85rem;
  font-style: italic;
  letter-spacing: 0.04em;
}

.ll-source {
  margin: 0.15rem 0 0;
  color: var(--ink-soft);
  font-size: 0.88rem;
}

/* a nota, como o texto de lore dos itens */
.ll-note {
  margin: 0;
  color: #f1cf86;
  font-style: italic;
  font-size: 1.02rem;
  line-height: 1.35;
}

.ll-steps {
  display: grid;
  gap: 0.3rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ll-steps li {
  display: flex;
  gap: 0.55rem;
  align-items: baseline;
  font-size: 1rem;
  line-height: 1.3;
}

.ll-step-n {
  display: inline-grid;
  width: 1.35rem;
  height: 1.35rem;
  flex: none;
  place-items: center;
  border: 1px solid rgba(240, 196, 106, 0.6);
  border-radius: 50%;
  color: var(--gold-hi);
  background: rgba(240, 196, 106, 0.12);
  font-family: 'Tome Digits', 'IM Fell English', serif;
  font-size: 0.8rem;
  translate: 0 0.1rem;
}

.ll-more {
  align-self: flex-start;
  padding: 0;
  border: 0;
  color: var(--gold);
  background: none;
  font: inherit;
  font-size: 0.92rem;
  font-style: italic;
  text-decoration: underline dotted;
  cursor: pointer;
}

.ll-item-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.7rem;
  color: var(--ink-soft);
  font-size: 0.88rem;
}

.ll-item-tags span {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.ll-item-tags .ll-gem {
  width: 0.5rem;
  height: 0.5rem;
}

.ll-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: auto;
  padding-top: 0.35rem;
  border-top: 1px solid rgba(240, 196, 106, 0.14);
}

.ll-more:focus-visible {
  outline: 2px dashed var(--gold);
  outline-offset: 3px;
}

@media (prefers-reduced-motion: reduce) {
  .ll-item,
  .ll-item::before {
    animation: none;
  }
}
</style>
