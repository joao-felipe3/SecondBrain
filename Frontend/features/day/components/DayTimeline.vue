<template>
  <div class="timeline" :class="{ 'is-wide': wide }">
    <!-- resumo do dia: quanto já foi planejado do tempo livre -->
    <div class="summary" :class="{ 'is-over': totalUsed > budget.freeMinutes }">
      <span>
        <b>{{ hours(totalUsed) }}</b> planejadas de <b>{{ hours(budget.freeMinutes) }}</b> livres
        <template v-if="totalDone">
          · <b class="done-total">{{ hours(totalDone) }}</b> feitas
        </template>
      </span>
      <span class="meter" aria-hidden="true">
        <i :style="{ width: `${meterPct}%` }" />
        <i class="meter-done" :style="{ width: `${donePct}%` }" />
      </span>
    </div>

    <!-- a agenda, como num caderno: horas à esquerda, a linha do dia e as entradas -->
    <div ref="agendaEl" class="agenda">
      <template v-for="(entry, at) in agenda" :key="entry.key">
        <div
          v-if="entry.type === 'fixed'"
          class="row fixed-row"
          :class="entry.commitment ? 'is-commitment' : `kind-${entry.kind}`"
        >
          <time class="when">{{ clock(entry.start) }}</time>
          <span class="what">{{ entry.name }}</span>
          <span class="len">{{ entry.minutes }} min</span>
        </div>

        <div
          v-else
          v-day-sortable="sortable"
          class="window"
          :data-zone="entry.index"
          :class="{
            'is-manager': entry.fit === 'manager',
            'is-target': selected !== null && takes(entry.minutes),
            'cant-take': dragging !== null && !accepts(entry.index),
            'can-take': dragging !== null && accepts(entry.index),
          }"
          role="button"
          tabindex="0"
          :aria-label="`Janela livre das ${clock(entry.start)} às ${clock(entry.end)}, ${entry.minutes} minutos`"
          @click="$emit('pick-window', entry.index)"
          @keydown.enter.self.prevent="$emit('pick-window', entry.index)"
        >
          <div class="row window-head">
            <time class="when">{{ clock(entry.start) }}</time>
            <span class="what">
              {{ !entry.minutes ? 'Já passou' : `${windowLabel(entry)} até ${clock(entry.end)}` }}
            </span>
            <span class="len" :class="{ 'is-full': used(entry.index) > roomOf(entry.minutes) }">
              {{ Math.max(0, entry.minutes - used(entry.index)) }} min{{
                takes(entry.minutes) ? ' livres' : ''
              }}
            </span>
          </div>
          <div
            v-for="(row, k) in rowsIn(entry.index)"
            :key="row.chip.id"
            class="row placed"
            :class="[
              `tone-${k % 3}`,
              {
                'is-spill': row.spill,
                'is-selected': selected === row.chip.id,
                'is-current': isCurrent(row),
                'is-past': isPast(row),
              },
            ]"
            :style="{ '--mins': row.chip.minutes }"
            :data-chip="row.chip.id"
            role="button"
            tabindex="0"
            :aria-pressed="selected === row.chip.id"
            :title="`${row.chip.name} (${row.chip.minutes} min). Arraste, ou toque e depois toque em outra janela.`"
            @click.stop="$emit('select', row.chip.id)"
            @keydown.enter.self.stop.prevent="$emit('select', row.chip.id)"
          >
            <time class="when">{{ clock(row.start) }}</time>
            <span v-if="wide" class="seal" aria-hidden="true">{{ questNumber(entry.index, k) }}</span>
            <span class="what">{{ row.chip.name }}</span>
            <span v-if="wide" class="sub">
              {{ clock(row.start) }} às {{ clock(row.start + row.chip.minutes) }}
              <b v-if="isCurrent(row)">⚔ Em andamento</b>
              <b v-else-if="isPast(row)">ficou para trás</b>
            </span>
            <span class="len">
              {{ row.chip.minutes }} min
              <span class="tools" data-no-drag>
                <button
                  type="button"
                  class="tool up"
                  :disabled="k === 0"
                  :aria-label="`Fazer ${row.chip.name} antes`"
                  @click.stop="$emit('move', row.chip.id, entry.index, k - 1)"
                >
                  ↑
                </button>
                <button
                  type="button"
                  class="tool down"
                  :disabled="k === rowsIn(entry.index).length - 1"
                  :aria-label="`Fazer ${row.chip.name} depois`"
                  @click.stop="$emit('move', row.chip.id, entry.index, k + 1)"
                >
                  ↓
                </button>
                <button
                  type="button"
                  class="tool remove"
                  :aria-label="`Tirar ${row.chip.name} da janela`"
                  @click.stop="$emit('unassign', row.chip.id)"
                >
                  ✕
                </button>
              </span>
            </span>
          </div>
          <div
            v-if="rowsIn(entry.index).length && used(entry.index) < entry.minutes"
            class="row free-row"
          >
            <time class="when">{{ clock(entry.start + used(entry.index)) }}</time>
            <span class="what">Livre até {{ clock(entry.end) }}</span>
            <span class="len">{{ entry.minutes - used(entry.index) }} min</span>
          </div>
          <p v-if="!rowsIn(entry.index).length && entry.minutes" class="empty">
            {{
              !takes(entry.minutes)
                ? 'Curta demais para uma missão: fica de folga.'
                : selected !== null
                  ? 'Toque aqui para colocar a missão escolhida.'
                  : 'Vazia. Arraste uma missão da bandeja.'
            }}
          </p>
        </div>

        <!-- o que de fato aconteceu a partir daqui: blocos de foco -->
        <div v-for="block in doneAt[at]" :key="`d-${block.start}`" class="row done-row">
          <time class="when">{{ clock(block.start) }}</time>
          <span class="what">✓ Feito: {{ nameOf(block.taskId) }}</span>
          <span class="len">{{ block.minutes }} min</span>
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
          :disabled="isAnsweredAnchor(anchor) || future"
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
      <WhyLink id="anchor-substitute" />
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import { MISSION_WINDOW_MINUTES, clock, roomOf, type DayChip } from '~/composables/utils/dayAllocation';
import { isAnsweredAnchor } from '~/composables/utils/anchorStack';
import { doneByEntry, doneMinutes, type DoneBlock } from '~/composables/utils/dayDone';
import { vDaySortable, type DaySortableOptions } from '~/features/day/composables/vDaySortable';
import type { AnchorDayItem, DayBudgetView } from '~/features/day/composables/useDay';

const { isOn } = useSuggestions();

const props = withDefaults(
  defineProps<{
    budget: DayBudgetView;
    anchors: AnchorDayItem[];
    chipsIn: (index: number) => DayChip[];
    used: (index: number) => number;
    selected: string | null;
    done?: DoneBlock[];
    nameOf?: (taskId: string | null) => string;
    /** Missão sendo arrastada, e se ela entraria em cada janela. */
    dragging: string | null;
    accepts: (index: number) => boolean;
    /** O dia ainda não chegou: as âncoras não podem ser marcadas. */
    future?: boolean;
    sortable: DaySortableOptions;
    /** Visão do dia inteiro (painel ampliado): entradas mais baixas para caber sem rolagem. */
    wide?: boolean;
    /** Hora de agora, quando o dia mostrado é hoje: marca a missão da vez. */
    now?: number | null;
  }>(),
  { done: () => [], nameOf: () => 'foco livre', future: false, wide: false, now: null },
);
defineEmits<{
  (e: 'select', chipId: string): void;
  (e: 'move', chipId: string, index: number, position: number): void;
  (e: 'pick-window', index: number): void;
  (e: 'unassign', chipId: string): void;
  (e: 'complete-anchor', blockId: string): void;
  (e: 'open-anchor', blockId: string): void;
}>();

/** Cabe uma missão numa janela deste tamanho? A menor é só um respiro entre um bloco e outro. */
const takes = (minutes: number) => minutes >= MISSION_WINDOW_MINUTES;
const windowLabel = ({ minutes, fit }: { minutes: number; fit: string }) =>
  !takes(minutes) ? 'Respiro' : fit === 'manager' ? 'Janela curta' : 'Janela livre';

/** Missões de uma janela, em fila a partir do começo dela; `spill` marca a que passa do fim. */
const rowsIn = (index: number) => {
  const window = props.budget.windows[index];
  let cursor = window?.start ?? 0;
  return props.chipsIn(index).map((chip) => {
    const start = cursor;
    cursor += chip.minutes;
    return { chip, start, spill: !!window && cursor > window.start + roomOf(window.minutes) };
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

type Row = { start: number; chip: DayChip };
const isCurrent = (row: Row) =>
  props.now !== null && row.start <= props.now && props.now < row.start + row.chip.minutes;
const isPast = (row: Row) => props.now !== null && row.start + row.chip.minutes <= props.now;
/** Missões numeradas na ordem do dia inteiro, não por janela. */
const questNumber = (index: number, k: number) =>
  props.budget.windows.slice(0, index).reduce((sum, _w, i) => sum + props.chipsIn(i).length, 0) + k + 1;

// ampliada, abre já na missão da vez: de manhã para cá é só rotina que passou
const agendaEl = ref<HTMLElement | null>(null);
watch(
  () => props.wide,
  async (wide) => {
    if (!wide) return;
    await nextTick();
    const list = agendaEl.value;
    const target = list?.querySelector<HTMLElement>('.placed.is-current, .placed:not(.is-past)');
    // deixa à vista o título da janela acima da missão
    if (list && target) list.scrollTop = Math.max(0, target.offsetTop - 52);
  },
);

const totalDone = computed(() => doneMinutes(props.done));
const donePct = computed(() =>
  Math.min(100, (totalDone.value / Math.max(1, props.budget.freeMinutes)) * 100),
);
const doneAt = computed(() =>
  doneByEntry(
    agenda.value.map((entry) => entry.start),
    props.done,
  ),
);

/** Rotina e janelas na ordem do relógio. */
const agenda = computed(() => {
  const list: Array<
    | {
        type: 'fixed';
        key: string;
        start: number;
        name: string;
        kind: string;
        commitment: boolean;
        minutes: number;
      }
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
      commitment: Boolean(f.isCommitment),
      minutes: f.end - f.start,
    });
  }
  props.budget.windows.forEach((w, index) => {
    // janela que já passou e não tem nada some da agenda
    if (!w.minutes && !props.chipsIn(index).length) return;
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
  skipped: 'pulada',
  unregistered: 'não registrada',
};

/** A primeira substituta sugerida entre as âncoras sem registro. */
const substitute = computed(() =>
  isOn('anchor-substitute')
    ? (props.anchors.find((a) => a.status === 'unregistered' && a.substitute)?.substitute ?? null)
    : null,
);

const anchorTitle = (anchor: AnchorDayItem) =>
  `${anchor.name}, ${clock(anchor.start)}: ${STATUS_LABEL[anchor.status]}${
    isAnsweredAnchor(anchor) || props.future ? '' : '. Toque para registrar que aconteceu.'
  }`;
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
.meter {
  position: relative;
}
.meter i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: #a9672a;
}
/* o feito, por cima do planejado */
.meter i.meter-done {
  position: absolute;
  top: 0;
  left: 0;
  background: #3b7a2a;
}
.done-total {
  color: #2f6322;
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
.fixed-row.is-commitment {
  background: rgba(91, 58, 134, 0.18);
}
.fixed-row .what {
  grid-column: 2;
  padding-left: 0.5cqw;
}
.fixed-row .len {
  padding-right: 0.5cqw;
}

/* feito: carimbo verde, o contraponto do planejado */
.done-row {
  min-height: 1.4cqw;
  border-radius: 0 0.3cqw 0.3cqw 0;
  background: rgba(59, 122, 42, 0.16);
  color: #2f6322;
}
.done-row .what {
  padding-left: 0.5cqw;
}
.done-row .when::after {
  background: #3b7a2a;
}
.done-row .len {
  padding-right: 0.5cqw;
  color: inherit;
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
.window.can-take {
  background: rgba(253, 224, 71, 0.22);
  outline: 1px dashed #8a5a10;
}
.window.cant-take {
  opacity: 0.45;
}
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
.placed.is-selected {
  background: rgba(253, 224, 71, 0.5);
}
/* onde a missão vai cair */
.placed.drag-ghost {
  background: rgba(253, 224, 71, 0.45);
  box-shadow: inset 0 2px 0 #8a5a10;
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
.tools {
  display: inline-flex;
  gap: 2px;
  width: 0;
  overflow: hidden;
  vertical-align: middle;
  line-height: 1;
}
.placed:hover .tools,
.placed:focus-within .tools,
.placed.is-selected .tools {
  width: auto;
  margin-left: 0.3cqw;
}
.tool {
  min-width: 1.6em;
  padding: 1px 0;
  border: 1px solid rgba(74, 42, 12, 0.45);
  border-radius: 3px;
  background: rgba(255, 244, 214, 0.85);
  color: #4a2a0c;
  font: inherit;
  cursor: pointer;
}
.tool:disabled {
  opacity: 0.35;
  cursor: default;
}
/* tela sem hover: os botões ficam sempre à mão */
@media (hover: none) {
  .tools {
    width: auto;
    margin-left: 0.3cqw;
  }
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
.is-skipped .anchor .diamond,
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
/* ---- visão ampliada: o diário de campanha. Os blocos dividem a altura toda, na proporção da duração ---- */
.is-wide {
  --gutter: 78px;
  gap: 10px;
  font-size: 15px;
}
.is-wide .summary {
  gap: 16px;
  padding: 0 8px 10px;
  font-size: 17px;
}
.is-wide .meter {
  height: 12px;
  border: 1px solid #6a4520;
  background: rgba(60, 30, 8, 0.22);
}
.is-wide .meter i {
  background: linear-gradient(180deg, #f2c25a, #a9672a);
}
.is-wide .meter i.meter-done {
  background: linear-gradient(180deg, #7bbd55, #2f6322);
}
.is-wide .agenda {
  gap: 8px;
  padding-right: 8px;
}
/* a trilha da campanha: uma corda grossa descendo o dia */
.is-wide .row::before {
  top: -8px;
  bottom: -8px;
  left: calc(var(--gutter) + 12px);
  width: 4px;
  background: repeating-linear-gradient(180deg, #8a5a22 0 7px, #b98a45 7px 12px);
}
.is-wide .row {
  grid-template-columns: var(--gutter) minmax(0, 1fr) auto;
  column-gap: 40px;
}
.is-wide .when {
  padding: 0 0 0 10px;
  text-align: left;
  font-size: 16px;
}
.is-wide .when::after {
  left: calc(var(--gutter) + 7px);
  width: 14px;
  height: 14px;
  margin-top: -7px;
  border: 2px solid #4a2a0c;
  box-sizing: border-box;
  background: #d9a959;
}

/* rotina: faixa de madeira escura */
.is-wide .fixed-row {
  flex: 0 0 auto;
  min-height: 40px;
  border: 2px solid #3a1c08;
  border-radius: 8px;
  background: linear-gradient(180deg, #7a4a24, #5a3214);
  color: #f6e0b0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
}
.is-wide .fixed-row .when,
.is-wide .fixed-row .len {
  padding-left: 10px;
  padding-right: 14px;
  color: #f6e0b0;
}
.is-wide .fixed-row.kind-meal {
  background: linear-gradient(180deg, #9a6a24, #74490f);
}
.is-wide .fixed-row.is-commitment {
  background: linear-gradient(180deg, #6a4a96, #41265f);
}
.is-wide .fixed-row.kind-sleep {
  background: linear-gradient(180deg, #4a4f86, #2d3160);
}

/* janela livre: um capítulo do dia, com faixa própria; cresce com o que tem dentro */
.is-wide .window {
  flex: 1 0 auto;
  gap: 8px;
  padding: 0;
  border-radius: 8px;
}
.is-wide .window-head {
  flex: none;
  min-height: 34px;
  font-style: normal;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 17px;
  letter-spacing: 0.04em;
  color: #6c2410;
}
.is-wide .window-head .what {
  display: flex;
  align-items: center;
  gap: 14px;
}
.is-wide .window-head .what::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, #8a5a22, transparent);
}

/* missão: cartaz de contrato, com selo de cera numerado sobre a trilha */
.is-wide .placed {
  flex: var(--mins, 30) 0 auto;
  grid-template-columns: var(--gutter) minmax(0, 1fr) auto;
  grid-template-rows: auto auto;
  align-content: center;
  row-gap: 2px;
  min-height: 64px;
  padding: 8px 0;
  border: 2px solid #7a4a1c;
  border-left: 10px solid var(--tone, #a9672a);
  border-radius: 10px;
  background: linear-gradient(170deg, #fff0c8 0%, #f0d094 100%);
  box-shadow:
    0 4px 10px rgba(60, 28, 4, 0.35),
    inset 0 0 22px rgba(150, 90, 30, 0.28);
}
.is-wide .placed::before {
  left: calc(var(--gutter) + 4px);
}
.is-wide .placed .when {
  grid-area: 1 / 1 / 3 / 2;
  align-self: center;
}
.is-wide .placed .when::after {
  display: none;
}
.is-wide .seal {
  position: absolute;
  left: calc(var(--gutter) - 11px);
  top: 50%;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  transform: translateY(-50%);
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #d4573c, #7d1b0e 70%);
  box-shadow:
    0 2px 4px rgba(30, 6, 0, 0.55),
    inset 0 0 0 3px rgba(255, 196, 150, 0.22);
  color: #ffe7c4;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 15px;
}
.is-wide .placed .what {
  grid-area: 1 / 2;
  display: -webkit-box;
  overflow: hidden;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  min-height: 0;
  padding: 0;
  border: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 18px;
  font-weight: 400;
  line-height: 1.25;
}
.is-wide .sub {
  grid-area: 2 / 2;
  font-size: 13px;
  color: #7a4a1c;
}
.is-wide .sub b {
  margin-left: 10px;
}
.is-wide .placed .len {
  grid-area: 1 / 3 / 3 / 4;
  display: flex;
  align-items: center;
  gap: 12px;
  padding-right: 14px;
  font-size: 16px;
  font-weight: 700;
}
.is-wide .tools {
  width: auto;
  margin: 0;
  gap: 4px;
}
.is-wide .tool {
  min-width: 30px;
  min-height: 30px;
  border-radius: 6px;
  /* a fonte da guilda desenha as setas minúsculas */
  font-family: system-ui, sans-serif;
  font-size: 18px;
}
.is-wide .placed.is-current {
  border-color: #d99a12;
  background: linear-gradient(170deg, #fff8dc 0%, #ffe08a 100%);
  box-shadow:
    0 0 0 3px rgba(255, 205, 70, 0.55),
    0 0 22px rgba(255, 180, 40, 0.75);
}
.is-wide .placed.is-current .sub b {
  color: #8f2a1b;
}
.is-wide .placed.is-past {
  opacity: 0.65;
  filter: saturate(0.5);
}
.is-wide .placed.is-selected {
  outline: 3px solid #8a5a10;
}
.is-wide .placed.is-spill {
  border-color: #8f2a1b;
}

/* o que sobra livre: a fogueira do acampamento */
.is-wide .free-row,
.is-wide .empty {
  flex: 1 0 auto;
  align-content: center;
  min-height: 44px;
  border: 2px dashed rgba(122, 74, 28, 0.45);
  border-radius: 10px;
}
.is-wide .free-row .what::before {
  content: '🔥 ';
  font-style: normal;
}
.is-wide .free-row .len {
  padding-right: 14px;
}
.is-wide .empty {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
}
.is-wide .done-row {
  flex: 0 0 auto;
  min-height: 36px;
  border: 2px solid #3b7a2a;
  border-radius: 8px;
  background: linear-gradient(180deg, #d9e8b4, #bcd48c);
}
.is-wide .done-row .when,
.is-wide .done-row .len {
  padding-left: 10px;
  padding-right: 14px;
}
.is-wide .anchor-item {
  font-size: 13px;
}
/* tela baixa: a altura vai para as missões */
@media (max-height: 820px) {
  .is-wide {
    gap: 6px;
  }
  .is-wide .summary {
    padding-bottom: 6px;
    font-size: 15px;
  }
  .is-wide .agenda {
    gap: 5px;
  }
  .is-wide .fixed-row,
  .is-wide .done-row {
    min-height: 28px;
  }
  .is-wide .placed {
    min-height: 52px;
    padding: 4px 0;
  }
  .is-wide .anchor-sub {
    display: none;
  }
}
</style>
