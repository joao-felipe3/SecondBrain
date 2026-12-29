<template>
  <RoomWait v-if="isPhone === null" desktop="Shop-expandido" phone="tavern-room" />
  <ShopRoom v-else />
</template>

<script setup lang="ts">
import RoomWait from '~/components/phone/RoomWait.vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import ShopRoom from '~/features/shop/components/ShopRoom.vue';

// cena em tela cheia, como o saguão e as outras salas: sem o layout padrão
definePageMeta({ layout: false });

const { isPhone } = usePhoneLayout();
</script>
