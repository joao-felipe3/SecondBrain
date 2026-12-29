<!-- Os ícones da Torre no celular: um por assunto e um por lista de distração. Só enfeite. -->
<template>
  <span class="vigil-ico" aria-hidden="true">
    <svg viewBox="0 0 24 24"><path :d="PATHS[name]" /></svg>
  </span>
</template>

<script setup lang="ts">
import type { DopamineCategoryId, MonitoringTopic } from '~/composables/useMonitoring';

export type VigilIconName = MonitoringTopic | DopamineCategoryId | 'allowed' | 'lantern';

defineProps<{ name: VigilIconName }>();

const PATHS: Record<VigilIconName, string> = {
  sources: 'M12 3l9 16H3zM12 10v4M12 17v.5',
  schedule: 'M12 4a8 8 0 1 0 .1 0zM12 8v4l3 2',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  contract: 'M7 3h8l4 4v14H7zM15 3v4h4M10 14l2 2 4-4',
  ifthen: 'M6 4v6a4 4 0 0 0 4 4h8M14 10l4 4-4 4',
  signals: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 9a3 3 0 1 0 .1 0z',
  social: 'M4 5h16v11H9l-5 4zM8 10h8',
  'short-video': 'M8 5l11 7-11 7z',
  games:
    'M7 8h10a4 4 0 0 1 4 4v4a2 2 0 0 1-4 1l-2-2H9l-2 2a2 2 0 0 1-4-1v-4a4 4 0 0 1 4-4zM8 10v4M6 12h4M16 11v.2M17 13v.2',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-3 2M7 9h7M7 13h7M7 16h4',
  shopping: 'M4 9h16l-2 10H6zM8 9l3-5M16 9l-3-5',
  allowed: 'M12 3l8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6zM9 12l2 2 4-4',
  lantern: 'M9 7h6l2 11H7zM8 18h8v3H8zM10 7V5a2 2 0 0 1 4 0v2M12 11v4',
};
</script>

<style scoped>
.vigil-ico {
  display: grid;
  flex: none;
  place-items: center;
}

svg {
  width: 56%;
  height: 56%;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
