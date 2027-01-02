<!-- O que já passou de um lugar, numa folha: o toque abre o item. -->
<template>
  <PhoneRoomSheet :vault="vault" :title="title" @close="$emit('close')">
    <ul v-if="items.length" class="rp-list">
      <PhoneRoomRow
        v-for="item in items"
        :key="item.id"
        :icon="icon"
        :title="item.title"
        :line="item.line"
        @open="$emit('open', item.id)"
      />
    </ul>
    <p v-else class="lf-text">Nada por aqui ainda.</p>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { RoomIcon } from './PhoneRoomIcon.vue';
import PhoneRoomRow from './PhoneRoomRow.vue';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  title: string;
  icon: RoomIcon;
  items: Array<{ id: string; title: string; line: string }>;
}>();
defineEmits<{ close: []; open: [id: string] }>();
</script>
