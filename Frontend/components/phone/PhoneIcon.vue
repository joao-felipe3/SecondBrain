<!--
  Ícones vetoriais da interface mobile (lucide-vue-next): substituem emojis crus do sistema operacional para manter a
  mesma silhueta e peso em Android, iOS e desktop. A raiz é o próprio <svg> (sem <span>), preservando a contagem de
  <span> dentro de cada item da PhoneBar.
-->
<template>
  <component :is="ICON_MAP[name]" class="ph-svg" :size="size" :stroke-width="1.9" aria-hidden="true" />
</template>

<script setup lang="ts">
import {
  Beer,
  BookMarked,
  BookOpen,
  CalendarDays,
  Coins,
  Compass,
  Eye,
  Feather,
  Flame,
  FlaskConical,
  Heart,
  Hourglass,
  Inbox,
  KeyRound,
  Landmark,
  LayoutGrid,
  PhoneOff,
  Play,
  ScrollText,
  Search,
  Settings,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-vue-next';
import type { Component } from 'vue';

const ICON_MAP = {
  hall: Landmark,
  mural: ScrollText,
  focus: Hourglass,
  calendar: CalendarDays,
  more: LayoutGrid,
  search: Search,
  brain: Inbox,
  note: Feather,
  day: Sun,
  projects: BookOpen,
  chronicles: BookMarked,
  evolution: FlaskConical,
  shop: Beer,
  hero: Shield,
  vigil: Eye,
  review: Compass,
  settings: Settings,
  'sound-on': Volume2,
  'sound-off': VolumeX,
  'vibrate-on': Smartphone,
  'vibrate-off': PhoneOff,
  play: Play,
  coin: Coins,
  flame: Flame,
  heart: Heart,
  sparkles: Sparkles,
  loot: KeyRound,
} satisfies Record<string, Component>;

export type PhoneIconName = keyof typeof ICON_MAP;

withDefaults(defineProps<{ name: PhoneIconName; size?: number }>(), { size: 20 });
</script>

<style scoped>
.ph-svg {
  display: block;
  flex: none;
}
</style>
