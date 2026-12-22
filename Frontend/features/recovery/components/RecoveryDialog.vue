<template>
  <!-- Quests de Recuperação (Fase 14, itens 20 a 22): escolher, seguir o guia e ver o que voltou -->
  <v-dialog
    :model-value="isOpen"
    max-width="480"
    :z-index="9500"
    scrim="rgba(8, 4, 2, 0.7)"
    @update:model-value="!$event && leave()"
  >
    <section v-if="isOpen" class="rec" aria-labelledby="rec-title">
      <header class="head">
        <h2 id="rec-title">{{ title }}</h2>
        <button type="button" class="close" aria-label="Fechar" @click="leave">✕</button>
      </header>

      <template v-if="result">
        <p class="lead" role="status">{{ resultText }}</p>
        <button type="button" class="btn is-primary" @click="leave">Voltar</button>
      </template>

      <template v-else-if="quest?.id === 'sigh'">
        <div class="orb-area" aria-hidden="true">
          <span class="orb" :class="`is-${phase}`"></span>
          <span v-if="left" class="count">{{ breathCount(elapsed) }}</span>
        </div>
        <p class="lead" aria-live="polite">{{ left ? BREATH_LABELS[phase] : 'Pronto' }}</p>
        <p class="note">Faltam {{ formatClock(left) }}</p>
        <button v-if="left" type="button" class="btn" @click="cancel">Parar</button>
        <button v-else type="button" class="btn is-primary" :disabled="busy" @click="complete">
          Concluir
        </button>
      </template>

      <template v-else-if="quest">
        <p class="clock" role="timer">{{ formatClock(left) }}</p>
        <p class="lead">
          {{ left ? 'Olhe para longe e deixe a vista abrir.' : 'Tempo cumprido. Que bom que você foi.' }}
        </p>
        <p v-if="left" class="note">Pode fechar esta janela: ela volta quando o tempo acabar.</p>
        <button type="button" class="btn is-primary" :disabled="left > 0 || busy" @click="complete">
          Terminei a caminhada
        </button>
        <button type="button" class="btn" @click="cancel">Desistir</button>
      </template>

      <template v-else>
        <ul class="quests">
          <li v-for="id in QUEST_IDS" :key="id">
            <button type="button" class="quest" @click="start(id)">
              <span class="icon" aria-hidden="true">{{ RECOVERY_QUEST_INFO[id].icon }}</span>
              <span class="text">
                <strong>{{ RECOVERY_QUEST_INFO[id].name }}</strong>
                <span>{{ RECOVERY_QUEST_INFO[id].about }}</span>
                <small v-if="view?.active && view.rewards.left && !view.rewards.nextAt">
                  Até +{{ view.quests[id].sanity }} de Sanidade e +{{ view.quests[id].energy }} de
                  Energia
                </small>
              </span>
            </button>
          </li>
        </ul>
        <p v-if="view?.active" class="note">{{ rewardsText(view.rewards) }}</p>
      </template>
    </section>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { formatClock } from '~/composables/usePomodoro';
import { useRecovery } from '~/composables/useRecovery';
import {
  BREATH_LABELS,
  RECOVERY_QUEST_INFO,
  breathCount,
  breathPhase,
  gainedText,
  rewardsText,
  type RecoveryQuestId,
  type RecoveryResult,
} from '~/composables/utils/recovery';

const QUEST_IDS: RecoveryQuestId[] = ['sigh', 'walk'];
const SECONDS: Record<RecoveryQuestId, number> = { sigh: 120, walk: 600 };

const { view, isOpen, quest, open, close, start, cancel, finish } = useRecovery();
const result = ref<RecoveryResult | null>(null);
const busy = ref(false);
const now = ref(Date.now());

const elapsed = computed(() =>
  quest.value ? Math.max(0, (now.value - quest.value.startedAt) / 1000) : 0,
);
const left = computed(() =>
  quest.value ? Math.max(0, Math.ceil(SECONDS[quest.value.id] - elapsed.value)) : 0,
);
const phase = computed(() => breathPhase(elapsed.value));
const title = computed(() =>
  quest.value ? RECOVERY_QUEST_INFO[quest.value.id].name : 'Quests de Recuperação',
);
const resultText = computed(() =>
  result.value?.rewarded
    ? `Bem descansado: ${gainedText(result.value.gained)}.`
    : 'Descanso feito. Desta vez sem prêmio, mas o corpo agradece.',
);

async function complete() {
  if (busy.value) return;
  busy.value = true;
  result.value = await finish();
  busy.value = false;
}

/** Fechar interrompe o suspiro; a caminhada continua com a janela fechada. */
function leave() {
  if (quest.value?.id === 'sigh') cancel();
  result.value = null;
  close();
}

let timer: ReturnType<typeof setInterval> | null = null;
const stop = () => {
  if (timer) clearInterval(timer);
  timer = null;
};
watch(
  quest,
  (active) => {
    stop();
    now.value = Date.now();
    if (!active) return;
    timer = setInterval(() => (now.value = Date.now()), 250);
    // a caminhada terminou com o app fechado
    if (!left.value && !isOpen.value) open();
  },
  { immediate: true },
);
watch(left, (seconds, before) => {
  if (seconds || !before || !quest.value) return;
  if (quest.value.id === 'sigh') void complete();
  else if (!isOpen.value) open();
});
onBeforeUnmount(stop);
</script>

<style scoped>
.rec {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 20px 20px;
  color: #35190a;
  background: radial-gradient(ellipse at top left, #f7dfae 0%, #e7c582 100%);
  border: 2.5px solid #6a4520;
  border-radius: 14px;
  box-shadow: 0 12px 30px rgba(10, 4, 0, 0.45);
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.head h2 {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.15rem;
}

.close {
  width: 2.5rem;
  height: 2.5rem;
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}

.lead {
  margin: 0;
  font-size: 1.05rem;
  text-align: center;
}

.note {
  margin: 0;
  font-size: 0.85rem;
  text-align: center;
  color: #5a3510;
}

.clock {
  margin: 8px 0 0;
  font-size: 3rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.quests {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.quest {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px;
  font: inherit;
  color: inherit;
  text-align: left;
  background: rgba(255, 248, 228, 0.6);
  border: 1px solid rgba(106, 69, 32, 0.55);
  border-radius: 10px;
  cursor: pointer;
}

.quest:hover {
  background: #f3d27a;
}

.icon {
  font-size: 1.8rem;
}

.text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.9rem;
}

.text strong {
  font-size: 1rem;
}

.btn {
  align-self: center;
  min-height: 2.6rem;
  padding: 4px 20px;
  font: inherit;
  font-weight: 700;
  color: #35190a;
  background: none;
  border: 1.5px solid #6a4520;
  border-radius: 9px;
  cursor: pointer;
}

.btn.is-primary {
  color: #fdf0cf;
  background: #6a3412;
}

.btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.btn:focus-visible,
.quest:focus-visible,
.close:focus-visible {
  outline: 2px solid #6a3412;
  outline-offset: 2px;
}

.orb-area {
  display: grid;
  place-items: center;
  height: 230px;
}

/* a contagem fica por cima da esfera, sem crescer com ela */
.orb,
.count {
  grid-area: 1 / 1;
}

.count {
  z-index: 1;
  font-size: 2rem;
  font-weight: 700;
}

/* o tamanho acompanha o ar: enche em duas etapas e esvazia devagar */
.orb {
  width: 200px;
  height: 200px;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #fff4c2 0%, #f0b94a 45%, #a95f1c 100%);
  transform: scale(0.4);
}

.orb.is-inhale {
  transform: scale(0.85);
  transition: transform 3s ease-out;
}

.orb.is-top-up {
  transform: scale(1);
  transition: transform 1s ease-out;
}

.orb.is-exhale {
  transform: scale(0.4);
  transition: transform 6s ease-in-out;
}

@media (prefers-reduced-motion: reduce) {
  .orb,
  .orb.is-inhale,
  .orb.is-top-up,
  .orb.is-exhale {
    transition: none;
  }
}
</style>
