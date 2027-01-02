<!-- A caixa de marcar das listas do Mercado, com o alvo do tamanho do dedo. -->
<template>
  <button
    type="button"
    role="checkbox"
    class="mk-check"
    :aria-checked="on"
    :aria-label="label"
    @click="$emit('toggle', !on)"
  >
    <i>
      <svg v-if="on" viewBox="0 0 16 14" aria-hidden="true"><path d="M2 7.500L6 11.500L14 2" /></svg>
    </i>
  </button>
</template>

<script setup lang="ts">
import './PhoneMarket.css';

defineProps<{ on: boolean; label: string }>();
defineEmits<{ toggle: [on: boolean] }>();
</script>
