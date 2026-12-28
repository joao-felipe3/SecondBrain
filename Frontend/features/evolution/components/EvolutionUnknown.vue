<!-- No lugar de um gráfico que enganaria: diz o que falta. -->
<template>
  <div class="evo-unknown">
    <strong>Ainda não sei</strong>
    <slot />
  </div>
</template>

<style scoped>
.evo-unknown {
  margin-top: 14px;
  padding: 26px 18px;
  border: 1px dashed var(--evo-line, #8a7a62);
  color: var(--evo-muted, #c9bfb6);
  text-align: center;
}

.evo-unknown strong {
  display: block;
  color: var(--evo-ink, #f5ecd6);
  font-size: 1.12rem;
}
</style>
