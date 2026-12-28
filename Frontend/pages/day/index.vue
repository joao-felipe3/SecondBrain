<template>
  <RoomWait v-if="isPhone === null" desktop="Day-expandido" phone="day-room" />
  <DayRoom v-else />
</template>

<script setup lang="ts">
import RoomWait from '~/components/phone/RoomWait.vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import DayRoom from '~/features/day/components/DayRoom.vue';

// o Gabinete do Dia é uma cena em tela cheia (como a Sala de Campanhas): sem o layout padrão
definePageMeta({ layout: false });

const { isPhone } = usePhoneLayout();
</script>
