<!--
  Biblioteca no celular: um tomo por linha, os abertos primeiro, pelo prazo. Tocar abre o livro (BookModal), que lê e
  edita na mesma folha. No computador os tomos ficam nas baias da sala (GrimoireBayShelf).
-->
<template>
  <PhoneRoom title="Projetos" art="library" planks>
    <template #status>{{ countText }}</template>

    <input
      v-if="projects.length >= SEARCH_FROM"
      v-model="query"
      type="search"
      class="ph-input library-search"
      placeholder="Procurar pelo nome"
      aria-label="Procurar projeto pelo nome"
    />

    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      class="ph-card library-row"
      :class="{ 'is-closed': item.closed }"
      @click="emit('select-project', item.project)"
    >
      <UiGrimoireBook
        class="library-tome"
        :title="item.name"
        :color="item.color"
        :interactive="false"
        aria-hidden="true"
      />
      <span class="ph-card-text">
        <span class="ph-card-title">{{ item.name }}</span>
        <span class="ph-card-meta">
          {{ item.status }} ·
          <span :class="{ 'is-late': item.overdue }">{{ deadlineText(item) }}</span>
        </span>
        <span class="library-progress">
          <span class="library-bar"><span :style="{ width: `${item.progress}%` }" /></span>
          {{ progressText(item.progress) }}
        </span>
      </span>
    </button>

    <p v-if="!items.length" class="ph-empty">
      {{ projects.length ? 'Nenhum projeto com esse nome.' : 'Nenhum projeto na estante ainda.' }}
    </p>

    <template #dock>
      <button type="button" class="ph-btn" @click="emit('create-project')">+ Novo projeto</button>
    </template>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import UiGrimoireBook from '~/components/ui/diegetic/UiGrimoireBook.vue';
import {
  buildProjectList,
  progressText,
  type ProjectListItem,
} from '~/features/projects/composables/useProjectList';
import type { Project } from '~/models/Project';

/** Com poucos projetos a busca só ocuparia espaço (mesma conta da lista do computador) */
const SEARCH_FROM = 6;

const props = defineProps<{ projects: Project[] }>();
const emit = defineEmits<{ 'select-project': [project: Project]; 'create-project': [] }>();

const query = ref('');
const items = computed(() => buildProjectList(props.projects, query.value));
const countText = computed(() =>
  props.projects.length === 1 ? '1 projeto' : `${props.projects.length} projetos`,
);

function deadlineText(item: ProjectListItem) {
  if (!item.deadline) return 'sem prazo';
  return `${item.overdue ? 'prazo vencido' : 'prazo'} ${item.deadline}`;
}
</script>

<style scoped>
.library-search {
  margin-bottom: 10px;
}

.library-row {
  min-height: 104px;
  gap: 14px;
}

.library-row.is-closed {
  opacity: 0.72;
}

.library-tome {
  --book-w: 60px;
  --book-h: 83px;
  flex: none;
}

/* na capa pequena o nome não se lê: ele está ao lado */
.library-tome :deep(.tome-label-text),
.library-tome :deep(.cover-meta) {
  display: none;
}

.library-progress {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  color: #5b3d22;
  font-size: 0.82rem;
  font-weight: 600;
}

.library-bar {
  flex: 1;
  height: 8px;
  border-radius: 4px;
  overflow: hidden;
  background: #c9ab78;
}

.library-bar > span {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: #1f6b40;
}
</style>
