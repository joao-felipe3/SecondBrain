<!--
  Ícones vetoriais da interface mobile (lucide-vue-next) com acabamento duotone quente (preenchimento âmbar suave e
  traço encorpado), harmonizando com a arte pintada da guilda em Android, iOS e desktop. A raiz é o próprio <svg>
  (sem <span>), preservando a contagem de <span> dentro de cada item da PhoneBar.
-->
<template>
  <component
    :is="ICON_MAP[name]"
    class="ph-svg"
    :class="`is-${tone}`"
    :size="size"
    :stroke-width="2.15"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
import {
  Beer,
  BookMarked,
  BookOpen,
  CalendarDays,
  Clock3,
  Coins,
  Compass,
  DoorOpen,
  Eye,
  Feather,
  Flame,
  FlaskConical,
  GraduationCap,
  Heart,
  Hourglass,
  House,
  Inbox,
  KeyRound,
  Landmark,
  LayoutGrid,
  Map as MapIcon,
  PencilLine,
  PhoneOff,
  Play,
  Plus,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  StickyNote,
  Sun,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-vue-next';
import type { Component } from 'vue';

const ICON_MAP = {
  hall: Landmark,
  mural: ScrollText,
  focus: Hourglass,
  calendar: CalendarDays,
  map: MapIcon,
  gate: DoorOpen,
  academy: GraduationCap,
  training: Swords,
  market: ShoppingBasket,
  home: House,
  more: LayoutGrid,
  search: Search,
  brain: Inbox,
  note: Feather,
  notes: StickyNote,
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
  plus: Plus,
  coin: Coins,
  clock: Clock3,
  flame: Flame,
  pencil: PencilLine,
  heart: Heart,
  sparkles: Sparkles,
  loot: KeyRound,
} satisfies Record<string, Component>;

export type PhoneIconName = keyof typeof ICON_MAP;

withDefaults(defineProps<{ name: PhoneIconName; size?: number; tone?: 'amber' | 'light' | 'ink' }>(), {
  size: 20,
  tone: 'amber',
});
</script>

<style scoped>
.ph-svg {
  display: block;
  flex: none;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.35));
}

.ph-svg.is-amber {
  fill: rgba(242, 198, 108, 0.24);
}

.ph-svg.is-light {
  fill: rgba(255, 236, 196, 0.24);
}

.ph-svg.is-ink {
  fill: rgba(146, 94, 38, 0.18);
  filter: none;
}
</style>
