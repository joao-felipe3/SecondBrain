<!--
  Um título que começa com emoji. No celular o emoji vira um medalhão de latão, no estilo da sala; no computador o
  texto fica como está.
-->
<template>
  <span v-if="isPhone && glyph" class="book-glyph">
    <i class="book-medal" aria-hidden="true"><component :is="glyph.icon" :size="15" /></i
    >{{ glyph.rest }}
  </span>
  <template v-else>{{ text }}</template>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  AlarmClock,
  Check,
  Compass,
  Globe,
  Hourglass,
  KeyRound,
  Link,
  Package,
  TriangleAlert,
  Wrench,
} from 'lucide-vue-next';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';

const props = defineProps<{ text: string }>();
const { isPhone } = usePhoneLayout();

const ICONS = [
  ['✅', Check],
  ['🧭', Compass],
  ['🌐', Globe],
  ['🛠️', Wrench],
  ['⚠️', TriangleAlert],
  ['⏰', AlarmClock],
  ['🕳️', Hourglass],
  ['📦', Package],
  ['🔑', KeyRound],
  ['⛓️', Link],
] as const;

const glyph = computed(() => {
  const found = ICONS.find(([emoji]) => props.text.startsWith(emoji));
  return found ? { icon: found[1], rest: props.text.slice(found[0].length).trimStart() } : null;
});
</script>

<style scoped>
.book-medal {
  display: inline-grid;
  place-items: center;
  width: 26px;
  height: 26px;
  margin-right: 7px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ffe7ad, #c08a34 65%, #6d4512);
  box-shadow:
    0 0 0 1.5px #3a1d0b,
    0 2px 4px #0006;
  color: #3a1e08;
  vertical-align: middle;
}
</style>
