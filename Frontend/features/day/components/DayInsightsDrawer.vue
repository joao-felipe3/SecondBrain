<template>
  <!-- no body: dentro da sala os botões flutuantes ficavam por cima da gaveta no celular -->
  <Teleport to="body">
    <div v-if="open" class="did-overlay" role="dialog" aria-label="Diário de Progresso, Flow e Viés">
      <div class="did-drawer">
        <header class="did-head">
          <h3>📜 Diário, Flow &amp; Viés</h3>
          <button type="button" class="did-close" aria-label="Fechar" @click="emit('close')">✕</button>
        </header>

        <div class="did-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            class="did-tab"
            :class="{ 'is-active': tab === 'sessions' }"
            :aria-selected="tab === 'sessions'"
            @click="tab = 'sessions'"
          >
            Sessões
          </button>
          <button
            type="button"
            role="tab"
            class="did-tab"
            :class="{ 'is-active': tab === 'plan' }"
            :aria-selected="tab === 'plan'"
            @click="tab = 'plan'"
          >
            Plano
          </button>
          <button
            type="button"
            role="tab"
            class="did-tab"
            :class="{ 'is-active': tab === 'patterns' }"
            :aria-selected="tab === 'patterns'"
            @click="tab = 'patterns'"
          >
            Padrões
          </button>
          <button
            type="button"
            role="tab"
            class="did-tab"
            :class="{ 'is-active': tab === 'load' }"
            :aria-selected="tab === 'load'"
            @click="tab = 'load'"
          >
            Carga
          </button>
          <button
            type="button"
            role="tab"
            class="did-tab"
            :class="{ 'is-active': tab === 'progress' }"
            :aria-selected="tab === 'progress'"
            @click="tab = 'progress'"
          >
            Progresso &amp; Diário
          </button>
          <button
            type="button"
            role="tab"
            class="did-tab"
            :class="{ 'is-active': tab === 'bias' }"
            :aria-selected="tab === 'bias'"
            @click="tab = 'bias'"
          >
            Flow &amp; Viés
          </button>
        </div>

        <TrainingLog v-if="tab === 'sessions'" />
        <CyclePlanPanel v-else-if="tab === 'plan'" />
        <PatternsPanel v-else-if="tab === 'patterns'" />
        <LoadPanel v-else-if="tab === 'load'" />

        <p v-else-if="loading" class="did-hint">Consultando registros da guilda…</p>

        <!-- Aba 1: Progresso Significativo + Valor Armazenado -->
        <template v-else-if="tab === 'progress'">
          <NuxtLink to="/evolution" class="did-btn did-evolution" @click="emit('close')">
            ⚗️ Ver os gráficos da minha evolução
          </NuxtLink>
          <div class="did-metrics">
            <div class="did-metric">
              <strong>🔥 {{ summary.currentStreakDays }}d</strong>
              <span>Sequência (rec. {{ summary.bestStreakDays }}d)</span>
            </div>
            <div class="did-metric">
              <strong>✓ {{ summary.completedLast7Days }}</strong>
              <span>Concluídas (7 dias)</span>
            </div>
            <div class="did-metric">
              <strong>🏰 {{ summary.advancingProjects.length }}</strong>
              <span>Projetos avançando</span>
            </div>
          </div>

          <section v-if="summary.advancingProjects.length" class="did-section">
            <h4>Projetos em avanço</h4>
            <ul class="did-list">
              <li v-for="proj in summary.advancingProjects" :key="proj.projectId" class="did-item">
                <div class="did-item-top">
                  <span class="did-item-title">{{ proj.projectName }}</span>
                  <span class="did-item-sub">{{ proj.completedCount }} missões recentes</span>
                </div>
              </li>
            </ul>
          </section>

          <section class="did-section">
            <h4>Linha do tempo (Valor Armazenado)</h4>
            <p v-if="!timeline.length" class="did-hint">
              Conclua missões ou registre crônicas para ver seu histórico aqui.
            </p>
            <ul v-else class="did-list">
              <li v-for="entry in timeline" :key="entry.id" class="did-item">
                <div class="did-item-top">
                  <span class="did-item-title">{{ entry.title }}</span>
                  <span class="did-item-sub">{{ formatShortDate(entry.occurredAt) }}</span>
                </div>
                <span class="did-item-sub">{{ entry.subtitle }}</span>
              </li>
            </ul>
          </section>
        </template>

        <!-- Aba 2: Relatório de Viés + Flow + Padrões Aprendidos -->
        <template v-else>
          <section class="did-section">
            <h4>Relatório de Viés Pessoal (mín. {{ bias.minSamples }} amostras)</h4>
            <p v-if="!bias.categories.length" class="did-hint">
              Conclua ao menos {{ bias.minSamples }} tarefas com sessões de foco numa mesma tag para
              calcular o multiplicador.
            </p>
            <ul v-else class="did-list">
              <li v-for="cat in bias.categories" :key="cat.tag" class="did-item">
                <div class="did-item-top">
                  <span class="did-item-title">#{{ cat.tag }} · {{ cat.label }}</span>
                  <button
                    type="button"
                    class="did-btn"
                    @click="applyMultiplier(cat.tag, cat.suggestedMultiplier)"
                  >
                    {{
                      cat.appliedMultiplier === cat.suggestedMultiplier
                        ? '✓ Aplicado'
                        : `Aplicar ${cat.label}`
                    }}
                  </button>
                </div>
                <span class="did-item-sub">
                  Estimado: {{ cat.avgEstimatedMinutes }}m · Real: {{ cat.avgActualMinutes }}m ({{
                    cat.sampleSize
                  }}
                  tarefas)
                </span>
              </li>
            </ul>
          </section>

          <section v-if="isOn('task-flow')" class="did-section">
            <h4>Radar de Flow (Ansiosas &amp; Entediantes)</h4>
            <WhyLink id="task-flow" />
            <p v-if="!flow.anxious.length && !flow.bored.length" class="did-hint">
              Nenhuma missão fora da zona de equilíbrio no momento.
            </p>
            <ul v-else class="did-list">
              <li v-for="item in flow.anxious.slice(0, 4)" :key="`a-${item.taskId}`" class="did-item">
                <div class="did-item-top">
                  <span class="did-item-title">⚡ {{ item.name }}</span>
                  <span class="did-item-sub">{{ item.reason }}</span>
                </div>
                <span class="did-item-sub">{{ item.suggestion }}</span>
              </li>
              <li v-for="item in flow.bored.slice(0, 4)" :key="`b-${item.taskId}`" class="did-item">
                <div class="did-item-top">
                  <span class="did-item-title">📦 {{ item.name }}</span>
                  <span class="did-item-sub">{{ item.reason }}</span>
                </div>
                <span class="did-item-sub">{{ item.suggestion }}</span>
              </li>
            </ul>
          </section>

          <section class="did-section">
            <div class="did-item-top">
              <h4>Padrões Aprendidos</h4>
              <button type="button" class="did-btn did-btn--ghost" @click="resetLearned">
                Resetar padrões
              </button>
            </div>
            <p class="did-hint">
              Multiplicadores ativos:
              {{
                Object.keys(bias.learnedPreferences.tagMultipliers || {}).length
                  ? Object.entries(bias.learnedPreferences.tagMultipliers)
                      .map(([k, v]) => `${k} ×${v}`)
                      .join(', ')
                  : 'nenhum aplicado'
              }}
            </p>
          </section>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';
import { useSettings } from '~/composables/useSettings';
import CyclePlanPanel from '~/features/mirror/components/CyclePlanPanel.vue';
import LoadPanel from '~/features/mirror/components/LoadPanel.vue';
import PatternsPanel from '~/features/mirror/components/PatternsPanel.vue';
import TrainingLog from '~/features/journal/components/TrainingLog.vue';

const { isOn } = useSuggestions();

type Tab = 'sessions' | 'plan' | 'patterns' | 'load' | 'progress' | 'bias';

const props = defineProps<{ open: boolean; start?: Tab }>();
const emit = defineEmits<{ close: [] }>();

const { get, post, remove } = useApiFetch();
const { fetchSettings } = useSettings();
const tab = ref<Tab>('sessions');
const loading = ref(false);

const summary = ref({
  currentStreakDays: 0,
  bestStreakDays: 0,
  completedLast7Days: 0,
  advancingProjects: [] as Array<{ projectId: string; projectName: string; completedCount: number }>,
});
const timeline = ref<
  Array<{ id: string; kind: string; title: string; subtitle: string; occurredAt: string }>
>([]);
const bias = ref({
  minSamples: 3,
  categories: [] as Array<{
    tag: string;
    sampleSize: number;
    avgEstimatedMinutes: number;
    avgActualMinutes: number;
    suggestedMultiplier: number;
    label: string;
    appliedMultiplier: number | null;
  }>,
  learnedPreferences: {
    tagMultipliers: {} as Record<string, number>,
    peakHour: null as number | null,
    preferredFocusMinutes: null as number | null,
  },
});
const flow = ref({
  anxious: [] as Array<{ taskId: string; name: string; reason: string; suggestion: string }>,
  bored: [] as Array<{ taskId: string; name: string; reason: string; suggestion: string }>,
});

function formatShortDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  } catch {
    return '';
  }
}

async function loadAll() {
  loading.value = true;
  const uid = getUserId();
  try {
    const [tlRes, biasRes, flowRes] = await Promise.all([
      get<{ progressSummary?: typeof summary.value; timeline?: typeof timeline.value }>(
        `/chronicles/${uid}/timeline`,
      ),
      get<typeof bias.value>(`/tasks/${uid}/estimation-bias`),
      get<typeof flow.value>(`/tasks/${uid}/flow-hints`),
    ]);
    if (tlRes?.progressSummary) summary.value = tlRes.progressSummary;
    if (Array.isArray(tlRes?.timeline)) timeline.value = tlRes.timeline;
    if (biasRes) bias.value = biasRes;
    if (flowRes) flow.value = flowRes;
  } catch {
    // Sem rede ou em testes
  } finally {
    loading.value = false;
  }
}

async function applyMultiplier(tag: string, multiplier: number) {
  try {
    const updated = await post<typeof bias.value.learnedPreferences>(
      `/tasks/${getUserId()}/learned-preferences/apply`,
      { tag, multiplier },
    );
    if (updated) bias.value.learnedPreferences = updated;
    bias.value.categories = bias.value.categories.map((c) =>
      c.tag === tag ? { ...c, appliedMultiplier: multiplier } : c,
    );
    void fetchSettings();
  } catch {
    // Ignora erro em testes
  }
}

async function resetLearned() {
  try {
    const clean = await remove<typeof bias.value.learnedPreferences>(
      `/tasks/${getUserId()}/learned-preferences`,
    );
    if (clean) bias.value.learnedPreferences = clean;
    bias.value.categories = bias.value.categories.map((c) => ({ ...c, appliedMultiplier: null }));
    void fetchSettings();
  } catch {
    // Ignora erro em testes
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    if (props.start) tab.value = props.start;
    void loadAll();
  },
);
</script>

<style scoped src="./DayInsightsDrawer.css"></style>
