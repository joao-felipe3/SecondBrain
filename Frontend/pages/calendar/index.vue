<template>
  <CalendarRoom />
</template>

<script setup lang="ts">
import CalendarRoom from '~/features/calendar/components/CalendarRoom.vue';

// a Sala de Campanhas é uma cena em tela cheia (como o saguão e a biblioteca): sem o layout padrão
definePageMeta({ layout: false });
</script>
