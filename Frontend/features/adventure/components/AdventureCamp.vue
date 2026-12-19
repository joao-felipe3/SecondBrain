<template>
  <!-- acampamento da pausa: a conversa da cena, depois a escolha e o resultado -->
  <section v-if="view?.quest && view.camp" class="camp" aria-label="Acampamento">
    <header class="camp-head">
      <h3>{{ view.camp.scene?.title ?? 'Acampamento' }}</h3>
      <span>Floresta {{ Math.min(view.focusDone, view.length) }}/{{ view.length }}</span>
      <button type="button" class="camp-btn camp-btn--quiet" @click="showMap = !showMap">
        {{ showMap ? 'Fechar mapa' : 'Mapa' }}
      </button>
    </header>

    <AdventureMap v-if="showMap" :view="view" />

    <div v-else-if="line" class="camp-talk" :class="`is-${line.who}`">
      <img
        v-if="face"
        :key="line.who"
        class="camp-face"
        :class="{ 'is-unseen': unseen }"
        :src="`/sprites/adventure/portraits/${face}.webp`"
        alt=""
      />
      <div class="camp-say" aria-live="polite">
        <strong v-if="SPEAKERS[line.who].name" class="camp-name">
          {{ SPEAKERS[line.who].name }}
        </strong>
        <p>{{ line.text }}</p>
      </div>
    </div>

    <div v-if="talking" class="camp-choices">
      <button type="button" class="camp-btn" @click="next">Continuar ▸</button>
      <button type="button" class="camp-btn camp-btn--quiet" @click="hearAll">Pular conversa</button>
    </div>

    <template v-else>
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
          <small v-else-if="option.risky === false">sem risco</small>
        </button>
        <button type="button" class="camp-btn camp-btn--quiet" :disabled="busy" @click="decide(null)">
          Deixar passar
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

      <p v-if="ending" class="camp-loot">Relíquia: {{ ending.relic }}</p>
    </template>

    <footer class="camp-bag">
      <span class="camp-item">
        <img :src="HERB_ICON" alt="" width="24" height="19" />
        Ervas: {{ view.herbs }}
      </span>
      <span class="camp-item">
        <img :src="POTION_ICON" alt="" width="18" height="23" />
        Poções: {{ view.potions }}
      </span>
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
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import AdventureMap from '~/features/adventure/components/AdventureMap.vue';
import { useAdventure, type Speaker } from '~/features/adventure/composables/useAdventure';

const HERB_ICON = '/sprites/adventure/erva-mana.png';
const POTION_ICON = '/sprites/adventure/pocao.png';
// os mesmos custos das regras do servidor, que são quem decide
const LAMP_COST = 3;
const POTION_COST = 3;
// Nara é só uma voz na névoa até alguém ir atrás dela: o retrato aparece em silhueta
const NARA_HEARD_DECISION = 'voice';

// o arquivo do retrato; o narrador e a irmã de Tomé falam sem um
const SPEAKERS: Record<Speaker, { name: string; portrait?: string }> = {
  narrador: { name: '' },
  agda: { name: 'Mestra Agda', portrait: 'agda' },
  brasa: { name: 'Brasa', portrait: 'brasa' },
  rapaz: { name: 'Rapaz da vila', portrait: 'rapaz' },
  tome: { name: 'Tomé', portrait: 'rapaz' },
  irma: { name: 'A irmã de Tomé' },
  goblin: { name: 'Goblin magro', portrait: 'goblin' },
  bram: { name: 'Bram', portrait: 'bram' },
  nara: { name: 'Nara', portrait: 'nara' },
  grolm: { name: 'Grolm', portrait: 'grolm' },
};

const { view, busy, heard, load, decide, lightLamp, brew, drink } = useAdventure();
const showMap = ref(false);

/** o final só entra na conversa do acampamento que fechou a região */
const ending = computed(() => {
  const data = view.value;
  return data?.camp && data.camp.focus >= data.length ? data.ending : null;
});
const lines = computed(() => [
  ...(view.value?.camp?.scene?.lines ?? []),
  ...(ending.value?.lines ?? []),
]);
/** quantas falas já passaram neste acampamento; vale para o painel e para a tela de foco */
const index = computed(() => {
  const focus = view.value?.camp?.focus ?? 0;
  const at = heard.value.focus === focus ? heard.value.line : 0;
  return Math.max(0, Math.min(at, lines.value.length - 1));
});
const line = computed(() => lines.value[index.value] ?? null);
const face = computed(() => line.value && SPEAKERS[line.value.who].portrait);
const talking = computed(() => index.value < lines.value.length - 1);
const unseen = computed(
  () => line.value?.who === 'nara' && view.value?.camp?.decision === NARA_HEARD_DECISION,
);

function go(to: number) {
  heard.value = { focus: view.value?.camp?.focus ?? 0, line: to };
}
const next = () => go(index.value + 1);
const hearAll = () => go(lines.value.length - 1);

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
  width: 100%;
  padding: 0.8rem 1.1rem;
  overflow-y: auto;
  border: 2px solid #8a6231;
  border-radius: 12px;
  color: #3a1d0a;
  background: linear-gradient(180deg, #f6e7c4, #e9d2a0);
  box-shadow:
    0 0 0 3px rgba(10, 6, 4, 0.7),
    0 14px 40px rgba(0, 0, 0, 0.5);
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
.camp-item {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
.camp-item img {
  image-rendering: pixelated;
}
.camp-bag {
  justify-content: flex-start;
  margin-top: 0.6rem;
  padding-top: 0.5rem;
  border-top: 1px solid rgba(90, 58, 28, 0.35);
}
.camp-talk {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  min-height: 112px;
  margin: 0.5rem 0;
}
.camp-face {
  flex: none;
  width: clamp(72px, 14vh, 128px);
  aspect-ratio: 1;
  border: 2px solid #8a6231;
  border-radius: 10px;
  background: radial-gradient(circle at 50% 35%, #7a5230, #2b190d);
  object-fit: cover;
  animation: camp-enter 0.25s ease-out;
}
.camp-say {
  min-width: 0;
}
.camp-face.is-unseen {
  filter: brightness(0.15);
}
.camp-say p {
  margin: 0.2rem 0 0;
  font-size: 1.1rem;
  line-height: 1.4;
}
.camp-name {
  font-family: 'IM Fell English SC', Georgia, serif;
  color: #7c2a0e;
}
.camp-talk.is-narrador .camp-say p {
  font-style: italic;
}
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
@keyframes camp-enter {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .camp-face {
    animation: none;
  }
}
</style>
