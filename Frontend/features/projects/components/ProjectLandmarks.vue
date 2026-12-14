<template>
  <div class="project-landmarks" role="region" aria-label="Atos da jornada">
    <div class="landmarks-head">
      <span class="landmarks-mode">{{
        mode === 'training-arc' ? 'Arco de Treino (3 Atos)' : 'Jornada (4 Atos)'
      }}</span>
    </div>
    <ol class="landmarks-track">
      <li v-for="act in acts" :key="act.index" class="landmark-step" :class="`is-${act.status}`">
        <span class="landmark-dot" aria-hidden="true">{{
          act.status === 'completed' ? '✓' : act.index + 1
        }}</span>
        <div class="landmark-copy">
          <span class="landmark-title">{{ act.title }}</span>
          <small v-if="act.subtitle" class="landmark-sub">{{ act.subtitle }}</small>
          <small v-if="act.drillTarget" class="landmark-goals">
            {{ act.drillTarget.focusSessions }} focos · {{ act.drillTarget.drills }} drills
            <template v-if="act.drillTarget.skillCheck"> · {{ act.drillTarget.skillCheck }}</template>
          </small>
        </div>
      </li>
    </ol>
    <p v-if="bossGateReasons.length" class="landmarks-gate" role="status">
      🔒 Boss Gate: {{ bossGateReasons.join(' · ') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';

export interface LandmarkAct {
  index: number;
  title: string;
  subtitle?: string;
  status: 'completed' | 'current' | 'upcoming';
  drillTarget?: {
    focusSessions: number;
    drills: number;
    skillCheck?: string;
  };
}

const props = defineProps<{
  projectId?: string;
  narrativeMode?: 'journey' | 'training-arc';
  donePct?: number;
  initialActs?: LandmarkAct[];
}>();

const { get } = useApiFetch();
const fetchedActs = ref<LandmarkAct[] | null>(null);
const bossGateReasons = ref<string[]>([]);
const mode = computed(() => props.narrativeMode ?? 'journey');

const acts = computed<LandmarkAct[]>(() => {
  if (props.initialActs?.length) return props.initialActs;
  if (fetchedActs.value?.length) return fetchedActs.value;
  const titles =
    mode.value === 'training-arc'
      ? ['Base', 'Intensificação', 'Prova com Boss Gate']
      : ['Chamado', 'Provações', 'Transformação', 'Resultado'];
  const pct = Math.max(0, Math.min(100, props.donePct ?? 0));
  const currentIdx = pct >= 100 ? titles.length - 1 : Math.floor((pct / 100) * titles.length);
  return titles.map((title, index) => ({
    index,
    title,
    status:
      pct >= 100
        ? 'completed'
        : index < currentIdx
          ? 'completed'
          : index === currentIdx
            ? 'current'
            : 'upcoming',
  }));
});

onMounted(async () => {
  if (!props.projectId || props.initialActs?.length) return;
  try {
    const res = await get<{ acts: LandmarkAct[]; bossGateReasons?: string[] }>(
      `/projects/${encodeURIComponent(props.projectId)}/landmarks`,
    );
    if (res?.acts?.length) fetchedActs.value = res.acts;
    if (Array.isArray(res?.bossGateReasons)) bossGateReasons.value = res.bossGateReasons;
  } catch {
    // fallback local via donePct já ativo
  }
});
</script>

<style scoped>
.project-landmarks {
  margin-top: 8px;
}
.landmarks-head {
  font-size: 0.72rem;
  opacity: 0.78;
  margin-bottom: 6px;
}
.landmarks-track {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(95px, 1fr));
  gap: 6px;
}
.landmark-step {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  font-size: 0.75rem;
}
.landmark-step.is-completed {
  border-color: rgba(34, 197, 94, 0.5);
  background: rgba(34, 197, 94, 0.08);
}
.landmark-step.is-current {
  border-color: rgba(245, 158, 11, 0.6);
  background: rgba(245, 158, 11, 0.1);
  font-weight: 700;
}
.landmark-dot {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.68rem;
  border: 1px solid currentColor;
  flex-shrink: 0;
}
.landmark-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.landmark-sub,
.landmark-goals {
  font-size: 0.68rem;
  opacity: 0.8;
  font-weight: 400;
}
.landmarks-gate {
  margin: 6px 0 0;
  font-size: 0.72rem;
  color: #fbbf24;
}
</style>
