<!-- Uma linha das listas do Quarto: o toque abre a folha dela; o botão do lado, quando há, resolve ali mesmo. -->
<template>
  <li>
    <button type="button" class="rp-row" @click="$emit('open')">
      <PhoneRoomIcon v-if="icon" :name="icon" />
      <span>
        <strong>{{ title }}</strong>
        <small v-if="tag || line"
          ><em v-if="tag">{{ tag }}</em
          >{{ line }}</small
        >
      </span>
      <i v-if="!$slots.default" aria-hidden="true">›</i>
    </button>
    <slot />
  </li>
</template>

<script setup lang="ts">
import PhoneRoomIcon, { type RoomIcon } from './PhoneRoomIcon.vue';

defineProps<{ title: string; line?: string; tag?: string; icon?: RoomIcon }>();
defineEmits<{ open: [] }>();
</script>
