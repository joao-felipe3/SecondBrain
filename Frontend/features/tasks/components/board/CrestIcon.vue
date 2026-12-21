<template>
  <img
    :src="crestSrc"
    :alt="crestAlt"
    class="crest-img"
    loading="lazy"
    decoding="async"
    draggable="false"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  kind: 'quest' | 'boss' | 'habit' | 'upkeep';
}>();

const crestMap: Record<'quest' | 'boss' | 'habit' | 'upkeep', { src: string; alt: string }> = {
  quest: { src: '/imagens/mural/crest-quest.png', alt: 'Brasão de Quest' },
  boss: { src: '/imagens/mural/crest-boss.png', alt: 'Brasão de Chefe de Fase' },
  habit: { src: '/imagens/mural/crest-habit.png', alt: 'Brasão de Hábito' },
  upkeep: { src: '/imagens/mural/crest-upkeep.png', alt: 'Brasão de Manutenção' },
};

const crestSrc = computed(() => crestMap[props.kind].src);
const crestAlt = computed(() => crestMap[props.kind].alt);
</script>

<style scoped>
.crest-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 1px 2px rgba(45, 22, 6, 0.28));
  pointer-events: none;
  user-select: none;
}
</style>
