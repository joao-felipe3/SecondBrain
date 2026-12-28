<!--
  O sinete sobre o veio da linha do dia: diz o que há naquela hora antes de ler. Tem as cores dos selos da guilda:
  latão para a janela, roxo para compromisso, rubi para a âncora da vez e verde para a feita.
-->
<template>
  <span class="mark" :class="tone" aria-hidden="true">
    <template v-if="count">{{ count }}</template>
    <component :is="icon" v-else-if="icon" :size="13" :stroke-width="2.6" />
  </span>
</template>

<script setup lang="ts">
import {
  Anchor,
  BookOpen,
  Briefcase,
  CalendarClock,
  Check,
  Dumbbell,
  Footprints,
  Hourglass,
  Moon,
  SkipForward,
  Sparkle,
  Utensils,
} from 'lucide-vue-next';
import { computed, type Component } from 'vue';
import type { AgendaEntry } from '~/features/day/utils/dayAgenda';

const props = defineProps<{
  entry: AgendaEntry;
  quests?: number;
  /** No resumo, a janela livre tem ampulheta; na linha do dia, é só um rebite no veio. */
  hourglass?: boolean;
}>();

const count = computed(() => (props.entry.type === 'window' ? (props.quests ?? 0) : 0));

const anchorIcon = computed<Component | null>(() => {
  if (props.entry.type !== 'anchor') return null;
  const { status, kind } = props.entry.anchor;
  if (status === 'done') return Check;
  if (status === 'skipped') return SkipForward;
  return kind === 'meal' ? Utensils : Anchor;
});
const ROUTINE_ICONS: Record<string, Component> = {
  sleep: Moon,
  meal: Utensils,
  commute: Footprints,
  class: BookOpen,
  work: Briefcase,
  workout: Dumbbell,
  other: Sparkle,
};

const icon = computed(() => {
  const { entry } = props;
  if (entry.type === 'commitment') return CalendarClock;
  if (entry.type === 'routine') return ROUTINE_ICONS[entry.kind] ?? Sparkle;
  if (entry.type === 'window') return props.hourglass ? Hourglass : null;
  return anchorIcon.value;
});

const tone = computed(() => {
  const { entry } = props;
  if (entry.type === 'commitment') return 'is-commitment';
  if (entry.type === 'window') {
    if (props.hourglass) return 'is-routine';
    return count.value ? 'is-wax is-quests' : 'is-rivet';
  }
  if (entry.type === 'routine') return 'is-routine';
  if (entry.type !== 'anchor') return 'is-rivet';
  if (entry.anchor.status === 'done') return 'is-wax is-done';
  return entry.anchor.status === 'due' ? 'is-wax is-due' : 'is-wax';
});
</script>

<style scoped>
.mark {
  position: relative;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: 28px;
  height: 28px;
  border: 1px solid rgba(20, 8, 2, 0.7);
  /* cera: a borda não é um círculo certo */
  border-radius: 52% 48% 54% 46% / 47% 53% 47% 53%;
  background: radial-gradient(circle at 32% 28%, #cfa066 0%, #8f5c30 56%, #523014 100%);
  box-shadow:
    inset 0 2px 2px rgba(255, 240, 206, 0.4),
    inset 0 -3px 4px rgba(22, 10, 2, 0.55),
    0 2px 5px rgba(0, 0, 0, 0.55);
  color: #fff6e4;
  font:
    700 0.8rem/1 Georgia,
    'Times New Roman',
    serif;
}

.mark::after {
  content: '';
  position: absolute;
  inset: 2.5px;
  border: 1px solid rgba(255, 236, 194, 0.4);
  border-radius: 50%;
}

.mark.is-routine {
  border: 1.5px solid #d8a654;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #6d431f, #2c1406 72%);
  color: #ffe3a6;
}

.mark.is-commitment {
  background: radial-gradient(circle at 32% 28%, #a470e8 0%, #6333a3 56%, #33155c 100%);
}

.mark.is-due {
  background: radial-gradient(circle at 32% 28%, #e44e3f 0%, #9f1b13 56%, #540904 100%);
}

.mark.is-done {
  background: radial-gradient(circle at 32% 28%, #57be84 0%, #1c6b3d 56%, #0a341c 100%);
}

/* sem nada marcado: só um rebite de latão no veio */
.mark.is-rivet {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 32%, #f5dfb0 0%, #8f642c 64%, #261406 100%);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
}

.mark.is-rivet::after {
  display: none;
}
</style>
