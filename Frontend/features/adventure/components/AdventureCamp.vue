<template>
  <!-- acampamento da pausa: o que o foco rendeu, a cena e, quando houver, a escolha -->
  <section v-if="view?.quest && view.camp" class="camp" aria-label="Acampamento">
    <header class="camp-head">
      <h3>{{ view.camp.scene?.title ?? 'Acampamento' }}</h3>
      <span>Floresta {{ Math.min(view.focusDone, view.length) }}/{{ view.length }}</span>
    </header>
    <p v-if="view.camp.scene" class="camp-text">{{ view.camp.scene.text }}</p>
    <p class="camp-loot">+{{ view.camp.herbsGained }} ervas de mana</p>

    <div v-if="view.decision" class="camp-choices">
      <button
        v-for="option in view.decision.options"
        :key="option.id"
        type="button"
        class="camp-btn"
        :disabled="busy || !option.available"
        @click="decide(option.id)"
      >
        {{ option.label }}
        <small v-if="option.herbs">{{ option.herbs > 0 ? '+' : '' }}{{ option.herbs }} ervas</small>
        <small v-if="option.risky">dado {{ option.target }}+</small>
      </button>
      <button type="button" class="camp-btn camp-btn--quiet" :disabled="busy" @click="decide(null)">
        Pular
      </button>
      <button
        v-if="!view.lampLit"
        type="button"
        class="camp-btn camp-btn--quiet"
        :disabled="busy || view.herbs < LAMP_COST"
        @click="lightLamp"
      >
        Acender a lamparina ({{ LAMP_COST }} ervas)
      </button>
    </div>

    <p v-else-if="view.camp.outcome" class="camp-outcome" role="status">
      <strong v-if="view.camp.outcome.roll">Dado: {{ view.camp.outcome.roll }}.</strong>
      {{ view.camp.outcome.text }}
    </p>

    <div v-if="view.camp.focus >= view.length && view.ending" class="camp-ending">
      <p>{{ view.ending.text }}</p>
      <p class="camp-loot">Relíquia: {{ view.ending.relic }}</p>
    </div>

    <footer class="camp-bag">
      <span>Ervas: {{ view.herbs }}</span>
      <span>Poções: {{ view.potions }}</span>
      <button type="button" class="camp-btn" :disabled="busy || view.herbs < POTION_COST" @click="brew">
        Preparar poção ({{ POTION_COST }})
      </button>
      <button type="button" class="camp-btn" :disabled="busy || view.potions < 1" @click="drink">
        Beber poção
      </button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { useAdventure } from '~/features/adventure/composables/useAdventure';

// os mesmos custos das regras do servidor, que são quem decide
const LAMP_COST = 3;
const POTION_COST = 3;

const { view, busy, load, decide, lightLamp, brew, drink } = useAdventure();

// o servidor abre o acampamento logo depois de gravar a sessão: pergunta de novo por alguns segundos
let timers: number[] = [];
onMounted(() => {
  void load();
  timers = [1500, 5000].map((ms) => window.setTimeout(() => void load(), ms));
});
onBeforeUnmount(() => timers.forEach((id) => window.clearTimeout(id)));
</script>

<style scoped>
.camp {
  box-sizing: border-box;
  width: min(560px, 92vw);
  padding: 0.9rem 1.1rem;
  overflow-y: auto;
  border: 1px solid hsla(42, 70%, 60%, 0.55);
  border-radius: 12px;
  color: #3a1d0a;
  background: linear-gradient(180deg, #f6e7c4, #e9d2a0);
  box-shadow: 0 0 0 3px rgba(10, 6, 4, 0.6);
  text-align: left;
}
.camp-head,
.camp-bag {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.camp-head h3 {
  margin: 0;
  font-family: 'IM Fell English SC', Georgia, serif;
}
.camp-head span,
.camp-bag {
  font-size: 0.82rem;
}
.camp-bag {
  justify-content: flex-start;
  margin-top: 0.7rem;
  padding-top: 0.6rem;
  border-top: 1px solid rgba(90, 58, 28, 0.35);
}
.camp-text,
.camp-outcome {
  margin: 0.5rem 0;
  line-height: 1.4;
}
.camp-loot {
  margin: 0.3rem 0;
  font-weight: 700;
}
.camp-choices {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.camp-btn {
  padding: 0.35rem 0.75rem;
  border: 1px solid #5a3a1c;
  border-radius: 8px;
  color: #f6e7c4;
  background: #5a3a1c;
  cursor: pointer;
}
.camp-btn small {
  margin-left: 0.35rem;
  opacity: 0.85;
}
.camp-btn--quiet {
  color: #3a1d0a;
  background: transparent;
}
.camp-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
