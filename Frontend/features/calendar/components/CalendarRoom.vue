<template>
  <div class="calendar-viewport" :class="{ 'is-dragging': !!drag.dragging.value }">
    <PhoneCalendar v-if="isPhone" :calendar="calendar" @open="openItem" @add="openCommitment(null)" />

    <!-- No computador: a Sala de Campanhas pintada, com o calendário encaixado no quadro -->
    <div v-else class="stage" :style="safeBandVars">
      <img
        class="bg"
        :src="CALENDAR_BG_URL"
        alt="Sala de Campanhas da Guilda"
        decoding="async"
        draggable="false"
      />
      <CalendarProps />
      <CalendarFlames />

      <!-- placa pendurada: mês (ou semana) mostrado, com as setas -->
      <header class="sign" :style="rectStyle(CALENDAR_RECTS.sign)">
        <button type="button" class="arrow" aria-label="Anterior" @click="go('previous')">‹</button>
        <h1
          class="sign-title"
          :class="{ 'is-long': calendar.title.value.length > 16 }"
          aria-live="polite"
        >
          {{ calendar.title.value }}
        </h1>
        <button type="button" class="arrow" aria-label="Próximo" @click="go('next')">›</button>
      </header>

      <!-- o pergaminho da arte, esticado até ocupar as tábuas -->
      <div
        class="parchment"
        :style="{
          ...rectStyle(CALENDAR_RECTS.parchment),
          borderWidth: sliceWidth,
          borderImage: parchmentBorder,
        }"
        aria-hidden="true"
      />
      <div class="grid-area" :style="rectStyle(CALENDAR_RECTS.grid)">
        <!-- a folha que sai vira para cima (próximo) ou a nova cai de cima (anterior) -->
        <Transition :name="flip">
          <CalendarBoard
            v-if="calendar.view.value === 'month'"
            :key="`month-${calendar.cursor.value}`"
            :calendar="calendar"
            :drag="drag"
            @select="calendar.select"
            @open="openItem"
          />
          <CalendarWeek
            v-else
            :key="`week-${calendar.cursor.value}`"
            :calendar="calendar"
            :drag="drag"
            @select="calendar.select"
            @open="openItem"
          />
        </Transition>
      </div>

      <!-- placas de latão nas tábuas do quadro -->
      <nav class="bar" :style="rectStyle(CALENDAR_RECTS.bar)" aria-label="Visão do calendário">
        <button type="button" class="plaque" @click="goToday">
          <span class="plaque-text">Hoje</span>
        </button>
        <button
          v-for="option in VIEWS"
          :key="option.id"
          type="button"
          class="plaque"
          :class="{ 'is-pressed': calendar.view.value === option.id }"
          :aria-pressed="calendar.view.value === option.id"
          @click="changeView(option.id)"
        >
          <span class="plaque-text">{{ option.label }}</span>
        </button>
        <button
          type="button"
          class="plaque"
          title="Revisão da semana (tecla R)"
          @click="openWeeklyReview()"
        >
          <span class="plaque-text">Revisão</span>
        </button>
      </nav>

      <!-- rolo da direita: agenda do dia e dos próximos dias -->
      <aside class="agenda-area" :style="rectStyle(CALENDAR_RECTS.agenda)" aria-label="Agenda">
        <CalendarAgenda :calendar="calendar" :drag="drag" @open="openItem" @add="openCommitment(null)" />
      </aside>
    </div>

    <template v-if="!isPhone">
      <!-- presos à janela, não à pintura: o palco passa das bordas da tela -->
      <CalendarFilters />
      <!-- em telas muito largas o palco não chega aos lados: a mesma arte, desfocada, completa a parede -->
      <div
        class="backdrop"
        :style="{ backgroundImage: `url('${CALENDAR_BG_URL}')` }"
        aria-hidden="true"
      />
    </template>

    <!-- missão sendo arrastada -->
    <div
      v-if="drag.dragging.value"
      class="ghost"
      :style="{ left: `${drag.dragging.value.x}px`, top: `${drag.dragging.value.y}px` }"
    >
      {{ drag.dragging.value.title }}
    </div>

    <CalendarTaskCard
      v-if="cardItem"
      :item="cardItem"
      @close="closeCard"
      @conclude="conclude"
      @reschedule="(day) => move(cardItem!.id, day)"
      @open-mural="openInMural"
    />
    <CommitmentCard
      v-if="editing"
      :commitment="editing.commitment"
      :day="calendar.selected.value"
      :save="calendar.saveCommitment"
      :erase="calendar.removeCommitment"
      @close="closeCommitment"
      @saved="onCommitmentSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import CalendarFilters from '~/features/calendar/components/CalendarFilters.vue';
import { useRoute, useRouter } from 'vue-router';
import { useUiGuildStore } from '~/stores/uiGuild';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { openDueItems } from '~/composables/useDueItems';
import { openWeeklyReview } from '~/composables/ui/useWeeklyReviewDialog';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { useCalendar, type CalendarView } from '~/features/calendar/composables/useCalendar';
import { useCalendarDrag } from '~/features/calendar/composables/useCalendarDrag';
import type { CalendarItem, Commitment, DayKey } from '~/features/calendar/composables/calendarDays';
import {
  CALENDAR_BG_URL,
  CALENDAR_PARCHMENT_URL,
  CALENDAR_RECTS,
  CALENDAR_SAFE_BAND,
  PARCHMENT_SLICE,
  rectStyle,
} from '~/features/calendar/composables/useCalendarScene';
import CalendarFlames from '~/features/calendar/components/CalendarFlames.vue';
import CalendarProps from '~/features/calendar/components/CalendarProps.vue';
import CalendarBoard from '~/features/calendar/components/CalendarBoard.vue';
import CalendarWeek from '~/features/calendar/components/CalendarWeek.vue';
import CalendarAgenda from '~/features/calendar/components/CalendarAgenda.vue';
import PhoneCalendar from '~/features/calendar/components/PhoneCalendar.vue';
import CommitmentCard from '~/features/calendar/components/CommitmentCard.vue';
import CalendarTaskCard from '~/features/calendar/components/CalendarTaskCard.vue';

const VIEWS: Array<{ id: CalendarView; label: string }> = [
  { id: 'month', label: 'Mês' },
  { id: 'week', label: 'Semana' },
];

const router = useRouter();
const uiGuild = useUiGuildStore();
const { playPaperFlipSound, playWaxStampSound } = useGuildAudio();
const calendar = useCalendar();

const { isPhone } = usePhoneLayout();

// ---- arrastar missões ----
async function move(taskId: string, day: DayKey) {
  if (await calendar.reschedule(taskId, day)) {
    playWaxStampSound();
    calendar.select(day);
  }
}
const drag = useCalendarDrag((taskId, day) => void move(taskId, day));

// ---- navegação ----
/** 'page-next': a folha de agora vira e sai; 'page-prev': a folha anterior cai por cima */
const flip = ref<'page-next' | 'page-prev'>('page-next');

function go(direction: 'previous' | 'next') {
  playPaperFlipSound();
  flip.value = direction === 'next' ? 'page-next' : 'page-prev';
  calendar[direction]();
}
function goToday() {
  playPaperFlipSound();
  flip.value = 'page-next';
  calendar.goToday();
}
function changeView(view: CalendarView) {
  if (view === calendar.view.value) return;
  playPaperFlipSound();
  flip.value = 'page-next';
  calendar.setView(view);
}

// ---- cartão da missão ----
const cardId = ref<string | null>(null);
let returnFocus: HTMLElement | null = null;

/** sempre o dado mais novo: o cartão acompanha o prazo e a situação depois de mudar */
const cardItem = computed<CalendarItem | null>(
  () =>
    calendar.items.value.find(
      (item) => item.id === cardId.value && (item.kind === 'task' || item.kind === 'habit'),
    ) ?? null,
);

function openItem(item: CalendarItem) {
  calendar.select(item.day);
  if (item.commitment) return openCommitment(item.commitment);
  if (item.due) return openDueItems(item.due.id);
  if (item.kind !== 'task' && item.kind !== 'habit') return;
  returnFocus = document.activeElement as HTMLElement | null;
  cardId.value = item.id;
}

function closeCard() {
  cardId.value = null;
  returnFocus?.focus?.();
  returnFocus = null;
}

async function conclude() {
  if (!cardId.value) return;
  if (await calendar.conclude(cardId.value)) {
    playWaxStampSound();
    closeCard();
  }
}

// ---- cartão do compromisso ----
const editing = ref<{ commitment: Commitment | null } | null>(null);

function openCommitment(commitment: Commitment | null) {
  returnFocus = document.activeElement as HTMLElement | null;
  editing.value = { commitment };
}

function closeCommitment() {
  editing.value = null;
  returnFocus?.focus?.();
  returnFocus = null;
}

function onCommitmentSaved(day: DayKey) {
  closeCommitment();
  calendar.select(day);
}

function openInMural() {
  if (!cardId.value) return;
  void router.push({ path: '/tasks', query: { taskId: cardId.value } });
}

// o aviso de vencimento abre o calendário já com a janela
const route = useRoute();
watch(
  () => route.query.vencimentos,
  (asked) => {
    if (!asked) return;
    openDueItems();
    void router.replace({ query: {} });
  },
  { immediate: true },
);
// o aviso de um compromisso abre o dia dele
watch(
  () => route.query.dia,
  (day) => {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    calendar.select(day);
    void router.replace({ query: {} });
  },
  { immediate: true },
);

onMounted(() => {
  uiGuild.setActiveRoom('calendar');
  void calendar.load();
});

const safeBandVars = {
  '--band-top': String(CALENDAR_SAFE_BAND.top),
  '--band-bottom': String(CALENDAR_SAFE_BAND.bottom),
};

// o pergaminho é uma imagem de nove partes: os cantos (pregos e rasgos) não esticam
const sliceWidth = `${((PARCHMENT_SLICE / 3840) * 100).toFixed(4)}cqw`;
const parchmentBorder = `url('${CALENDAR_PARCHMENT_URL}') ${PARCHMENT_SLICE} fill / ${sliceWidth} / 0 stretch`;
</script>

<style scoped>
.calendar-viewport {
  position: fixed;
  inset: 0;
  isolation: isolate;
  overflow: hidden;
  background: #0d0806;
  color: #f3dcaa;
}

.calendar-viewport.is-dragging,
.calendar-viewport.is-dragging :deep(*) {
  cursor: grabbing;
}

/*
 * Palco com a proporção da arte, ampliado até cobrir a tela. Em janelas mais largas que a arte sobra
 * altura; o corte cai mais embaixo (no tapete) do que em cima, onde ficam os estandartes e a placa.
 * Dois limites mantêm a faixa segura (placa do mês até as placas de latão) na tela: o palco sobe o que
 * faltar embaixo e para de crescer quando a faixa já ocupa a altura toda.
 */
.stage {
  --cover-w: max(100vw, calc(100dvh * 3840 / 2143));
  --band-w: calc(100dvh * 3840 / 2143 / (var(--band-bottom) - var(--band-top)));
  --stage-w: min(var(--cover-w), var(--band-w));
  --stage-h: calc(var(--stage-w) * 2143 / 3840);
  position: absolute;
  /* centralizado; em telas quase quadradas anda para a esquerda até a agenda (91%) caber, sem cortar o quadro (28%) */
  left: max(
    min(calc((100vw - var(--stage-w)) / 2), calc(100vw - var(--stage-w) * 0.93)),
    calc(var(--stage-w) * -0.28)
  );
  top: min(calc((100dvh - var(--stage-h)) * 0.25), calc(100dvh - var(--stage-h) * var(--band-bottom)));
  width: var(--stage-w);
  height: var(--stage-h);
  container-type: size;
}

.bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
  user-select: none;
}

.backdrop {
  display: none;
}

/* mais larga que a faixa segura: 3840 / 2143 / 0,8 = 2,24 */
@media (min-aspect-ratio: 224 / 100) {
  .backdrop {
    position: absolute;
    inset: -30px;
    z-index: -1;
    display: block;
    background-position: center;
    background-size: cover;
    filter: blur(14px) brightness(0.8);
    pointer-events: none;
  }

  /* as bordas da arte se dissolvem no fundo, sem emenda */
  .bg {
    --fade: clamp(0px, calc((100vw - var(--stage-w)) / 2), 5cqw);
    -webkit-mask: linear-gradient(
      90deg,
      transparent,
      #000 var(--fade) calc(100% - var(--fade)),
      transparent
    );
    mask: linear-gradient(90deg, transparent, #000 var(--fade) calc(100% - var(--fade)), transparent);
  }
}

/* ---------- placa ---------- */
.sign {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6cqw;
  padding: 0 0.4cqw;
  box-sizing: border-box;
}

.sign-title {
  flex: 1;
  margin: 0;
  text-align: center;
  white-space: nowrap;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: max(15px, 1.9cqw);
  font-weight: 700;
  letter-spacing: 0.03em;
  color: #f3d27a;
  text-shadow:
    0 1px 0 #2a1204,
    0 -1px 0 rgba(255, 236, 170, 0.35),
    0 0 0.7cqw rgba(0, 0, 0, 0.7);
}

.sign-title.is-long {
  font-size: max(13px, 1.45cqw);
}

.arrow {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: max(26px, 2.3cqw);
  height: max(26px, 2.3cqw);
  padding: 0 0 0.15cqw;
  border: 2px solid #3a1c08;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f2d58a, #b0851f 62%, #6b4a10);
  color: #2e1606;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: max(16px, 1.7cqw);
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 0.2cqw 0.35cqw rgba(0, 0, 0, 0.55);
  transition:
    transform 0.15s ease,
    filter 0.15s ease;
}

.arrow:hover {
  transform: scale(1.1);
  filter: brightness(1.12);
}

.arrow:active {
  transform: scale(0.95);
}

.arrow:focus-visible {
  outline: 2px solid #fde047;
  outline-offset: 2px;
}

/* ---------- quadro ---------- */
.parchment {
  position: absolute;
  box-sizing: border-box;
  border-style: solid;
  border-color: transparent;
  pointer-events: none;
}

.grid-area {
  position: absolute;
  /* profundidade do giro da folha */
  perspective: 1800px;
}

/*
 * Virar a página: a folha gira em torno da borda de cima, como num calendário de parede. Ela ganha
 * um fundo de papel logo no início (sem ele só as células girariam, soltas no ar) e some depois dos
 * 90°, quando o verso fica escondido.
 */
.grid-area :deep(.page-next-leave-active),
.grid-area :deep(.page-prev-enter-active) {
  z-index: 3;
  transform-origin: 50% 0;
  backface-visibility: hidden;
  border-radius: 0.4cqw;
  will-change: transform;
}

.grid-area :deep(.page-next-leave-active) {
  animation: pageTurnOut 0.6s cubic-bezier(0.55, 0, 0.7, 0.4) both;
}

.grid-area :deep(.page-prev-enter-active) {
  animation: pageTurnOut 0.6s cubic-bezier(0.3, 0.6, 0.45, 1) reverse both;
}

@keyframes pageTurnOut {
  0% {
    transform: rotateX(0deg);
    background-color: rgba(246, 176, 96, 0);
    box-shadow: 0 0 0 rgba(30, 8, 0, 0);
  }
  14% {
    background-color: rgba(246, 176, 96, 0.97);
  }
  100% {
    transform: rotateX(-102deg);
    background-color: rgba(246, 176, 96, 0.97);
    box-shadow: 0 1.4cqw 2.4cqw rgba(30, 8, 0, 0.55);
  }
}

/* ---------- placas de latão (as mesmas do botão "Novo Projeto" da biblioteca) ---------- */
.bar {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.plaque {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24%;
  aspect-ratio: 150 / 41;
  padding: 0;
  border: 0;
  background: none;
  color: #3d1700;
  font-family: 'IM Fell English SC', var(--font-guild-title, 'Cinzel', serif);
  font-size: max(11px, 1cqw);
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  filter: drop-shadow(0 0.22cqw 0.2cqw rgba(30, 8, 0, 0.7));
  transition:
    transform 0.18s ease,
    filter 0.18s ease;
}

.plaque::before,
.plaque::after {
  content: '';
  position: absolute;
  inset: 0;
}

.plaque::before {
  background: url('/imagens/library/plaque.webp') center / 100% 100% no-repeat;
}

/* reflexo que corre pelo metal, recortado no formato da placa */
.plaque::after {
  background: linear-gradient(105deg, transparent 42%, rgba(255, 246, 205, 0.75) 50%, transparent 58%)
    100% 0 / 300% 100% no-repeat;
  -webkit-mask: url('/imagens/library/plaque.webp') center / 100% 100% no-repeat;
  mask: url('/imagens/library/plaque.webp') center / 100% 100% no-repeat;
  mix-blend-mode: screen;
  opacity: 0;
}

.plaque-text {
  position: relative;
  z-index: 1;
  text-shadow:
    0 1px 0 rgba(255, 228, 150, 0.85),
    0 -0.5px 0 rgba(40, 10, 0, 0.45);
}

.plaque:hover,
.plaque:focus-visible {
  transform: translateY(-8%);
  filter: brightness(1.1) drop-shadow(0 0.45cqw 0.35cqw rgba(30, 8, 0, 0.65));
}

.plaque:hover::after,
.plaque:focus-visible::after {
  opacity: 1;
  background-position: 0 0;
  transition: background-position 0.7s ease;
}

.plaque:active,
.plaque.is-pressed {
  transform: translateY(6%);
  filter: brightness(0.88) saturate(1.1) drop-shadow(0 0.1cqw 0.1cqw rgba(30, 8, 0, 0.75));
}

.plaque:focus-visible {
  outline: 2px solid #fde047;
  outline-offset: 3px;
}

/* ---------- rolo ---------- */
.agenda-area {
  position: absolute;
}

/* missão arrastada: um bilhete preso ao ponteiro */
.ghost {
  position: fixed;
  z-index: 50;
  max-width: 240px;
  padding: 6px 10px;
  border: 1px solid rgba(80, 40, 10, 0.6);
  border-radius: 3px;
  background: linear-gradient(170deg, #f6e4b6, #ecd29a);
  color: #3a2410;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 13px;
  font-weight: 700;
  transform: translate(-50%, -130%) rotate(-2deg);
  box-shadow: 0 8px 16px rgba(0, 0, 0, 0.55);
  pointer-events: none;
}
</style>
