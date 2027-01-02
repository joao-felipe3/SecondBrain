<!-- O alto de uma página da Cozinha aberta no celular, enquanto ela não tem desenho próprio: o nome e a volta à Casa. -->
<template>
  <header class="house-back">
    <button type="button" aria-label="Voltar à Casa" @click="$emit('close')">‹</button>
    <h1>{{ title }}</h1>
  </header>
</template>

<script setup lang="ts">
import { useBackButton } from '~/composables/ui/useBackButton';

defineProps<{ title: string }>();
const emit = defineEmits<{ close: [] }>();
useBackButton(() => emit('close'));
</script>

<style scoped>
.house-back {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  padding-top: env(safe-area-inset-top, 0px);
  color: #ffe9bd;
}

.house-back button {
  width: 44px;
  height: 44px;
  border: 1.5px solid #c99748;
  border-radius: 50%;
  background: #2c170a;
  color: inherit;
  font-size: 1.4rem;
  line-height: 1;
  text-align: center;
}

.house-back h1 {
  margin: 0;
  font: 400 1.3rem/1.2 var(--font-guild-title);
}
</style>
