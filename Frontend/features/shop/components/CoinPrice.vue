<template>
  <!-- Preço com a moeda do balcão da Taverna. -->
  <span class="coin-price">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.6" fill="#ab5a26" stroke="#3e1204" stroke-width="1.6" />
      <circle cx="12" cy="11.4" r="8.6" fill="#fbb03e" stroke="#d9862c" stroke-width="1.4" />
      <path
        d="M12 6.4 13.5 10l3.7.3-2.8 2.4.9 3.6L12 14.3l-3.3 2 .9-3.6-2.8-2.4 3.7-.3z"
        fill="#ab5a26"
      />
      <path d="M5.9 9.2A6.6 6.6 0 0 1 9.4 5.6" fill="none" stroke="#ffe3a0" stroke-width="1.4" />
    </svg>
    <template v-if="price !== undefined">
      <b>{{ price.toLocaleString('pt-BR') }}</b>
      <span class="coin-unit">{{ price === 1 ? 'moeda' : 'moedas' }}</span>
    </template>
  </span>
</template>

<script setup lang="ts">
/** Sem `price`, mostra só a moeda. */
defineProps<{ price?: number }>();
</script>

<style scoped>
.coin-price {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 0.35rem;
  white-space: nowrap;
}

.coin-price svg {
  width: 1.5rem;
  height: 1.5rem;
}

.coin-price b {
  font-size: 1.4rem;
  line-height: 1;
}

.coin-unit {
  font-size: 0.95rem;
}
</style>
