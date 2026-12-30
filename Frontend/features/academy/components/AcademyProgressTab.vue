<template>
  <div class="academy-tab-stack">
    <section class="academy-section" aria-labelledby="progress-heading">
      <div class="academy-section-head">
        <div>
          <h3 id="progress-heading">Painel de Progresso e Proficiência</h3>
          <p class="academy-section-sub">
            Acompanhe tópicos aprendidos, retenção no SRS, desempenho nos quizzes e exporte tudo em
            Markdown.
          </p>
        </div>

        <button
          type="button"
          class="academy-btn primary"
          :disabled="assessing || loading"
          @click="assessProficiency(track.id)"
        >
          {{ assessing ? 'Analisando…' : '✨ Estimar proficiência com IA' }}
        </button>
      </div>

      <p v-if="error" class="academy-alert" role="alert">{{ error }}</p>
      <p v-if="notice" class="academy-notice" role="status">{{ notice }}</p>

      <p v-if="loading && !progress" class="academy-empty-inline" role="status">
        Calculando proficiência da trilha…
      </p>

      <template v-else-if="progress">
        <div class="academy-mastery-kpis">
          <div class="academy-kpi-card">
            <span class="academy-kpi-label">Proficiência geral</span>
            <strong>{{ progress.overallProficiency }}%</strong>
            <small>{{ progress.tierLabel }}</small>
          </div>
          <div class="academy-kpi-card">
            <span class="academy-kpi-label">Módulos concluídos</span>
            <strong>{{ progress.totals.modulesCompleted }}/{{ progress.totals.totalModules }}</strong>
            <small>{{ formatStudyDuration(progress.totals.studyMinutes) }} estudados</small>
          </div>
          <div class="academy-kpi-card">
            <span class="academy-kpi-label">Memória ativa (SRS)</span>
            <strong>{{ progress.totals.flashcardsMature }}/{{ progress.totals.flashcardsTotal }}</strong>
            <small>cartões maduros (≥21d)</small>
          </div>
          <div class="academy-kpi-card">
            <span class="academy-kpi-label">Média em quizzes</span>
            <strong>
              {{
                progress.totals.averageQuizScore !== null ? `${progress.totals.averageQuizScore}%` : '—'
              }}
            </strong>
            <small>{{ progress.totals.quizzesGraded }} corrigido(s)</small>
          </div>
        </div>

        <article v-if="assessment" class="academy-assessment-card">
          <header class="academy-summary-head">
            <strong>Diagnóstico: {{ assessment.levelLabel }} ({{ assessment.overallScore }}%)</strong>
            <span class="academy-badge">
              {{ assessment.usedAi ? 'Estimado pelo Tutor de IA' : 'Diagnóstico local' }}
            </span>
          </header>

          <div class="academy-assessment-cols">
            <div>
              <h4>Pontos fortes</h4>
              <ul class="academy-objectives">
                <li v-for="s in assessment.strengths" :key="s">{{ s }}</li>
              </ul>
            </div>
            <div>
              <h4>Onde consolidar</h4>
              <ul class="academy-objectives">
                <li v-for="g in assessment.gaps" :key="g">{{ g }}</li>
              </ul>
            </div>
          </div>

          <p class="academy-check-question">
            <strong>Próximo passo recomendado:</strong> {{ assessment.nextStep }}
          </p>
        </article>

        <div class="academy-mastery-modules">
          <h4>Mapa de tópicos da trilha</h4>
          <p v-if="!progress.modules.length" class="academy-empty-inline">
            Adicione módulos no Roadmap para acompanhar a proficiência por tópico.
          </p>
          <ul v-else class="academy-deck-list">
            <li v-for="mod in progress.modules" :key="mod.id" class="academy-mastery-row">
              <div class="academy-mastery-row-head">
                <strong>{{ mod.order + 1 }}. {{ mod.title }}</strong>
                <span class="academy-badge" :class="`is-tier-${mod.tier}`">
                  {{ mod.proficiency }}% · {{ PROFICIENCY_TIER_LABELS[mod.tier] }}
                </span>
              </div>
              <div class="academy-progress-bar" aria-hidden="true">
                <span :style="{ width: `${mod.proficiency}%` }" />
              </div>
              <small class="academy-module-summary">
                {{ formatStudyDuration(mod.loggedMinutes) }}/{{
                  formatStudyDuration(mod.estimatedMinutes)
                }}
                foco · {{ mod.matureCount }}/{{ mod.flashcardsCount }} flashcards maduros
                <template v-if="mod.quizScore !== null"> · Quiz: {{ mod.quizScore }}%</template>
              </small>
            </li>
          </ul>
        </div>
      </template>
    </section>

    <section
      v-if="gameOn && progress"
      class="academy-section academy-skilltree-card"
      aria-labelledby="academy-skilltree-heading"
    >
      <div class="academy-section-head">
        <div>
          <h3 id="academy-skilltree-heading">Conexão com a Árvore de Habilidades (Fase 10)</h3>
          <p class="academy-section-sub">
            Nível {{ progress.skillTree.level }} · {{ progress.skillTree.unlockedCount }}/{{
              progress.skillTree.totalCount
            }}
            habilidades desbloqueadas ·
            <strong>{{ progress.skillTree.availablePoints }}</strong> ponto(s) disponível(is).
          </p>
        </div>

        <NuxtLink to="/evolution" class="academy-btn">🌳 Abrir Árvore completa →</NuxtLink>
      </div>

      <div class="academy-skill-branches">
        <div v-for="branch in skillBranches" :key="branch.id" class="academy-skill-branch">
          <h4>{{ branch.label }}</h4>
          <ul class="academy-skill-pills">
            <li
              v-for="node in branch.nodes"
              :key="node.id"
              class="academy-skill-pill"
              :class="{ 'is-unlocked': node.unlocked, 'is-ready': !node.unlocked && node.canUnlock }"
              :title="node.description"
            >
              {{ node.unlocked ? '✓' : node.canUnlock ? '★' : '🔒' }} {{ node.name }}
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="academy-section" aria-labelledby="academy-export-heading">
      <div class="academy-section-head">
        <div>
          <h3 id="academy-export-heading">Exportação em Markdown e Portabilidade</h3>
          <p class="academy-section-sub">
            Baixe seus roadmaps, notas rápidas, resumos, flashcards, quizzes, sessões e logs do tutor em
            Markdown limpo (100% seus dados).
          </p>
        </div>

        <div class="academy-inline-row">
          <button
            type="button"
            class="academy-btn primary"
            :disabled="exporting"
            @click="exportTrackMarkdown(track.id)"
          >
            {{ exporting ? 'Exportando…' : '📄 Exportar esta trilha (.md)' }}
          </button>
          <button type="button" class="academy-btn" :disabled="exporting" @click="exportAllMarkdown()">
            📦 Exportar toda a Academia (.md)
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useGameOn } from '~/composables/useGameSwitch';
import { formatStudyDuration, type StudyTrack } from '../academy.types';
import { PROFICIENCY_TIER_LABELS, type SkillTreeNodeSummary } from '../academy-mastery.types';
import { useAcademyMastery } from '../composables/useAcademyMastery';

const props = defineProps<{
  track: StudyTrack;
}>();

const gameOn = useGameOn();

const {
  progress,
  assessment,
  loading,
  assessing,
  exporting,
  notice,
  error,
  loadProgress,
  assessProficiency,
  exportTrackMarkdown,
  exportAllMarkdown,
} = useAcademyMastery();

const skillBranches = computed(() => {
  const nodes = progress.value?.skillTree.nodes ?? [];
  const order: Array<{ id: 'focus' | 'execution' | 'consistency'; label: string }> = [
    { id: 'focus', label: 'Foco' },
    { id: 'execution', label: 'Execução' },
    { id: 'consistency', label: 'Consistência' },
  ];
  return order.map((branch) => ({
    ...branch,
    nodes: nodes.filter((n): n is SkillTreeNodeSummary => n.branch === branch.id),
  }));
});

onMounted(() => void loadProgress(props.track.id));
watch(
  () => props.track.id,
  (nextId) => {
    assessment.value = null;
    void loadProgress(nextId);
  },
);
</script>
