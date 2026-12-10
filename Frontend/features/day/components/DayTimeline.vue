<template>
  <div class="timeline" :class="{ 'is-wide': wide }">
    <!-- resumo do dia: quanto já foi planejado do tempo livre -->
    <div class="summary" :class="{ 'is-over': totalUsed > budget.freeMinutes }">
      <span>
        <b>{{ hours(totalUsed) }}</b> planejadas de <b>{{ hours(budget.freeMinutes) }}</b> livres
      </span>
      <span class="meter" aria-hidden="true"><i :style="{ width: `${meterPct}%` }" /></span>
    </div>

    <!-- a agenda, como num caderno: horas à esquerda, a linha do dia e as entradas -->
    <div class="agenda">
      <template v-for="entry in agenda" :key="entry.key">
        <div v-if="entry.type === 'fixed'" class="row fixed-row" :class="`kind-${entry.kind}`">
          <time class="when">{{ clock(entry.start) }}</time>
          <span class="what">{{ entry.name }}</span>
          <span class="len">{{ entry.minutes }} min</span>
        </div>

        <div
          v-else
          class="window"
          :class="{
            'is-manager': entry.fit === 'manager',
            'is-over': dragOver === entry.index,
            'is-target': selected !== null,
          }"
          role="button"
          tabindex="0"
          :aria-label="`Janela livre das ${clock(entry.start)} às ${clock(entry.end)}, ${entry.minutes} minutos`"
          @dragover.prevent="$emit('drag-over', entry.index)"
          @dragleave="$emit('drag-over', null)"
          @drop.prevent="onDrop($event, entry.index)"
          @click="$emit('pick-window', entry.index)"
          @keydown.enter.prevent="$emit('pick-window', entry.index)"
        >
          <div class="row window-head">
            <time class="when">{{ clock(entry.start) }}</time>
            <span class="what">
              {{ entry.fit === 'manager' ? 'Janela curta' : 'Janela livre' }} até {{ clock(entry.end) }}
            </span>
            <span class="len" :class="{ 'is-full': used(entry.index) > entry.minutes }">
              {{ Math.max(0, entry.minutes - used(entry.index)) }} min livres
            </span>
          </div>
          <button
            v-for="(row, k) in rowsIn(entry.index)"
            :key="row.chip.id"
            type="button"
            class="row placed"
            :class="[`tone-${k % 3}`, { 'is-spill': row.spill }]"
            :style="{ '--mins': row.chip.minutes }"
            :title="`${row.chip.name} (${row.chip.minutes} min). Toque para tirar da janela.`"
            draggable="true"
            @dragstart="onDragStart($event, row.chip.id)"
            @click.stop="$emit('unassign', row.chip.id)"
          >
            <time class="when">{{ clock(row.start) }}</time>
            <span class="what">{{ row.chip.name }}</span>
            <span class="len">{{ row.chip.minutes }} min<i aria-hidden="true">✕</i></span>
          </button>
          <div
            v-if="rowsIn(entry.index).length && used(entry.index) < entry.minutes"
            class="row free-row"
          >
            <time class="when">{{ clock(entry.start + used(entry.index)) }}</time>
            <span class="what">Livre até {{ clock(entry.end) }}</span>
            <span class="len">{{ entry.minutes - used(entry.index) }} min</span>
          </div>
          <p v-if="!rowsIn(entry.index).length" class="empty">
            {{
              selected !== null
                ? 'Toque aqui para colocar a missão escolhida.'
                : 'Vazia. Arraste uma missão da bandeja.'
            }}
          </p>
        </div>
      </template>
    </div>

    <!-- âncoras numa linha só; a sugestão de substituta aparece uma vez, não por âncora -->
    <ul v-if="anchors.length" class="anchor-list" aria-label="Âncoras do dia">
      <li
        v-for="anchor in anchors"
        :key="anchor.blockId"
        class="anchor-item"
        :class="`is-${anchor.status}`"
      >
        <button
          type="button"
          class="anchor"
          :disabled="anchor.status === 'done'"
          :title="anchorTitle(anchor)"
          :aria-label="anchorTitle(anchor)"
          @click="$emit('complete-anchor', anchor.blockId)"
        >
          <span class="diamond" aria-hidden="true">◆</span>
          <span>{{ clock(anchor.start) }} {{ anchor.name }}</span>
          <span class="anchor-state">{{ STATUS_LABEL[anchor.status] }}</span>
          <span v-if="anchor.stack.length" class="anchor-state">
            · {{ anchor.stack.length }}
            {{ anchor.stack.length === 1 ? 'tarefa presa' : 'tarefas presas' }}
          </span>
        </button>
        <button
          type="button"
          class="anchor-open"
          :aria-label="`Tarefas presas a ${anchor.name}`"
          :title="`Tarefas presas a ${anchor.name}`"
          @click="$emit('open-anchor', anchor.blockId)"
        >
          {{ anchor.stack.length ? '☰' : '＋' }}
        </button>
      </li>
    </ul>
    <p v-if="substitute" class="anchor-sub">
      Sugestão: use “{{ substitute.name }}” ({{ clock(substitute.start) }}) no lugar das âncoras não
      registradas.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { clock, type DayChip } from '~/composables/utils/dayAllocation';
import type { AnchorDayItem, DayBudgetView } from '~/features/day/composables/useDay';

const props = defineProps<{
  budget: DayBudgetView;
  anchors: AnchorDayItem[];
  chipsIn: (index: number) => DayChip[];
  used: (index: number) => number;
  selected: string | null;
  dragOver: number | null;
  /** Visão do dia inteiro (painel ampliado): entradas mais baixas para caber sem rolagem. */
  wide?: boolean;
}>();
const emit = defineEmits<{
  (e: 'drop-chip', chipId: string, index: number): void;
  (e: 'pick-window', index: number): void;
  (e: 'unassign', chipId: string): void;
  (e: 'complete-anchor', blockId: string): void;
  (e: 'open-anchor', blockId: string): void;
  (e: 'drag-over', index: number | null): void;
}>();

/** Missões de uma janela, em fila a partir do começo dela; `spill` marca a que passa do fim. */
const rowsIn = (index: number) => {
  const window = props.budget.windows[index];
  let cursor = window?.start ?? 0;
  return props.chipsIn(index).map((chip) => {
    const start = cursor;
    cursor += chip.minutes;
    return { chip, start, spill: !!window && cursor > window.end };
  });
};

const totalUsed = computed(() =>
  props.budget.windows.reduce((sum, _w, index) => sum + props.used(index), 0),
);
const meterPct = computed(() =>
  Math.min(100, (totalUsed.value / Math.max(1, props.budget.freeMinutes)) * 100),
);

/** 150 -> "2h30"; 45 -> "45min". */
function hours(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m}min`;
  return `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
}

/** Rotina e janelas na ordem do relógio. */
const agenda = computed(() => {
  const list: Array<
    | { type: 'fixed'; key: string; start: number; name: string; kind: string; minutes: number }
    | {
        type: 'window';
        key: string;
        start: number;
        end: number;
        minutes: number;
        fit: string;
        index: number;
      }
  > = [];
  for (const f of props.budget.fixed) {
    list.push({
      type: 'fixed',
      key: `f-${f.blockId}-${f.start}`,
      start: f.start,
      name: f.name,
      kind: f.kind,
      minutes: f.end - f.start,
    });
  }
  props.budget.windows.forEach((w, index) => {
    list.push({
      type: 'window',
      key: `w-${w.start}`,
      start: w.start,
      end: w.end,
      minutes: w.minutes,
      fit: w.fit,
      index,
    });
  });
  return list.sort((x, y) => x.start - y.start);
});

const STATUS_LABEL: Record<AnchorDayItem['status'], string> = {
  upcoming: 'em breve',
  due: 'agora',
  done: 'feita',
  unregistered: 'não registrada',
};

/** A primeira substituta sugerida entre as âncoras sem registro. */
const substitute = computed(() => props.anchors.find((a) => a.substitute)?.substitute ?? null);

const anchorTitle = (anchor: AnchorDayItem) =>
  `${anchor.name}, ${clock(anchor.start)}: ${STATUS_LABEL[anchor.status]}${
    anchor.status === 'done' ? '' : '. Toque para registrar que aconteceu.'
  }`;

function onDragStart(event: DragEvent, chipId: string) {
  event.dataTransfer?.setData('text/plain', chipId);
}
function onDrop(event: DragEvent, index: number) {
  const id = event.dataTransfer?.getData('text/plain');
  emit('drag-over', null);
  if (id) emit('drop-chip', id, index);
}
</script>

<style scoped>
.timeline {
  --gutter: 3.6cqw;
  display: flex;
  flex-direction: column;
  gap: 0.35cqw;
  height: 100%;
  min-height: 0;
  font-size: max(10px, 0.8cqw);
  color: #35190a;
}

/* visão do dia inteiro: uma coluna larga e entradas mais baixas, para o dia caber sem rolagem */
.is-wide .placed,
.is-wide .placed .what {
  min-height: calc(1.25cqw + var(--mins, 30) * 0.006cqw);
  line-height: calc(1.25cqw + var(--mins, 30) * 0.006cqw);
}
.is-wide .window-head,
.is-wide .free-row,
.is-wide .fixed-row {
  min-height: 1.4cqw;
}

/* resumo do dia */
.summary {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.8cqw;
  padding: 0 0.4cqw 0.3cqw;
  border-bottom: 1px solid rgba(90, 55, 20, 0.3);
  color: #6a4520;
}
.summary b {
  color: #35190a;
}
.meter {
  flex: 1;
  height: 0.45cqw;
  border-radius: 999px;
  background: rgba(90, 55, 20, 0.18);
  overflow: hidden;
}
.meter i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: #a9672a;
}
.summary.is-over .meter i {
  background: #b0392a;
}

/* a agenda: a linha do dia corre na vertical, logo depois da coluna das horas */
.agenda {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.2cqw;
  overflow-y: auto;
  padding-right: 0.3cqw;
  scrollbar-width: thin;
  scrollbar-color: rgba(106, 69, 32, 0.55) transparent;
}
/* a linha do dia é desenhada em cada entrada, para as colunas da visão ampliada continuarem emendadas */
.row::before {
  content: '';
  position: absolute;
  top: -0.2cqw;
  bottom: -0.2cqw;
  left: calc(var(--gutter) - 0.1cqw);
  width: 1px;
  background: rgba(90, 55, 20, 0.4);
}

/* cada linha: hora | nome | duração */
.row {
  position: relative;
  display: grid;
  grid-template-columns: var(--gutter) minmax(0, 1fr) auto;
  align-items: center;
  column-gap: 0.7cqw;
  width: 100%;
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  text-align: left;
}
.when {
  padding-right: 0.7cqw;
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  color: #6a4520;
}
/* o ponto da hora, sobre a linha do dia */
.when::after {
  content: '';
  position: absolute;
  left: calc(var(--gutter) - 0.1cqw - 0.22cqw);
  top: 50%;
  width: 0.44cqw;
  height: 0.44cqw;
  margin-top: -0.22cqw;
  border-radius: 50%;
  background: #8a5a10;
}
.what {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.len {
  white-space: nowrap;
  font-size: 0.88em;
  color: #6a4520;
}
.len.is-full {
  color: #a32a1c;
  font-weight: 700;
}

/* rotina: faixa suave de cor */
.fixed-row {
  min-height: 1.6cqw;
  border-radius: 0 0.3cqw 0.3cqw 0;
  background: rgba(110, 90, 70, 0.16);
  color: #4a2a0c;
}
.fixed-row.kind-sleep {
  background: rgba(70, 80, 140, 0.16);
}
.fixed-row.kind-meal {
  background: rgba(190, 140, 50, 0.2);
}
.fixed-row .what {
  grid-column: 2;
  padding-left: 0.5cqw;
}
.fixed-row .len {
  padding-right: 0.5cqw;
}

/* janela livre: papel limpo; só ganha cor quando é alvo de uma missão */
.window {
  display: flex;
  flex-direction: column;
  gap: 0.15cqw;
  padding-bottom: 0.25cqw;
  cursor: pointer;
  border-radius: 0 0.3cqw 0.3cqw 0;
}
.window.is-over,
.window.is-target:hover,
.window:focus-visible {
  background: rgba(253, 224, 71, 0.35);
  outline: none;
}
.window-head {
  min-height: 1.6cqw;
  color: #6a4520;
  font-style: italic;
}
.free-row {
  min-height: 1.6cqw;
  color: #6a4520;
  font-style: italic;
}
.free-row .what {
  padding-left: 0.5cqw;
}
.free-row .when::after {
  background: transparent;
  border: 1px solid #8a5a10;
}
.window-head .what {
  padding-left: 0.5cqw;
}
.window-head .when::after {
  background: transparent;
  border: 1px solid #8a5a10;
}

/* missão: entrada escrita no papel, a altura acompanha a duração */
.placed {
  min-height: calc(1.5cqw + var(--mins, 30) * 0.012cqw);
  cursor: grab;
  border-radius: 0 0.3cqw 0.3cqw 0;
  background: rgba(106, 69, 32, 0.07);
}
.placed:hover,
.placed:focus-visible {
  background: rgba(106, 69, 32, 0.17);
  outline: none;
}
.placed .what {
  padding-left: 0.5cqw;
  border-left: 0.28cqw solid var(--tone, #a9672a);
  font-weight: 600;
  /* linha da altura da entrada: centra o texto e mantém as reticências */
  line-height: calc(1.5cqw + var(--mins, 30) * 0.012cqw);
}
.placed.tone-0 {
  --tone: #a9672a;
}
.placed.tone-1 {
  --tone: #c98f3f;
}
.placed.tone-2 {
  --tone: #7a4a1c;
}
.placed.is-spill {
  --tone: #b0392a;
  background: rgba(176, 57, 42, 0.12);
}
.placed.is-spill .len {
  color: #a32a1c;
  font-weight: 700;
}
.placed .len {
  padding-right: 0.5cqw;
}
.placed .len i {
  display: inline-block;
  width: 0;
  overflow: hidden;
  vertical-align: bottom;
  font-style: normal;
  transition: width 0.12s;
}
.placed:hover .len i,
.placed:focus-visible .len i {
  width: 1.1em;
  margin-left: 0.3cqw;
}
.empty {
  margin: 0;
  padding: 0.2cqw 0 0.2cqw calc(var(--gutter) + 0.7cqw);
  font-style: italic;
  font-size: 0.92em;
  color: #6a4520;
}

.anchor-list {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25cqw 0.8cqw;
  margin: 0;
  padding: 0;
  list-style: none;
}
.anchor-item {
  display: flex;
  align-items: center;
  font-size: max(9px, 0.7cqw);
}
.anchor {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.4cqw;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: #3d1f08;
  cursor: pointer;
}
.anchor-open {
  margin-left: 4px;
  padding: 0 5px;
  border: 1px solid rgba(74, 42, 12, 0.45);
  border-radius: 4px;
  background: rgba(255, 244, 214, 0.5);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.anchor-open:hover {
  background: rgba(253, 224, 71, 0.5);
}
.anchor:disabled {
  cursor: default;
}
.anchor .diamond {
  color: #8a5a10;
}
.is-done .anchor .diamond {
  color: #3b7a2a;
}
.is-unregistered .anchor .diamond {
  color: #9b9185;
}
.is-due .anchor .diamond {
  color: #c0392b;
}
.anchor-sub {
  flex: none;
  margin: 0;
  font-size: max(9px, 0.68cqw);
  font-style: italic;
  color: #8a5a10;
}
.anchor-state {
  font-style: italic;
  color: #6a4520;
}
.anchor-item.is-done .anchor-state {
  color: #3b7a2a;
}
</style>
