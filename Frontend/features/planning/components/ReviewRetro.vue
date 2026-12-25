<!-- O primeiro passo da Revisão da semana: o que foi feito nos últimos 7 dias. -->
<template>
  <p v-if="loading && !summary" class="wr-empty">Juntando o que você fez…</p>
  <p v-else-if="failed || !summary" class="wr-empty">
    Não foi possível carregar a retrospectiva agora. Os outros passos funcionam normalmente.
  </p>
  <p v-else-if="isEmpty" class="wr-empty">
    Nenhum foco registrado nesta semana. Tudo bem: a revisão serve para escolher o que vem agora.
  </p>
  <template v-else>
    <ul class="wr-stats" aria-label="Resumo">
      <li>
        <strong>{{ retro.completedCount }}</strong>
        <span>{{ retro.completedCount === 1 ? 'tarefa feita' : 'tarefas feitas' }}</span>
      </li>
      <li>
        <strong>{{ retro.pomodoros }}</strong>
        <span>{{ retro.pomodoros === 1 ? 'pomodoro' : 'pomodoros' }}</span>
      </li>
      <li>
        <strong>{{ formatMinutes(retro.focusMinutes) }}</strong>
        <span>de foco</span>
      </li>
      <li>
        <strong>{{ retro.activeDays }}/7</strong>
        <span>dias com foco</span>
      </li>
    </ul>

    <div class="wr-bars" role="img" :aria-label="barsLabel">
      <div
        v-for="(day, index) in retro.days"
        :key="day.day"
        class="wr-bar"
        :class="{ 'is-best': day.day === retro.bestDay?.day }"
      >
        <span class="wr-bar-value">{{ day.focusMinutes ? formatMinutes(day.focusMinutes) : '' }}</span>
        <span class="wr-bar-track">
          <span class="wr-bar-fill" :style="{ height: `${heights[index]}%` }"></span>
        </span>
        <span class="wr-bar-day">{{ weekdayLabel(day.day) }}</span>
      </div>
    </div>
    <p v-if="retro.bestDay" class="wr-hint">
      Melhor dia: {{ weekdayLabel(retro.bestDay.day) }}, {{ shortDay(retro.bestDay.day) }} ({{
        formatMinutes(retro.bestDay.focusMinutes)
      }}).
      <template v-if="retro.interrupted">
        {{ retro.interrupted }}
        {{ retro.interrupted === 1 ? 'foco foi interrompido' : 'focos foram interrompidos' }}.
      </template>
    </p>
    <p v-else class="wr-hint">Nenhum foco registrado nesta semana.</p>

    <div class="wr-duo">
      <div>
        <h4 v-if="retro.byProject.length" class="wr-sub">Por projeto</h4>
        <ul v-if="retro.byProject.length" class="wr-list">
          <li v-for="project in retro.byProject" :key="project.projectId ?? 'none'" class="wr-item">
            <span
              class="wr-dot"
              :style="{ background: project.color || '#8e1408' }"
              aria-hidden="true"
            ></span>
            <span class="wr-name">{{ project.name }}</span>
            <span class="wr-figure">
              {{ formatMinutes(project.focusMinutes) }}
              <small v-if="project.tasksDone">
                {{ project.tasksDone }} {{ project.tasksDone === 1 ? 'tarefa' : 'tarefas' }}
              </small>
            </span>
          </li>
        </ul>
        <button type="button" class="wr-link wr-archive" @click="emit('openMonth')">
          Ver o resumo do mês
        </button>
      </div>
      <div v-if="retro.completed.length">
        <h4 class="wr-sub">Concluídas</h4>
        <ul class="wr-done">
          <li v-for="item in retro.completed.slice(0, DONE_SHOWN)" :key="item.id">
            <time :datetime="item.day">{{ shortDay(item.day) }}</time>
            <span>{{ item.name }}</span>
          </li>
        </ul>
        <p v-if="retro.completed.length > DONE_SHOWN" class="wr-hint">
          e mais {{ retro.completed.length - DONE_SHOWN }}.
        </p>
      </div>
    </div>
  </template>
  <button v-if="!summary || isEmpty" type="button" class="wr-link wr-archive" @click="emit('openMonth')">
    Ver o resumo do mês
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  barHeights,
  formatMinutes,
  shortDay,
  weekdayLabel,
  type WeeklyReviewSummary,
} from '~/composables/utils/weeklyReviewSummary';

const props = defineProps<{ summary: WeeklyReviewSummary | null; loading: boolean; failed: boolean }>();
const emit = defineEmits<{ openMonth: [] }>();

const DONE_SHOWN = 6;
const retro = computed(() => props.summary!.retrospective);
const isEmpty = computed(() => !retro.value.focusMinutes && !retro.value.completedCount);
const heights = computed(() => barHeights(retro.value.days));
const barsLabel = computed(
  () =>
    `Foco por dia: ${retro.value.days.map((d) => `${weekdayLabel(d.day)} ${formatMinutes(d.focusMinutes)}`).join(', ')}`,
);
</script>

<style scoped src="./weekly-review.css"></style>
