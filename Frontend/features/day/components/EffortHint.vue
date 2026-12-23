<template>
  <!-- Previsão da missão selecionada (Fase 14, itens 17 e 18), com o acerto da pessoa ao lado -->
  <div class="forecast" role="group" aria-label="Custo previsto da missão">
    <span aria-live="polite">
      Deve gastar <strong>{{ forecast.cost }}</strong> de Energia (esforço {{ rpeText(forecast.rpe) }} de
      10)
    </span>
    <span class="acts">
      <button type="button" class="act" :disabled="busy" @click="$emit('nudge', 'lighter')">
        Mais leve
      </button>
      <button type="button" class="act" :disabled="busy" @click="$emit('nudge', 'heavier')">
        Mais pesada
      </button>
      <WhyLink id="effort-forecast" />
    </span>
  </div>
</template>

<script setup lang="ts">
import WhyLink from '~/components/shared/WhyLink.vue';
import { rpeText } from '~/composables/utils/effort';
import type { NudgeDirection } from '~/features/day/composables/useDayEffort';

defineProps<{ forecast: { rpe: number; cost: number }; busy: boolean }>();
defineEmits<{ (e: 'nudge', direction: NudgeDirection): void }>();
</script>

<style scoped>
.forecast {
  position: absolute;
  left: 50%;
  bottom: 18px;
  z-index: 2290;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.35rem 0.9rem;
  width: max-content;
  max-width: calc(100vw - 24px);
  box-sizing: border-box;
  padding: 0.45rem 0.9rem;
  transform: translateX(-50%);
  border: 1px solid #8a5a10;
  border-radius: 0.5rem;
  background: rgba(30, 12, 4, 0.92);
  color: #f3dcaa;
  font-size: 0.9rem;
}

.acts {
  display: flex;
  gap: 0.4rem;
}

.act {
  min-height: 2rem;
  padding: 0.15rem 0.7rem;
  border: 1px solid #c8923a;
  border-radius: 0.3rem;
  background: none;
  color: #fde68a;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.act:disabled {
  opacity: 0.5;
}

/* no celular, acima do botão preso e da barra de baixo */
html.is-phone .forecast {
  position: fixed;
  bottom: calc(var(--phone-bar) + 72px);
}

html.is-phone .act {
  min-height: 2.75rem;
}
</style>
