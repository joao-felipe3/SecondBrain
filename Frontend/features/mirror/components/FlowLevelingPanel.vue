<!--
  Nivelamento dinâmico para Flow e auditoria (Fase 16, itens 18 e 21): mostra o diagnóstico, os sinais que pesaram,
  permite corrigir vereditos recentes ("foi fácil / na medida / foi difícil") e zerar a calibração.
-->
<template>
  <EvolutionPanel
    title="O desafio está na medida?"
    :state="state"
    :finding="view && !view.enabled ? 'Nivelamento dinâmico desligado nas sugestões.' : ''"
    @retry="load"
  >
    <div v-if="view" class="flow-leveling">
      <div class="block">
        <h4>{{ FLOW_ZONE_TITLE[view.zone] }}</h4>
        <p>{{ view.summary }}</p>
        <p class="hint">{{ view.advice }}</p>
        <p v-if="view.difficultyNote" class="hint">{{ view.difficultyNote }}</p>

        <dl class="numbers">
          <div>
            <dt>Desafio ideal</dt>
            <dd>{{ difficultyBandText(view.recommendedDifficulty) }}</dd>
          </div>
          <div>
            <dt>Meta do dia</dt>
            <dd>{{ dailyGoalText(view.dailyGoalFactor) }}</dd>
          </div>
          <div>
            <dt>Sinais</dt>
            <dd>{{ view.signalCount }}</dd>
          </div>
        </dl>
      </div>

      <div v-if="view.signals.length" class="block">
        <h4>O que entrou nessa leitura</h4>
        <ul>
          <li v-for="(sig, idx) in view.signals" :key="idx" class="row">
            <span>{{ sig.label }}</span>
            <span class="hint">{{ effectLabel(sig.effect) }}</span>
          </li>
        </ul>
      </div>

      <div v-if="view.recentFeedback.length" class="block">
        <h4>Últimas correções</h4>
        <ul>
          <li v-for="item in view.recentFeedback" :key="`${item.taskId}:${item.day}`" class="card">
            <strong>{{ item.taskName ?? 'Tarefa concluída' }}</strong>
            <div class="actions">
              <button
                v-for="opt in FLOW_VERDICT_OPTIONS"
                :key="opt.value"
                type="button"
                class="chip verdict-chip"
                :aria-pressed="item.verdict === opt.value"
                :disabled="busy"
                @click="correct(item, opt.value)"
              >
                {{ opt.label }}
              </button>
            </div>
          </li>
        </ul>
      </div>

      <p v-if="cleared" class="hint" role="status">
        Calibração zerada. O nivelamento recomeça com suas próximas respostas.
      </p>
      <p v-if="actionFailed" class="hint" role="status">Não foi possível atualizar agora.</p>

      <div class="actions">
        <template v-if="view.counts.totalFeedback > 0">
          <template v-if="asking">
            <span>Zerar suas correções?</span>
            <button type="button" class="link" :disabled="busy" @click="clear">Zerar</button>
            <button type="button" class="link" @click="asking = false">Cancelar</button>
          </template>
          <button v-else type="button" class="link" @click="asking = true">Zerar calibração</button>
        </template>
        <WhyLink id="flow-leveling" :detail="view.whyDetail" text="Por que sugeriu isso e desligar" />
      </div>
    </div>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useApi } from '~/composables/api/useApi';
import { useSettings } from '~/composables/useSettings';
import { isSuggestionOn } from '~/composables/utils/suggestions';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import {
  FLOW_VERDICT_OPTIONS,
  FLOW_ZONE_TITLE,
  dailyGoalText,
  difficultyBandText,
  type FlowAuditSignal,
  type FlowLevelingView,
  type FlowVerdict,
  type RecentFlowFeedback,
} from '~/features/mirror/utils/flowLeveling';

const { effective } = useSettings();
const view = ref<FlowLevelingView | null>(null);
const failed = ref(false);
const actionFailed = ref(false);
const busy = ref(false);
const asking = ref(false);
const cleared = ref(false);

const state = computed(() => (view.value ? 'ready' : failed.value ? 'failed' : 'loading'));

const effectLabel = (effect: FlowAuditSignal['effect']) =>
  effect === 'harder' ? 'puxou ↑' : effect === 'easier' ? 'aliviou ↓' : 'equilíbrio';

async function load() {
  failed.value = false;
  const { data, error } = await useApi('/mirror/flow').get<FlowLevelingView>();
  failed.value = !!error || !data?.zone;
  if (!failed.value) view.value = data;
}

async function correct(item: RecentFlowFeedback, verdict: FlowVerdict) {
  if (busy.value || item.verdict === verdict) return;
  busy.value = true;
  actionFailed.value = false;
  const { data, error } = await useApi('/mirror/flow/feedback').post<FlowLevelingView>({
    taskId: item.taskId,
    verdict,
    ...(item.difficulty ? { difficulty: item.difficulty } : {}),
  });
  busy.value = false;
  if (error || !data?.zone) {
    actionFailed.value = true;
    return;
  }
  view.value = data;
  cleared.value = false;
}

async function clear() {
  busy.value = true;
  actionFailed.value = false;
  const { data, error } = await useApi('/mirror/flow/feedback').remove<FlowLevelingView>();
  busy.value = false;
  asking.value = false;
  if (error || !data?.zone) {
    actionFailed.value = true;
    return;
  }
  view.value = data;
  cleared.value = true;
}

onMounted(load);
watch(() => isSuggestionOn(effective.value, 'flow-leveling'), load);
</script>

<style scoped src="./mirrorPanel.css"></style>
<style scoped>
.flow-leveling {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-top: 0.45rem;
}
.verdict-chip {
  min-height: 36px;
  padding: 0.15rem 0.7rem;
  font-size: 0.85rem;
}
</style>
