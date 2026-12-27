<!-- A janela da Torre de Vigília, por cima de qualquer sala. O que ela mostra só existe (e só carrega) enquanto está aberta. -->
<template>
  <Teleport to="body">
    <Transition name="paper-sheet">
      <div v-if="drawerOpen" class="sheet-overlay" @click.self="closeDrawer">
        <VigilTower />
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { useMonitoring } from '~/composables/useMonitoring';
import VigilTower from '~/features/monitoring/components/VigilTower.vue';

const { drawerOpen, closeDrawer } = useMonitoring();
</script>

<style scoped src="~/assets/css/sheet-frame.css"></style>
<style scoped>
.sheet-overlay {
  z-index: 2500;
}
</style>
