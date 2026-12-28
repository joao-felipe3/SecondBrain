<template>
  <RoomWait v-if="isPhone === null" desktop="Chronicles-expandido" phone="chronicles-room" />
  <PhoneChronicles v-else-if="isPhone" />
  <ChroniclesRoom v-else />
</template>

<script setup lang="ts">
import RoomWait from '~/components/phone/RoomWait.vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import ChroniclesRoom from '~/features/chronicles/components/ChroniclesRoom.vue';
import PhoneChronicles from '~/features/chronicles/components/PhoneChronicles.vue';

const { isPhone } = usePhoneLayout();
</script>
