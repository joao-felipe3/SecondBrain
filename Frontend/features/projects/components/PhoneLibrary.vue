<!--
  Biblioteca no celular: um tomo por linha, os abertos pelo prazo e os encerrados recolhidos. Tocar abre o livro (BookModal), que lê e
  edita na mesma folha. No computador os tomos ficam nas baias da sala (GrimoireBayShelf).
-->
<template>
  <PhoneRoom class="library-room" title="Projetos" art="library" planks>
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

    <dl v-if="open.length" class="library-totals">
      <div>
        <dt>{{ open.length === 1 ? 'tomo aberto' : 'tomos abertos' }}</dt>
        <dd>{{ open.length }}</dd>
      </div>
      <div>
        <dt>já estudadas</dt>
        <dd>{{ studied }} h</dd>
      </div>
      <div>
        <dt>próximo prazo</dt>
        <dd>{{ nextDeadline }}</dd>
      </div>
    </dl>

    <section v-if="open.length" class="library-shelf">
      <div class="heading-row is-centered">
        <h2 class="heading">Tomos abertos · {{ open.length }}</h2>
      </div>
      <PhoneProjectCard
        v-for="item in open"
        :key="item.id"
        :item="item"
        :area="areaName(areas, item.project.areaId)"
        :pace="paceOf(item)"
        @open="emit('select-project', item.project)"
      />
    </section>

    <button type="button" class="library-new" @click="emit('create-project')">
      <i aria-hidden="true">+</i> Abrir um tomo novo
    </button>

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

    <span class="library-strip" aria-hidden="true" />
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import PhoneProjectCard from '~/features/projects/components/PhoneProjectCard.vue';
import { buildProjectList, type ProjectListItem } from '~/features/projects/composables/useProjectList';
import AreaPicker from '~/features/areas/components/AreaPicker.vue';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { openNotes } from '~/composables/useNotes';
import { useWeeklyReviewSummary } from '~/composables/useWeeklyReviewSummary';
import { formatHours } from '~/composables/utils/weeklyReviewSummary';
import { todayKey } from '~/composables/utils/dayKeys';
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

const studied = computed(() =>
  Math.round(open.value.reduce((sum, item) => sum + (Number(item.project.totalHoursWorked) || 0), 0)),
);
const nextDeadline = computed(
  () => open.value.find((item) => item.deadline && !item.overdue)?.deadline.slice(0, 5) ?? '—',
);

// o ritmo vem da mesma conta da revisão semanal (WBS e prazo); sem plano, o cartão não mostra nada
const { summary, reload } = useWeeklyReviewSummary(ref(false), ref(todayKey()));
onMounted(reload);

function paceOf(item: ProjectListItem) {
  const rhythm = summary.value?.projects?.find((p) => p.projectId === item.id);
  if (!rhythm) return null;
  if (item.overdue) {
    return rhythm.remainingHours > 0
      ? { text: `faltam ${formatHours(rhythm.remainingHours)} e o prazo passou`, late: true }
      : null;
  }
  return rhythm.requiredWeekly
    ? { text: `ritmo: ${formatHours(rhythm.requiredWeekly)} por semana`, late: false }
    : null;
}
</script>

<style scoped>
/* o título numa placa ao centro, e as notas num botão à esquerda */
.library-room :deep(.phone-head-row) {
  justify-content: center;
}

.library-room :deep(.phone-head-titles) {
  align-items: center;
}

.library-room :deep(.phone-title) {
  padding: 6px 22px 8px;
  border: 1.5px solid #c99748;
  border-radius: 8px;
  background:
    linear-gradient(rgba(255, 220, 160, 0.12), rgba(0, 0, 0, 0.35)),
    url('/imagens/phone/plank.webp') center / 260px;
  box-shadow:
    inset 0 0 0 3px #3a1d0b,
    inset 0 0 0 4px #c9974866,
    0 6px 12px #000b;
  font-size: 1.25rem;
}

.library-room :deep(.phone-status) {
  position: absolute;
  bottom: 8px;
  left: 10px;
  max-width: none;
}

.library-room :deep(.phone-head-row) {
  padding-bottom: 14px;
}

/* o brilho da lanterna pintada no alto */
.library-room :deep(.phone-head::after) {
  background: radial-gradient(ellipse 22% 42% at 50% 30%, rgba(255, 207, 106, 0.45), transparent 100%);
  mix-blend-mode: screen;
}

.library-room :deep(.phone-beam) {
  height: 13px;
  background:
    radial-gradient(circle, #ffe7ad 0, #9a6a24 2.4px, #4a2c0c 3.4px, transparent 4px) 0 50% / 16.66% 100%,
    linear-gradient(#5c371d, #221108);
}

.library-room :deep(.phone-beam::before),
.library-room :deep(.phone-beam::after) {
  display: none;
}

.library-room :deep(.phone-body) {
  padding: 10px 10px 12px;
}

.library-notes {
  min-height: 40px;
  padding: 0 14px;
  border: 1.5px solid #c99748;
  border-radius: 999px;
  background: #2c170acc;
}

.library-search {
  margin-bottom: 10px;
}

.library-totals {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  margin: 0 0 6px;
  padding: 5px 4px;
  border: 1px solid #c99748;
  border-radius: 12px;
  background:
    linear-gradient(rgba(255, 220, 160, 0.12), rgba(0, 0, 0, 0.35)),
    url('/imagens/phone/plank.webp') center / 260px;
  box-shadow:
    inset 0 0 0 3px #2a1407,
    inset 0 0 0 4px #c9974855,
    0 5px 10px #0008;
}

.library-totals div {
  display: grid;
  grid-template-columns: 28px auto;
  column-gap: 5px;
  align-items: center;
  justify-content: center;
}

.library-totals div + div {
  border-left: 1px solid #c9974855;
}

/* o medalhão de latão de cada número */
.library-totals div::before {
  content: '';
  grid-row: 1 / 3;
  grid-column: 1;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background:
    var(--icon) center / 17px no-repeat,
    radial-gradient(circle at 35% 30%, #ffe7ad, #c08a34 65%, #6d4512);
  box-shadow:
    0 0 0 1.5px #3a1d0b,
    0 2px 4px #000a;
}

.library-totals div:nth-child(1) {
  --icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%233a1e08' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 5q4-2 8 1q4-3 8-1v13q-4-2-8 1q-4-3-8-1zM12 6v13'/%3E%3C/svg%3E");
}

.library-totals div:nth-child(2) {
  --icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%233a1e08' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 3h10M7 21h10M8 3q0 6 4 9q-4 3-4 9M16 3q0 6-4 9q4 3 4 9'/%3E%3C/svg%3E");
}

.library-totals div:nth-child(3) {
  --icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%233a1e08' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 6h14v14H5zM5 10h14M9 3v5M15 3v5'/%3E%3C/svg%3E");
}

.library-totals dd {
  grid-row: 1;
  grid-column: 2;
  margin: 0;
  color: #ffe29e;
  font: 400 1.02rem/1.1 var(--font-guild-title);
}

.library-totals dt {
  grid-row: 2;
  grid-column: 2;
  color: #e8cfa4;
  font-size: 0.56rem;
  line-height: 1.2;
}

.heading-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  color: #e2bd72;
}

.heading-row.is-centered {
  justify-content: center;
}

.heading {
  color: #ffe9bd;
  font: 400 0.98rem var(--font-guild-title);
  text-shadow: 0 2px 5px #000;
}

.is-centered .heading {
  display: flex;
  align-items: center;
  gap: 8px;
}

.is-centered .heading::before,
.is-centered .heading::after {
  content: '';
  width: 54px;
  height: 16px;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='54' height='16'%3E%3Cg fill='none' stroke='%23e0b566' stroke-width='1.3' stroke-linecap='round'%3E%3Cpath d='M2 8H38'/%3E%3Cpath d='M14 8q2-6 8-6q-2 6-8 6M24 8q2 6 8 6q-2-6-8-6M34 8q2-6 8-6q-2 6-8 6'/%3E%3Ccircle cx='48' cy='8' r='2.5' fill='%23e0b566'/%3E%3C/g%3E%3C/svg%3E")
    no-repeat;
}

.is-centered .heading::before {
  transform: scaleX(-1);
}

.heading-rule {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, #b58a45aa, #b58a4500);
}

.library-new {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  min-height: 46px;
  margin-top: 2px;
  border: 1px solid #e5b65c;
  border-radius: 12px;
  background: linear-gradient(#9a3524, #631b11);
  box-shadow:
    inset 0 0 0 2px #5a160d,
    inset 0 0 0 3px #e5b65c88,
    0 3px 0 #3d0f08;
  color: #fdeec6;
  font: 700 0.9rem var(--font-guild-body);
}

.library-new i {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 30%, #fbe2a6, #c08a34);
  color: #3a1e08;
  font-style: normal;
}

summary.heading-row {
  min-height: 38px;
  margin-top: 9px;
  padding: 0 12px;
  border: 1px solid #c99748;
  border-radius: 10px;
  background:
    linear-gradient(rgba(255, 220, 160, 0.12), rgba(0, 0, 0, 0.35)),
    url('/imagens/phone/plank.webp') center / 260px;
  box-shadow: inset 0 0 0 2px #2a1407;
  list-style: none;
  cursor: pointer;
}

summary.heading-row::before {
  content: '';
  width: 24px;
  height: 24px;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ffe29e' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 18h14v3H5zM6 14h12v3H6zM8 10l11-2l.6 3L9 13z'/%3E%3C/svg%3E")
    center / contain no-repeat;
}

summary.heading-row::-webkit-details-marker {
  display: none;
}

details[open] summary.heading-row {
  margin-bottom: 12px;
}

.chevron {
  font-size: 1.4rem;
  transition: transform 0.2s ease;
}

details[open] .chevron {
  transform: rotate(90deg);
}

/* uma faixa da biblioteca fecha a sala */
.library-strip {
  display: block;
  height: 44px;
  margin-top: 8px;
  border: 2px solid #8a5a18;
  border-radius: 12px;
  background: url('/imagens/phone/library-strip.webp') center / cover;
  box-shadow:
    inset 0 16px 20px -8px #1a0902cc,
    0 6px 12px #0009;
}

/* aparelho baixo: a faixa sai para os tomos caberem */
@media (max-height: 780px) {
  .library-strip {
    display: none;
  }

  .library-room :deep(.phone-body) {
    padding-block: 6px 8px;
  }

  .heading-row {
    min-height: 28px;
  }

  .library-new {
    min-height: 40px;
  }

  summary.heading-row {
    min-height: 34px;
    margin-top: 7px;
  }
}
</style>
