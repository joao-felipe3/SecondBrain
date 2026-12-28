<template>
  <NuxtLink
    to="/city"
    class="city-map-access"
    aria-label="Abrir mapa de Athenodora"
    title="Mapa da cidade"
  >
    <PhoneIcon name="map" :size="20" />
    <span>Mapa</span>
  </NuxtLink>
</template>

<script setup lang="ts">
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
</script>

<style scoped>
.city-map-access {
  position: fixed;
  z-index: 30;
  top: max(0.75rem, env(safe-area-inset-top, 0px));
  right: max(0.75rem, env(safe-area-inset-right, 0px));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  min-width: 44px;
  min-height: 44px;
  padding: 0.45rem 0.75rem;
  border: 1px solid hsl(38, 62%, 56%);
  border-radius: 999px;
  background: hsl(24, 44%, 19%);
  color: hsl(42, 78%, 86%);
  font: 700 0.85rem/1 var(--font-guild-body, sans-serif);
  text-decoration: none;
  box-shadow: 0 2px 10px rgb(0 0 0 / 35%);
}

.city-map-access:hover,
.city-map-access:focus-visible {
  background: hsl(28, 50%, 29%);
  color: #fff;
}

.city-map-access:focus-visible {
  outline: 2px solid hsl(42, 85%, 65%);
  outline-offset: 2px;
}
</style>
