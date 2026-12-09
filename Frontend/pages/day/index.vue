<template>
  <DayRoom />
</template>

<script setup lang="ts">
import DayRoom from '~/features/day/components/DayRoom.vue';

// o Gabinete do Dia é uma cena em tela cheia (como a Sala de Campanhas): sem o layout padrão
definePageMeta({ layout: false });
</script>
