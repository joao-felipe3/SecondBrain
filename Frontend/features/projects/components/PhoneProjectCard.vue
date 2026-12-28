<!--
  Um tomo na lista do celular: capa, nome, a área, quanto falta para o prazo e o quanto já foi feito. O prazo vencido
  ganha um marcador vermelho saindo do livro.
-->
<template>
  <button
    type="button"
    class="ph-card library-row"
    :class="{ 'is-closed': item.closed, 'is-overdue': item.overdue }"
    @click="emit('open')"
  >
    <span class="library-cover" aria-hidden="true">
      <UiGrimoireBook class="library-tome" :title="item.name" :color="item.color" :interactive="false" />
    </span>
    <span class="ph-card-text">
      <span class="ph-card-title">{{ item.name }}</span>
      <span v-if="tags.length || hours" class="library-tags">
        <span v-for="tag in tags" :key="tag" class="library-tag">{{ tag }}</span>
        <span v-if="hours" class="library-hours">{{ hours }}</span>
      </span>
      <span class="ph-card-meta library-deadline">
        <template v-if="distance">
          <strong :class="{ 'is-late': item.overdue }">{{ distance }}</strong> · {{ item.deadline }}
        </template>
        <template v-else>{{ item.deadline ? `prazo ${item.deadline}` : 'sem prazo' }}</template>
      </span>
      <span class="library-progress">
        <span class="library-bar"><span :style="{ width: `${item.progress}%` }" /></span>
        {{ progressText(item.progress) }}
      </span>
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import UiGrimoireBook from '~/components/ui/diegetic/UiGrimoireBook.vue';
import {
  deadlineDistance,
  progressText,
  type ProjectListItem,
} from '~/features/projects/composables/useProjectList';

const props = defineProps<{ item: ProjectListItem; area?: string | null }>();
const emit = defineEmits<{ open: [] }>();

const distance = computed(() => deadlineDistance(props.item));
/** "Em andamento" é o normal e não se repete em todo cartão */
const tags = computed(() =>
  [props.area, props.item.status === 'Em andamento' ? '' : props.item.status].filter(
    (tag): tag is string => !!tag,
  ),
);
const hours = computed(() => {
  const done = Number(props.item.project.totalHoursWorked) || 0;
  const planned = Number(props.item.project.plannedHours) || 0;
  if (planned <= 0 || done <= 0) return '';
  const text = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  return `${text(done)} de ${text(planned)} h`;
});
</script>

<style scoped>
.library-row {
  gap: 14px;
  min-height: 112px;
}

.library-row.is-closed {
  opacity: 0.72;
}

.library-row.is-overdue {
  border-color: #9b2c1c;
}

.library-cover {
  position: relative;
  flex: none;
}

.is-overdue .library-cover::after {
  content: '';
  position: absolute;
  z-index: 2;
  top: -11px;
  right: 9px;
  width: 11px;
  height: 40px;
  background: linear-gradient(90deg, #8d1c10, #c8392a 50%, #8d1c10);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%);
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.45));
}

.library-tome {
  --book-w: 60px;
  --book-h: 83px;
  display: block;
}

/* na capa pequena o nome não se lê: ele está ao lado */
.library-tome :deep(.tome-label),
.library-tome :deep(.cover-meta) {
  display: none;
}

.ph-card-text,
.library-deadline {
  display: block;
}

.library-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin: 4px 0 2px;
}

.library-tag {
  padding: 0 8px;
  border: 1px solid #a67e48;
  border-radius: 999px;
  color: #5b3d22;
  font-size: 0.75rem;
  line-height: 1.6;
}

.library-progress {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 5px;
  color: #5b3d22;
  font-size: 0.82rem;
  font-weight: 600;
}

.library-bar {
  flex: 1;
  height: 10px;
  overflow: hidden;
  border: 1.5px solid #a67e48;
  border-radius: 999px;
  background: #4a2e18;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.55);
}

.library-bar > span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #287f4f, #4cae77);
}

.is-overdue .library-bar > span {
  background: linear-gradient(90deg, #962216, #cf4638);
}

.library-hours {
  margin-left: auto;
  color: #6d4c2c;
  font-size: 0.76rem;
  line-height: 1.6;
}
</style>
