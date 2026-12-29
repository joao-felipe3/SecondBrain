<template>
  <RoomWait v-if="isPhone === null" desktop="Calendar-expandido" phone="agenda-room" />
  <CalendarRoom v-else />
</template>

<script setup lang="ts">
import RoomWait from '~/components/phone/RoomWait.vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import CalendarRoom from '~/features/calendar/components/CalendarRoom.vue';

// cena em tela cheia, como o saguão e as outras salas: sem o layout padrão
definePageMeta({ layout: false });

const { isPhone } = usePhoneLayout();
</script>
