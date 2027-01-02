<!--
  Os porta-retratos das pessoas do Quarto: só a inicial, nunca uma foto. O coração é do par e a luz é de quem está
  aberto. No fim da prateleira fica a moldura vazia, para mais uma pessoa.
-->
<template>
  <div class="shelf" role="group" aria-label="Pessoas do Quarto">
    <button
      v-for="(person, index) in people"
      :key="person.id"
      type="button"
      class="shelf-person"
      :aria-pressed="person.id === active"
      :aria-label="person.displayName"
      :disabled="busy"
      @click="person.id !== active && $emit('pick', person.id)"
    >
      <svg viewBox="0 0 56 66" aria-hidden="true">
        <path class="frame-foot" d="M42 56L54 62H38z" />
        <rect class="frame-wood" x="5" y="5" width="46" height="57" rx="3" />
        <rect
          class="frame-card"
          x="9.5"
          y="9.5"
          width="37"
          height="48"
          rx="1.5"
          :fill="frameColor(index)"
        />
        <rect class="frame-line" x="12.5" y="12.5" width="31" height="42" rx="1" />
        <text x="28" y="43">{{ initialOf(person.displayName) }}</text>
        <path
          v-if="person.role === 'partner'"
          class="frame-heart"
          d="M28 65C20 59 21 52 25.5 52C27.5 52 28 54 28 54C28 54 28.5 52 30.5 52C35 52 36 59 28 65z"
        />
      </svg>
      <span>{{ person.displayName }}</span>
    </button>
    <button type="button" class="shelf-person" aria-label="Adicionar pessoa" @click="$emit('add')">
      <svg viewBox="0 0 56 66" aria-hidden="true">
        <path class="frame-foot" d="M42 56L54 62H38z" />
        <rect class="frame-wood" x="5" y="5" width="46" height="57" rx="3" />
        <rect class="frame-card" x="9.5" y="9.5" width="37" height="48" rx="1.5" fill="#f1e2c2" />
        <path class="frame-plus" d="M28 24V43M18.5 33.5H37.5" />
      </svg>
      <span>Pessoa</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { frameColor, initialOf } from '../phoneRoom';
import type { RelationshipPersonItem } from '../relationships.types';

defineProps<{ people: RelationshipPersonItem[]; active: string; busy: boolean }>();
defineEmits<{ pick: [personId: string]; add: [] }>();
</script>

<style scoped>
.shelf {
  display: grid;
  grid-auto-columns: minmax(82px, 1fr);
  grid-auto-flow: column;
  height: var(--rack);
  padding: 0 max(6px, calc(50% - 350px));
  overflow: auto hidden;
  scrollbar-width: none;
  background:
    linear-gradient(#0009, transparent 32%, transparent 78%, #0006),
    /* a tábua onde os porta-retratos ficam de pé */
    linear-gradient(#c98a55 0 1.5px, #8f5630 1.5px 6px, #1d0f07 6px 8px) 0 calc(100% - 21px) / 100% 8px
      no-repeat,
    repeating-linear-gradient(90deg, #4a2714 0 54px, #2f170a 54px 56px);
}

.shelf::-webkit-scrollbar {
  display: none;
}

.shelf-person {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
  padding: 0 3px;
  color: #e0c698;
  font-family: var(--font-guild-body);
}

.shelf-person svg {
  width: auto;
  height: calc(var(--rack) - 46px);
  overflow: visible;
}

.shelf-person span {
  max-width: 100%;
  height: 27px;
  overflow: hidden;
  font-size: 0.76rem;
  line-height: 31px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shelf-person[aria-pressed='true'] {
  background: radial-gradient(ellipse 52px 48px at 50% calc(50% + 4px), #ffc86099, transparent);
}

.shelf-person[aria-pressed='true'] span {
  color: #ffe2a0;
  font-weight: 700;
}

.shelf-person:focus-visible {
  outline: 3px solid #ffd98a;
  outline-offset: -3px;
}

.shelf-person :is(path, rect) {
  stroke: #3a1d0b;
  stroke-width: 1.5;
  stroke-linejoin: round;
}

.frame-foot {
  fill: #4a2714;
}

.frame-wood {
  fill: #a8703c;
}

[aria-pressed='true'] .frame-wood {
  fill: #d2a04e;
}

.shelf-person .frame-line {
  fill: none;
  stroke: #fff3d6;
  stroke-opacity: 0.45;
  stroke-width: 1.2;
}

.shelf-person text {
  fill: #fff3d6;
  font: 400 28px var(--font-guild-title);
  text-anchor: middle;
}

.frame-heart {
  fill: #b5382a;
}

.shelf-person .frame-plus {
  stroke: #8a5f2c;
  stroke-width: 3.5;
  stroke-linecap: round;
}
</style>
