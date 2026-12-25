<!-- O segundo passo da Revisão da semana: o plano em curso e o ritmo de cada projeto com meta. -->
<template>
  <CyclePlanReview :listed="listed" @open="emit('openPlan')" />
  <p v-if="loading && !summary" class="wr-empty">Medindo o ritmo…</p>
  <p v-else-if="failed || !summary" class="wr-empty">
    Não foi possível carregar o ritmo dos projetos agora.
  </p>
  <p v-else-if="!summary.projects.length" class="wr-empty">Nenhum projeto com meta para medir.</p>
  <ul v-else class="wr-projects">
    <li v-for="{ project, goal } in projects" :key="project.projectId" class="wr-project">
      <div class="wr-project-head">
        <span
          class="wr-dot"
          :style="{ background: project.color || '#8e1408' }"
          aria-hidden="true"
        ></span>
        <span class="wr-name">{{ project.name }}</span>
        <span class="wr-chip" :class="`wr-chip--${project.status}`">{{
          PACE_LABEL[project.status]
        }}</span>
      </div>
      <div v-if="goal" class="wr-goal">
        <span class="wr-goal-track" aria-hidden="true">
          <span class="wr-goal-fill" :style="{ width: `${goal.percent}%` }"></span>
        </span>
        <span class="wr-goal-text">{{ goal.text }}</span>
      </div>
      <p class="wr-project-line">
        Faltam {{ formatHours(project.remainingHours) }}
        <template v-if="project.deadline"> · prazo {{ shortFullDay(project.deadline) }}</template>
        <template v-if="project.weeklyActual !== null">
          · ritmo das últimas semanas: {{ formatHours(project.weeklyActual) }}/semana
        </template>
      </p>
      <p class="wr-advice">{{ project.advice }}</p>
      <ProjectObserver :project-id="project.projectId" />
      <button
        type="button"
        class="wr-btn"
        data-testid="wr-review-plan"
        @click="reviewingProject = project.projectId"
      >
        Revisar plano
      </button>
    </li>
  </ul>
  <PlanReviewDialog
    v-if="reviewingProject"
    :project-id="reviewingProject"
    :model-value="true"
    @update:model-value="reviewingProject = ''"
  />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import CyclePlanReview from '~/features/mirror/components/CyclePlanReview.vue';
import ProjectObserver from '~/features/planning/components/ProjectObserver.vue';
import PlanReviewDialog from '~/features/projects/components/dialogs/PlanReviewDialog.vue';
import { cyclePlan } from '~/composables/useCyclePlan';
import { progressPercent, progressText } from '~/features/mirror/utils/cyclePlan';
import {
  PACE_LABEL,
  formatHours,
  goalPercent,
  type ProjectRhythm,
  type WeeklyReviewSummary,
} from '~/composables/utils/weeklyReviewSummary';

const props = defineProps<{ summary: WeeklyReviewSummary | null; loading: boolean; failed: boolean }>();
const emit = defineEmits<{ openPlan: [] }>();

const reviewingProject = ref('');
const listed = computed(() => (props.summary?.projects ?? []).map(({ projectId }) => projectId));

/** A meta desta semana. No plano em curso vale a dele: duas metas para o mesmo projeto confundem. */
function goalOf(project: ProjectRhythm): { text: string; percent: number } | null {
  const plan = cyclePlan.value;
  const side =
    plan && !plan.over && [plan.main, plan.support].find((s) => s?.projectId === project.projectId);
  if (side) return { text: `${progressText(side)} no seu plano`, percent: progressPercent(side) };
  if (project.weeklyPlanned <= 0) return null;
  return {
    text: `${formatHours(project.hoursThisWeek)} de ${formatHours(project.weeklyPlanned)} da meta semanal`,
    percent: goalPercent(project.goalProgress),
  };
}

const projects = computed(() =>
  (props.summary?.projects ?? []).map((project) => ({ project, goal: goalOf(project) })),
);

/** Prazo do projeto (ISO) como dd/mm/aaaa. */
const shortFullDay = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
};
</script>

<style scoped src="./weekly-review.css"></style>
