<!-- O desenho pequeno, num disco de papel, que abre cada linha das listas do Quarto. -->
<template>
  <span class="rp-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24"><path v-for="line in LINES[name]" :key="line" :d="line" /></svg>
  </span>
</template>

<script lang="ts">
const LINES = {
  chat: ['M4 5h16v11H11l-4 4v-4H4z'],
  star: ['M12 3.5l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 17l-5.4 3 1.2-6-4.5-4.2 6.1-.7z'],
  flag: ['M6 21V4h11l-2 4 2 4H6'],
  gift: ['M4 9h16v4H4zM6 13v8h12v-8M12 9v12', 'M12 9C8 9 7 4 9.5 4S12 9 12 9s0-5 2.5-5S16 9 12 9'],
  day: ['M4 6h16v14H4zM4 10.5h16M8 3.5v4M16 3.5v4'],
  help: ['M12 20V9M12 9c0-4 3-5 7-5 0 4-3 6-7 6', 'M12 13c0-3-3-4-6.5-4 0 3.5 3 5 6.5 5M6 20h12'],
  heart: ['M12 20S4 15 4 9.5 10 4 12 8c2-4 8-4 8 1.5S12 20 12 20z'],
  leaf: ['M5 19C5 9 11 5 20 4c0 9-4 15-14 14M5 20L14 10'],
  person: ['M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4.5 21c0-5 3-6.5 7.5-6.5s7.5 1.5 7.5 6.5'],
  eye: [
    'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z',
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  ],
  again: ['M5 9a7.5 7.5 0 0 1 13.5-1M19 15a7.5 7.5 0 0 1-13.5 1M18.5 3v5h-5M5.5 21v-5h5'],
  pact: ['M4 5h16v14H4z', 'M8 12.5l3 3 5.5-6.5'],
} as const;
export type RoomIcon = keyof typeof LINES;
</script>

<script setup lang="ts">
defineProps<{ name: RoomIcon }>();
</script>
