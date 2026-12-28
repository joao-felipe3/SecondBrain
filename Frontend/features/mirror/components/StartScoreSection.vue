<template>
  <!-- o placar da ajuda para começar (Fase 16, itens 16 e 20); sem nenhuma resposta nem sinal, não há o que mostrar -->
  <div v-if="view && (view.answers || hasRecordedSignals(view) || cleared)" class="block">
    <h4>Para começar uma tarefa adiada</h4>
    <p v-if="cleared && !view.answers && !hasRecordedSignals(view)" role="status">
      Placar zerado. O app recomeça a aprender.
    </p>
    <template v-else>
      <p>{{ scoreSummary(view) }}</p>
      <ul>
        <li v-for="score in view.ways" :key="score.way" class="row">
          <span>{{ START_WAYS[score.way].label }}</span>
          <span>{{ score.total ? `${score.helped} de ${score.total}` : 'sem resposta' }}</span>
        </li>
      </ul>
      <p class="hint">
        Quantas vezes cada jeito ajudou, nos últimos 6 meses. O que é recente pesa mais no destaque.
      </p>
      <div class="actions">
        <template v-if="asking">
          <span>Zerar o placar?</span>
          <button type="button" class="link" :disabled="busy" @click="clear">Zerar</button>
          <button type="button" class="link" @click="asking = false">Cancelar</button>
        </template>
        <button v-else type="button" class="link" @click="asking = true">Zerar placar</button>
        <WhyLink id="start-help-learning" text="Como funciona e desligar" />
      </div>
      <details v-if="view.reward" class="reward-details" data-testid="reward-details">
        <summary>Sinais do aprendizado (função de recompensa)</summary>
        <LearningRewardControls
          :config="view.reward.config"
          :signals="view.reward.signals"
          :busy="busy"
          tone="dark"
          @update="updateReward"
          @reset="resetReward"
        />
      </details>
    </template>
    <p v-if="failed" class="hint" role="status">{{ failed }}</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useApi, type ApiResult } from '~/composables/api/useApi';
import {
  DEFAULT_LEARNING_REWARD,
  useSettings,
  type LearningRewardConfig,
} from '~/composables/useSettings';
import { isSuggestionOn } from '~/composables/utils/suggestions';
import LearningRewardControls from '~/features/mirror/components/LearningRewardControls.vue';
import {
  START_WAYS,
  hasRecordedSignals,
  scoreSummary,
  type StartScoreView,
} from '~/features/mirror/utils/startHelp';

const { effective } = useSettings();
const view = ref<StartScoreView | null>(null);
const asking = ref(false);
const cleared = ref(false);
const busy = ref(false);
const failed = ref('');

function take({ data, error }: ApiResult<StartScoreView>): boolean {
  const ok = !error && Array.isArray(data?.ways);
  if (ok) view.value = data;
  return ok;
}
const load = async () => take(await useApi('/mirror/start-help/score').get<StartScoreView>());

async function clear() {
  busy.value = true;
  failed.value = '';
  cleared.value = take(await useApi('/mirror/start-help/score').remove<StartScoreView>());
  busy.value = false;
  if (!cleared.value) failed.value = 'Não foi possível zerar agora.';
  asking.value = false;
}

async function updateReward(patch: Partial<LearningRewardConfig>) {
  busy.value = true;
  failed.value = '';
  const ok = take(await useApi('/mirror/start-help/reward').patch<StartScoreView>(patch));
  busy.value = false;
  if (!ok) failed.value = 'Não foi possível salvar os sinais agora.';
}

const resetReward = () => updateReward(DEFAULT_LEARNING_REWARD);

onMounted(load);
// ligar ou desligar pelo painel muda o que o placar diz
watch(() => isSuggestionOn(effective.value, 'start-help-learning'), load);
</script>

<style scoped src="./mirrorPanel.css"></style>

<style scoped>
.reward-details {
  margin-top: 0.35rem;
  border-top: 1px solid #3a3238;
  padding-top: 0.5rem;
}
.reward-details summary {
  cursor: pointer;
  color: #ffe19a;
  font-size: 0.92rem;
  margin-bottom: 0.5rem;
}
</style>
