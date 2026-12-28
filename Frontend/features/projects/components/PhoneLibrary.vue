<!--
  Biblioteca no celular: um tomo por linha, os abertos pelo prazo e os encerrados recolhidos. Tocar abre o livro (BookModal), que lê e
  edita na mesma folha. No computador os tomos ficam nas baias da sala (GrimoireBayShelf).
-->
<template>
  <PhoneRoom title="Projetos" art="library" planks>
    <template #status>
      <button type="button" class="ph-icon-btn library-notes" @click="openNotes">
        <PhoneIcon name="note" :size="20" /> Notas
      </button>
    </template>

    <input
      v-if="projects.length >= SEARCH_FROM"
      v-model="query"
      type="search"
      class="ph-input library-search"
      placeholder="Procurar pelo nome"
      aria-label="Procurar projeto pelo nome"
    />

    <AreaPicker v-model="area" :items="projects" class="library-area" />

    <section v-if="open.length" class="library-shelf">
      <div class="heading-row">
        <h2 class="heading">Tomos abertos · {{ open.length }}</h2>
        <PhoneHallFiligree kind="section-scroll" />
        <span class="heading-rule" aria-hidden="true" />
      </div>
      <PhoneProjectCard
        v-for="item in open"
        :key="item.id"
        :item="item"
        :area="areaName(areas, item.project.areaId)"
        @open="emit('select-project', item.project)"
      />
    </section>

    <details v-if="closed.length" class="library-closed" :open="!!query || !open.length">
      <summary class="heading-row">
        <h2 class="heading">Encerrados · {{ closed.length }}</h2>
        <span class="heading-rule" aria-hidden="true" />
        <span class="chevron" aria-hidden="true">›</span>
      </summary>
      <PhoneProjectCard
        v-for="item in closed"
        :key="item.id"
        :item="item"
        :area="areaName(areas, item.project.areaId)"
        @open="emit('select-project', item.project)"
      />
    </details>

    <p v-if="!items.length" class="ph-empty">
      {{ projects.length ? 'Nenhum projeto com esse filtro.' : 'Nenhum projeto na estante ainda.' }}
    </p>

    <template #dock>
      <button type="button" class="ph-btn" @click="emit('create-project')">+ Novo projeto</button>
    </template>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import PhoneProjectCard from '~/features/projects/components/PhoneProjectCard.vue';
import { buildProjectList } from '~/features/projects/composables/useProjectList';
import AreaPicker from '~/features/areas/components/AreaPicker.vue';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { openNotes } from '~/composables/useNotes';
import { areaName } from '~/composables/utils/lifeAreas';
import type { Project } from '~/models/Project';

/** Com poucos projetos a busca só ocuparia espaço (mesma conta da lista do computador) */
const SEARCH_FROM = 6;

const props = defineProps<{ projects: Project[] }>();
const emit = defineEmits<{ 'select-project': [project: Project]; 'create-project': [] }>();

const query = ref('');
const area = ref('');
const { areas } = useLifeAreas();
const items = computed(() => buildProjectList(props.projects, query.value, new Date(), area.value));
const open = computed(() => items.value.filter((item) => !item.closed));
const closed = computed(() => items.value.filter((item) => item.closed));
</script>

<style scoped>
.library-search {
  margin-bottom: 10px;
}

.heading-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  color: #e2bd72;
}

.heading {
  color: #ffe9bd;
  font: 400 1.15rem var(--font-guild-title);
  text-shadow: 0 2px 5px #000;
}

.heading-rule {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, #b58a45aa, #b58a4500);
}

summary.heading-row {
  list-style: none;
  cursor: pointer;
}

summary.heading-row::-webkit-details-marker {
  display: none;
}

.chevron {
  font-size: 1.4rem;
  transition: transform 0.2s ease;
}

details[open] .chevron {
  transform: rotate(90deg);
}
</style>
