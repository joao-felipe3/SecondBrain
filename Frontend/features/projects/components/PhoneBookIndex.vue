<!--
  Índice do tomo no celular: o resumo (que abre a Visão Geral) e as etapas em três grupos, cada uma com a situação dela.
  Substitui a fita das onze etapas quando o projeto já existe.
-->
<template>
  <nav class="book-index" aria-label="Índice do tomo">
    <div class="index-sheet">
      <button type="button" class="index-summary" data-chapter="geral" @click="emit('open', 'geral')">
        <span class="summary-line">
          <strong :class="{ 'is-late': item?.overdue }">{{ deadline }}</strong>
          <span v-if="hours">{{ hours }}</span>
        </span>
        <span class="summary-progress">
          <span class="summary-bar"><span :style="{ width: `${item?.progress ?? 0}%` }" /></span>
          {{ progressText(item?.progress ?? 0) }}
        </span>
        <span v-if="alert" class="summary-alert" :class="{ 'is-late': alert.late }">
          <strong>{{ alert.label }}.</strong> {{ alert.text }}
        </span>
        <span class="summary-more">Visão geral ›</span>
      </button>

      <section v-for="group in BOOK_GROUPS" :key="group.title" class="index-group">
        <div class="heading-row">
          <h3 class="heading">{{ group.title }}</h3>
          <PhoneHallFiligree kind="section-scroll" />
          <span class="heading-rule" aria-hidden="true" />
        </div>
        <div class="index-grid">
          <button
            v-for="id in group.chapters"
            :key="id"
            type="button"
            class="index-tile"
            :data-chapter="id"
            @click="emit('open', id)"
          >
            <component :is="ICONS[id]" :size="20" class="tile-icon" aria-hidden="true" />
            <span class="tile-text">
              <span class="tile-title">{{ titleOf(id) }}</span>
              <span class="tile-status">{{ statusOf(id, project) }}</span>
            </span>
          </button>
        </div>
      </section>

      <LinkedNotes v-if="projectId" kind="project" :id="projectId" class="index-notes" />
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, watch, type Component } from 'vue';
import {
  CalendarRange,
  Flag,
  Hourglass,
  Library,
  ListTree,
  MessageCircle,
  Route,
  Scale,
  Target,
  TriangleAlert,
} from 'lucide-vue-next';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import LinkedNotes from '~/features/notes/components/LinkedNotes.vue';
import { BOOK_GROUPS, useBookIndex } from '~/features/projects/composables/useBookIndex';
import { GRIMOIRE_CHAPTERS } from '~/features/projects/composables/useGrimoireBook';
import {
  deadlineDistance,
  progressText,
  toListItem,
} from '~/features/projects/composables/useProjectList';
import { getProjectId } from '~/features/projects/composables/useProjectEditing';
import type { Project } from '~/models/Project';

const props = defineProps<{ project: Project | null }>();
const emit = defineEmits<{ open: [chapter: string] }>();

const ICONS: Record<string, Component> = {
  smart: Target,
  eap: ListTree,
  rtm: Scale,
  'x-matrix': Flag,
  'caminho-critico': Hourglass,
  gantt: CalendarRange,
  pert: Route,
  riscos: TriangleAlert,
  materiais: Library,
  conversa: MessageCircle,
};
const titleOf = (id: string) => GRIMOIRE_CHAPTERS.find((chapter) => chapter.id === id)?.title ?? id;

const { forecast, alert, load, statusOf } = useBookIndex();
const projectId = computed(() => getProjectId(props.project));
watch(
  projectId,
  (id) => {
    if (id) load(id);
  },
  { immediate: true },
);

const item = computed(() => (props.project ? toListItem(props.project) : null));
const deadline = computed(() => {
  if (!item.value?.deadline) return 'Sem prazo';
  return deadlineDistance(item.value) || `Prazo ${item.value.deadline}`;
});
const hours = computed(() => {
  const pace = forecast.value;
  if (!pace || pace.totalHours <= 0) return '';
  const text = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  return `${text(pace.doneHours)} de ${text(pace.totalHours)} h`;
});
</script>

<style scoped>
.book-index {
  flex: 1;
  min-height: 0;
  width: 100%;
  padding: 0 10px;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  background: #24160e;
}

.index-sheet {
  box-sizing: border-box;
  max-width: 720px;
  min-height: 100%;
  margin: 0 auto;
  padding: 14px 14px 18px;
  border-radius: 4px 10px 0 0;
  background: linear-gradient(#f7e9c9, #ecd6a8);
  box-shadow: inset 14px 0 18px -14px #6b431d;
  color: #3a2412;
  text-align: left;
}

.index-summary {
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
  width: 100%;
  padding: 12px;
  border: 1.25px solid #a67e48;
  border-radius: 8px;
  background: #fbf1d8;
  box-shadow: 0 2px 6px rgba(70, 40, 10, 0.2);
  text-align: left;
}

.summary-line {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 0.95rem;
}

.summary-line strong::first-letter {
  text-transform: uppercase;
}

.summary-line .is-late {
  color: #a01b0d;
}

.summary-progress {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.82rem;
  font-weight: 600;
}

.summary-bar {
  flex: 1;
  height: 10px;
  overflow: hidden;
  border: 1.5px solid #a67e48;
  border-radius: 999px;
  background: #4a2e18;
}

.summary-bar > span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #287f4f, #4cae77);
}

.summary-alert {
  padding: 6px 9px;
  border-left: 3px solid #b87a1c;
  background: #f2dcae;
  font-size: 0.85rem;
  line-height: 1.35;
}

.summary-alert.is-late {
  border-color: #a01b0d;
  background: #efd0b4;
}

.summary-more {
  align-self: flex-end;
  color: #6b1a10;
  font-size: 0.85rem;
  font-weight: 600;
}

.heading-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 0 8px;
  color: #8a5a22;
}

.heading {
  color: #6b3a12;
  font: 400 1.1rem var(--font-guild-title);
}

.heading-rule {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, #a67e48, #a67e4800);
}

.index-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.index-tile {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 64px;
  padding: 8px 9px;
  border: 1.25px solid #a67e48;
  border-radius: 8px;
  background: #f3e0b6;
  box-shadow: 0 2px 4px rgba(70, 40, 10, 0.18);
  text-align: left;
}

.index-notes {
  margin-top: 14px;
}

.index-tile:active,
.index-summary:active {
  transform: translateY(2px);
}

.tile-icon {
  flex: none;
  color: #7a2416;
}

.tile-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.tile-title {
  font-size: 0.86rem;
  font-weight: 600;
  line-height: 1.2;
}

.tile-status {
  color: #6d4c2c;
  font-size: 0.75rem;
  line-height: 1.3;
}

.index-tile:focus-visible,
.index-summary:focus-visible {
  outline: 3px solid #7a2416;
  outline-offset: 1px;
}
</style>
