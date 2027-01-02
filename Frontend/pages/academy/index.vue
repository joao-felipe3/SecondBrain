<template>
  <!-- `?trilha=`: a página do projeto abre a trilha dele -->
  <AcademyHall :first-track-id="String($route.query.trilha ?? '')" />
</template>

<script setup lang="ts">
import AcademyHall from '~/features/academy/components/AcademyHall.vue';
</script>
