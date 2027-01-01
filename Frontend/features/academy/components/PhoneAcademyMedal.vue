<!-- Medalhão de latão com um objeto do salão pintado (a tira sai de scripts/phone-art.py, nesta mesma ordem). -->
<template>
  <i class="medal" :style="{ '--i': MEDALS.indexOf(name) }" aria-hidden="true" />
</template>

<script lang="ts">
const MEDALS = ['map', 'books', 'page', 'sage', 'scrolls', 'quill', 'tree', 'globe', 'owl'] as const;
export type MedalName = (typeof MEDALS)[number];
</script>

<script setup lang="ts">
defineProps<{ name: MedalName }>();
</script>

<style scoped>
.medal {
  flex: none;
  width: var(--medal, 44px);
  height: var(--medal, 44px);
  border-radius: 50%;
  background: url(/imagens/phone/academy-medals.webp) calc(var(--i) * 100% / 8) 0 / 900% 100%;
  box-shadow:
    0 0 0 1.5px #3a1d0b,
    0 0 0 4px #c99748,
    0 0 0 5.2px #3a1d0b,
    0 3px 6px 4px #0005;
}
</style>
