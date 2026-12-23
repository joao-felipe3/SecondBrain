<template>
  <RoomWait v-if="isPhone === null" desktop="Entrada-expandida" phone="hall" />
  <PhoneHall v-else-if="isPhone" />
  <HallRoom v-else />
</template>

<script setup lang="ts">
import RoomWait from '~/components/phone/RoomWait.vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import HallRoom from '~/features/hall/components/HallRoom.vue';
import PhoneHall from '~/features/hall/components/PhoneHall.vue';

definePageMeta({
  layout: false,
});

const { isPhone } = usePhoneLayout();
</script>
