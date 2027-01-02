<template>
  <NuxtLink
    v-if="visible"
    to="/city"
    class="city-map-access"
    :class="{ 'on-gate': onGatePage }"
    aria-label="Abrir mapa de Athenodora"
    title="Mapa da cidade"
  >
    <PhoneIcon name="map" :size="20" />
    <span class="city-map-label">Mapa</span>
  </NuxtLink>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue';
import { routeLocationKey } from 'vue-router';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import { useFocusMode } from '~/composables/ui/useFocusMode';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';

const { isFocusMode } = useFocusMode();
const { isPhone } = usePhoneLayout();
const route = inject(routeLocationKey, null);
const pagePath = computed(() => route?.path?.toLowerCase().replace(/\/+$/, '') || '');
const onMapPage = computed(() => pagePath.value === '/city');
// o Portão e a Academia têm a própria volta ao mapa, e o botão flutuante cobria o conteúdo; o Campo de Treino, a Casa e o Mercado, só no celular
const onGatePage = computed(
  () =>
    ['/city/gate', '/academy'].includes(pagePath.value) ||
    (isPhone.value === true && ['/training', '/home', '/home/room', '/market'].includes(pagePath.value)),
);
const visible = computed(() => !isFocusMode.value && !onMapPage.value);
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
  box-sizing: border-box;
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

/* No celular fica acima da PhoneBar, no canto inferior direito, sem disputar o topo com Vigília/Filtros */
@media (max-width: 600px) {
  .city-map-access {
    top: auto;
    bottom: calc(var(--phone-bar, 4.5rem) + env(safe-area-inset-bottom, 0px) + 0.75rem);
    right: max(0.75rem, env(safe-area-inset-right, 0px));
    width: 44px;
    height: 44px;
    padding: 0;
  }

  .city-map-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    clip-path: inset(50%);
  }
}
/* com uma janela aberta, o botão ficava por cima dela e cobria os botões do rodapé */
.city-map-access.on-gate,
body:has([aria-modal='true']) .city-map-access {
  display: none;
}
</style>
