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
        <span v-if="hours" class="library-hours"><i aria-hidden="true" />{{ hours }}</span>
      </span>
      <span class="ph-card-meta library-deadline">
        <template v-if="distance">
          <strong :class="{ 'is-late': item.overdue }">{{ distance }}</strong> · {{ item.deadline }}
        </template>
        <template v-else>{{ item.deadline ? `prazo ${item.deadline}` : 'sem prazo' }}</template>
      </span>
      <span class="library-progress">
        <span class="library-bar">
          <span :class="{ 'has-gem': item.progress > 0 }" :style="{ width: `${item.progress}%` }" />
        </span>
        {{ progressText(item.progress) }}
      </span>
      <span v-if="pace" class="library-pace" :class="{ 'is-late': pace.late }">{{ pace.text }}</span>
    </span>
    <span v-if="seal" class="library-seal" :class="`is-${seal.tone}`" aria-hidden="true">
      <b>{{ seal.value }}</b>
      <small v-if="seal.unit">{{ seal.unit }}</small>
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

const props = defineProps<{
  item: ProjectListItem;
  area?: string | null;
  /** o ritmo que falta para cumprir o prazo, calculado pelo servidor */
  pace?: { text: string; late: boolean } | null;
}>();
const emit = defineEmits<{ open: [] }>();

/** A partir daqui o prazo ainda tem folga (selo verde) */
const CALM_DAYS = 30;

/** O selo de cera repete o prazo em número grande: verde com folga, âmbar perto, vermelho vencido */
const seal = computed(() => {
  const days = props.item.daysLeft;
  if (days === null || props.item.closed) return null;
  if (days < 0) return { value: String(-days), unit: 'atraso', tone: 'late' };
  if (days === 0) return { value: 'hoje', unit: '', tone: 'soon' };
  return {
    value: String(days),
    unit: days === 1 ? 'dia' : 'dias',
    tone: days < CALM_DAYS ? 'soon' : 'calm',
  };
});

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
  position: relative;
  gap: 14px;
  margin-bottom: 13px;
  padding: 8px 14px 8px 12px;
  border: 1px solid #a98248;
  border-radius: 14px;
  background:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Cg transform='translate(20 20) scale(-1)' fill='none' stroke='%239a6a24' stroke-width='1.2' stroke-linecap='round'%3E%3Cpath d='M2 18V7Q2 2 7 2H18'/%3E%3Cpath d='M5 11q6-1 6 5q-4 0-3-3M11 5q-1 6 5 6q0-4-3-3'/%3E%3C/g%3E%3C/svg%3E")
      right 4px bottom 4px no-repeat,
    linear-gradient(rgba(255, 246, 224, 0.13), rgba(122, 74, 24, 0.07)),
    url('/imagens/phone/cotton.webp') 0 0 / 420px;
  box-shadow:
    inset 0 0 0 3px #f3e3c0,
    inset 0 0 0 4px #b8925a88,
    0 6px 12px #0009;
  overflow: visible;
}

/* a prateleira em que o tomo se apoia */
.library-row::after {
  content: '';
  position: absolute;
  top: calc(100% + 2px);
  right: -4px;
  left: -4px;
  height: 8px;
  border-radius: 2px;
  background: linear-gradient(#8a5a2a, #4a2a10);
  box-shadow:
    inset 0 1px 0 #d9a95e,
    0 4px 6px #000a;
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
  filter: drop-shadow(0 4px 5px #0008);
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
  --book-w: 66px;
  --book-h: 88px;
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

.ph-card-title {
  font-size: 0.92rem;
  line-height: 1.2;
}

/* o selo ocupa o canto de cima */
.library-row:has(.library-seal) .ph-card-title,
.library-row:has(.library-seal) .library-deadline {
  padding-right: 46px;
}

.library-deadline {
  font-size: 0.74rem;
}

.library-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin: 2px 0 0;
  padding-right: 46px;
}

.library-tag {
  padding: 0 8px;
  border: 1px solid #a67e48;
  border-radius: 999px;
  color: #5b3d22;
  font-size: 0.72rem;
  line-height: 1.6;
}

.library-hours {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: #6d4c2c;
  font-size: 0.74rem;
  line-height: 1.6;
}

.library-hours i {
  width: 12px;
  height: 12px;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%233a1e08' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 3h10M7 21h10M8 3q0 6 4 9q-4 3-4 9M16 3q0 6-4 9q4 3 4 9'/%3E%3C/svg%3E")
    center / contain no-repeat;
  opacity: 0.75;
}

.library-progress {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  /* a cantoneira de baixo não passa por cima do número */
  padding-right: 12px;
  color: #5b3d22;
  font-size: 0.74rem;
  font-weight: 600;
}

.library-bar {
  position: relative;
  flex: 1;
  height: 11px;
  border: 1.5px solid #a67e48;
  border-radius: 999px;
  background: #4a2e18;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.55);
}

/* marcas a cada quarto do caminho */
.library-bar::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent calc(25% - 1px),
    #f5d9a0aa 25%,
    transparent calc(25% + 1px) calc(50% - 1px),
    #f5d9a0aa 50%,
    transparent calc(50% + 1px) calc(75% - 1px),
    #f5d9a0aa 75%,
    transparent calc(75% + 1px)
  );
}

.library-bar > span {
  position: relative;
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #287f4f, #4cae77);
}

.library-bar > span.has-gem::after {
  content: '';
  position: absolute;
  z-index: 2;
  top: 50%;
  right: -6px;
  width: 10px;
  height: 10px;
  border: 1px solid #4a2c0c;
  background: radial-gradient(circle at 35% 35%, #fff0c2, #d29a3c 65%, #7a5016);
  box-shadow: 0 0 7px #ffd27acc;
  transform: translateY(-50%) rotate(45deg);
}

.is-overdue .library-bar > span {
  background: linear-gradient(90deg, #962216, #cf4638);
}

.is-overdue .library-bar > span.has-gem::after {
  background: radial-gradient(circle at 35% 35%, #fff0c2, #d29a3c 65%, #7a5016);
}

.library-pace {
  display: inline-block;
  margin-top: 4px;
  padding: 1px 8px;
  border: 1px solid #a9824877;
  border-radius: 999px;
  background: #fff6dc;
  color: #5b3d22;
  font-size: 0.66rem;
  font-weight: 600;
}

.library-pace.is-late {
  border-color: #8b2e1f;
  background: #8b2e1f;
  color: #ffe9bd;
}

.library-seal {
  --wax: #27573a;
  --wax-light: #4f8a62;
  --wax-dark: #163523;
  position: absolute;
  top: 8px;
  right: 9px;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 32%, var(--wax-light), var(--wax) 60%, var(--wax-dark));
  box-shadow:
    inset 0 0 0 3px var(--wax),
    inset 0 0 0 4px #e8b56a99,
    0 3px 5px #0008;
  color: #ffe9bd;
  line-height: 1;
  transform: rotate(-6deg);
}

.library-seal.is-soon {
  --wax: #8a5a12;
  --wax-light: #c08a2c;
  --wax-dark: #5a3808;
}

.library-seal.is-late {
  --wax: #86251a;
  --wax-light: #c4503a;
  --wax-dark: #5a140d;
}

/* as duas pontas de fita presas no selo */
.library-seal::before,
.library-seal::after {
  content: '';
  position: absolute;
  z-index: -1;
  top: 34px;
  width: 10px;
  height: 20px;
  background: var(--wax);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%);
}

.library-seal::before {
  left: 10px;
  transform: rotate(12deg);
}

.library-seal::after {
  right: 10px;
  transform: rotate(-12deg);
}

.library-seal b {
  font: 400 1.05rem/1 var(--font-guild-title);
}

.library-seal small {
  font-size: 0.5rem;
  font-weight: 600;
}

/* aparelho baixo: tomos mais justos */
@media (max-height: 780px) {
  .library-row {
    min-height: 0;
    margin-bottom: 11px;
    padding-block: 5px;
  }

  .library-tome {
    --book-w: 56px;
    --book-h: 76px;
  }

  .library-progress,
  .library-pace {
    margin-top: 2px;
  }
}
</style>
