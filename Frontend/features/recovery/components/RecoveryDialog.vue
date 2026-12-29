<template>
  <!-- Quests de Recuperação (Fase 14, itens 20 a 22): escolher, seguir o guia e ver o que voltou -->
  <v-dialog
    :model-value="isOpen"
    :max-width="breathing ? undefined : 480"
    :fullscreen="breathing"
    :z-index="9500"
    scrim="rgba(8, 4, 2, 0.7)"
    @update:model-value="!$event && leave()"
  >
    <!-- o suspiro usa a mesma cena de respiração do aquecimento do foco -->
    <BreathingScene
      v-if="isOpen && breathing"
      role="group"
      aria-label="Suspiro fisiológico"
      title="Suspiro Fisiológico"
      hint="Olhe para a brasa central e siga o ar: duas inspirações e uma saída longa."
      :steps="BREATH_STEPS"
      :phase="left ? phase : ''"
      :label="left ? BREATH_LABELS[phase] : 'Pronto'"
      :sub="
        left ? `Fase: ${breathCount(elapsed)}s · Faltam ${formatClock(left)}` : 'Dois minutos cumpridos'
      "
      :progress="Math.min(1, elapsed / QUEST_SECONDS.sigh)"
    >
      <button v-if="left" type="button" class="vfe-btn" @click="quit">Parar</button>
      <button v-else type="button" class="vfe-btn" :disabled="busy" @click="complete">Concluir</button>
    </BreathingScene>

    <section v-else-if="isOpen" class="rec" aria-labelledby="rec-title">
      <header class="head">
        <h2 id="rec-title">{{ title }}</h2>
        <button type="button" class="close" aria-label="Fechar" @click="leave">✕</button>
      </header>

      <template v-if="result">
        <p class="lead" role="status">{{ resultText }}</p>
        <p v-if="checks[result.quest]" class="note">{{ checks[result.quest] }}</p>
        <button type="button" class="btn is-primary" @click="leave">Voltar</button>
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
        <button type="button" class="btn" @click="quit">Desistir</button>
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
        <p v-for="(text, id) in checks" :key="id" class="note">{{ text }}</p>
      </template>
    </section>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import BreathingScene from '~/components/shared/BreathingScene.vue';
import { formatClock } from '~/composables/usePomodoro';
import { useGameOn } from '~/composables/useGameSwitch';
import { useRecovery } from '~/composables/useRecovery';
import { useQuestClock } from '~/features/recovery/composables/useQuestClock';
import { checkQuests } from '~/composables/utils/recoveryCheck';
import {
  BREATH_LABELS,
  BREATH_STEPS,
  QUEST_SECONDS,
  RECOVERY_QUEST_INFO,
  breathCount,
  breathPhase,
  gainedText,
  rewardsText,
  type RecoveryQuestId,
  type RecoveryResult,
} from '~/composables/utils/recovery';

const QUEST_IDS: RecoveryQuestId[] = ['sigh', 'walk'];

const { view, isOpen, quest, direct, open, close, start, cancel, finish } = useRecovery();
const { elapsed, left } = useQuestClock();
const gameOn = useGameOn();
const result = ref<(RecoveryResult & { quest: RecoveryQuestId }) | null>(null);
/** O que a pulseira viu das quests recentes; chega atrasado, então é lido de novo a cada abertura. */
const checks = ref<Partial<Record<RecoveryQuestId, string>>>({});
const busy = ref(false);

const breathing = computed(() => quest.value?.id === 'sigh' && !result.value);
const phase = computed(() => breathPhase(elapsed.value));
const title = computed(() =>
  quest.value
    ? RECOVERY_QUEST_INFO[quest.value.id].name
    : gameOn.value
      ? 'Quests de Recuperação'
      : 'Pausa guiada',
);
const resultText = computed(() =>
  result.value?.rewarded
    ? `Bem descansado: ${gainedText(result.value.gained)}.`
    : gameOn.value
      ? 'Descanso feito. Desta vez sem prêmio, mas o corpo agradece.'
      : 'Descanso feito. O corpo agradece.',
);

async function complete() {
  if (busy.value) return;
  busy.value = true;
  const id = quest.value?.id;
  const done = await finish();
  result.value = done && id ? { ...done, quest: id } : null;
  busy.value = false;
}

/** Fechar interrompe o suspiro; a caminhada continua com a janela fechada. */
function leave() {
  if (quest.value?.id === 'sigh') cancel();
  result.value = null;
  close();
}

/** Parar no meio: volta à lista, ou à Taverna, se foi lá que começou. */
function quit() {
  cancel();
  if (direct.value) close();
}

watch(
  [isOpen, result],
  async ([shown]) => {
    if (shown) checks.value = await checkQuests();
  },
  { immediate: true },
);
watch(
  quest,
  (active) => {
    // a caminhada terminou com o app fechado
    if (active && !left.value && !isOpen.value) open();
  },
  { immediate: true },
);
watch(left, (seconds, before) => {
  if (seconds || !before || !quest.value) return;
  if (quest.value.id === 'sigh') void complete();
  else if (!isOpen.value) open();
});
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
</style>
