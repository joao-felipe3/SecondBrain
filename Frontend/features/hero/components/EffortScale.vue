<template>
  <!-- o esforço de 1 a 10: um toque responde -->
  <div>
    <div class="scale">
      <button
        v-for="n in 10"
        :key="n"
        type="button"
        class="step"
        :aria-label="`Esforço ${n} de 10`"
        @click="emit('rate', n)"
      >
        {{ n }}
      </button>
    </div>
    <p class="ends" aria-hidden="true"><span>quase nada</span><span>me esgotou</span></p>
  </div>
</template>

<script setup lang="ts">
const emit = defineEmits<{ rate: [value: number] }>();
</script>

<style scoped>
.scale {
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  gap: 4px;
}

.step {
  min-width: 0;
  min-height: 2.4rem;
  padding: 0;
  font: inherit;
  font-size: 0.95rem;
  font-weight: 700;
  color: #35190a;
  background: rgba(255, 248, 228, 0.6);
  border: 1px solid rgba(106, 69, 32, 0.55);
  border-radius: 7px;
  cursor: pointer;
}

.step:hover {
  background: #f3d27a;
}

.step:focus-visible {
  outline: 2px solid #6a4520;
  outline-offset: 1px;
}

.ends {
  display: flex;
  justify-content: space-between;
  margin: 4px 0 0;
  font-size: 0.75rem;
  color: #5a3510;
}

@media (max-width: 480px) {
  .scale {
    grid-template-columns: repeat(5, 1fr);
  }
}
</style>
