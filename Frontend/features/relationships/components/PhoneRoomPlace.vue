<!-- Um lugar do Quarto aberto no celular. -->
<template>
  <component :is="PLACES[place]" :vault="vault" :person="person" @close="$emit('close')" />
</template>

<script setup lang="ts">
import type { Component } from 'vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { RoomPlace } from '../phoneRoom';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomCare from './PhoneRoomCare.vue';
import PhoneRoomDates from './PhoneRoomDates.vue';
import PhoneRoomGifts from './PhoneRoomGifts.vue';
import PhoneRoomJournal from './PhoneRoomJournal.vue';
import PhoneRoomMap from './PhoneRoomMap.vue';
import PhoneRoomTopics from './PhoneRoomTopics.vue';

defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  place: RoomPlace;
}>();
defineEmits<{ close: [] }>();

const PLACES: Record<RoomPlace, Component> = {
  capture: PhoneRoomTopics,
  map: PhoneRoomMap,
  care: PhoneRoomCare,
  gifts: PhoneRoomGifts,
  dates: PhoneRoomDates,
  journal: PhoneRoomJournal,
};
</script>

<style src="./PhoneRoomPages.css"></style>
