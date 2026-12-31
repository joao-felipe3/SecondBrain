<!--
  O resumo do Gabinete no celular: a tela responde "o que faço agora?". Um cartão com o tempo livre, o que pede
  resposta em linhas e só os próximos horários. O dia inteiro (janelas, missões e arrastar) fica a um toque.
-->
<template>
  <div class="summary">
    <section v-if="!day.plan.value.away" class="hero" aria-label="Agora">
      <span class="medal" aria-hidden="true"><Hourglass :size="26" /></span>
      <PhoneHallFiligree kind="page-corner" class="corner is-bl" />
      <PhoneHallFiligree kind="page-corner" class="corner is-br" />
      <p class="hero-eyebrow">{{ hero.eyebrow }}</p>
      <h2 class="hero-title">{{ hero.title }}</h2>
      <span class="hero-rule" aria-hidden="true">◆</span>
      <p class="hero-note">{{ hero.note }}</p>
      <p v-if="queued" class="hero-note">Na fila: {{ queued }}</p>
      <PhoneHeroButton
        v-if="state.phase !== 'over'"
        class="hero-distribute"
        :disabled="!canDistribute"
        @click="$emit('distribute')"
      >
        Distribuir dia
      </PhoneHeroButton>
    </section>

    <button v-if="day.chips.value.length" type="button" class="row missions" @click="$emit('full-day')">
      <span class="row-badge is-wax">{{ day.tray.value.length || day.chips.value.length }}</span>
      <span class="row-text">{{
        day.tray.value.length ? 'Missões sem horário' : 'Missões do dia'
      }}</span>
      <span class="row-more" aria-hidden="true">›</span>
    </button>

    <template v-for="anchor in pending" :key="anchor.blockId">
      <button
        type="button"
        class="row pending"
        :aria-expanded="openId === anchor.blockId"
        @click="openId = openId === anchor.blockId ? null : anchor.blockId"
      >
        <span class="row-badge" aria-hidden="true"><Anchor :size="17" /></span>
        <span class="row-text">
          {{ anchor.name }}
          <small>{{ clock(anchor.start) }} · falta registrar</small>
        </span>
        <span class="row-more" aria-hidden="true">›</span>
      </button>
      <PhoneDayAnchor
        v-if="openId === anchor.blockId"
        :anchor="anchor"
        :future="false"
        @complete="$emit('complete-anchor', anchor.blockId)"
        @skip="$emit('skip-anchor', anchor.blockId)"
        @open="$emit('open-anchor', anchor.blockId)"
      />
    </template>

    <WeekPriorities class="ph-paper week" />
    <CyclePlanLine class="ph-paper plan-line" @open="$emit('open-plan')" />
    <WeekFitLine class="ph-paper plan-line" @open="$emit('open-plan')" />
    <HeldHeavyLine class="ph-paper plan-line" :light="day.plan.value.lightDay" />
    <RecoveryDayLine
      class="ph-paper plan-line"
      :cycle-day="day.plan.value.cycleDay"
      :light="day.plan.value.lightDay"
    />
    <TrainingDayLine class="ph-paper plan-line" :training="day.plan.value.trainingDay" />

    <section v-if="after.length" aria-label="Depois">
      <h2 class="after-title">Depois</h2>
      <ol class="after">
        <li v-for="entry in after" :key="entry.key" :class="{ 'is-free': entry.type === 'window' }">
          <time>{{ clock(entry.start) }}</time>
          <PhoneDayMark :entry="entry" hourglass />
          <span class="after-name">{{ nameOf(entry) }}</span>
        </li>
      </ol>
    </section>

    <div class="pills">
      <button v-if="canReschedule" type="button" class="pill" @click="$emit('reschedule')">
        Atrasei, reorganizar
      </button>
      <button type="button" class="pill full-day" @click="$emit('full-day')">
        <List :size="16" aria-hidden="true" />Ver o dia todo
      </button>
      <button type="button" class="pill" @click="$emit('close-day')">
        <Moon :size="16" aria-hidden="true" />Encerrar o dia
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Anchor, Hourglass, List, Moon } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import PhoneHeroButton from '~/components/phone/PhoneHeroButton.vue';
import { isAnsweredAnchor } from '~/composables/utils/anchorStack';
import { clock } from '~/composables/utils/dayAllocation';
import type { NowState } from '~/composables/utils/dayNow';
import PhoneDayAnchor from '~/features/day/components/PhoneDayAnchor.vue';
import PhoneDayMark from '~/features/day/components/PhoneDayMark.vue';
import type { useDay } from '~/features/day/composables/useDay';
import type { AgendaEntry } from '~/features/day/utils/dayAgenda';
import HeldHeavyLine from '~/features/durability/components/HeldHeavyLine.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import CyclePlanLine from '~/features/mirror/components/CyclePlanLine.vue';
import RecoveryDayLine from '~/features/mirror/components/RecoveryDayLine.vue';
import TrainingDayLine from '~/features/training/components/TrainingDayLine.vue';
import WeekFitLine from '~/features/mirror/components/WeekFitLine.vue';
import WeekPriorities from '~/features/planning/components/WeekPriorities.vue';
import { minutesText } from '~/features/tasks/composables/taskRow';

const props = defineProps<{
  day: ReturnType<typeof useDay>;
  state: NowState;
  /** Minuto do dia: o resumo só existe para hoje. */
  minute: number;
  entries: AgendaEntry[];
  canDistribute: boolean;
  canReschedule: boolean;
}>();
defineEmits<{
  (e: 'complete-anchor' | 'skip-anchor' | 'open-anchor', blockId: string): void;
  (e: 'full-day' | 'close-day' | 'distribute' | 'reschedule' | 'open-plan'): void;
}>();

const openId = ref<string | null>(null);

const span = (minutes: number) => minutesText(minutes) || '0 min';
const freeInDay = computed(() => `${span(props.day.budget.value?.freeMinutes ?? 0)} livres no dia`);

const hero = computed(() => {
  const { phase, block, window, minutesLeft } = props.state;
  if (phase === 'over' || !window) {
    return { eyebrow: 'Agora', title: 'O dia acabou', note: 'Não há mais janela livre hoje.' };
  }
  if (phase === 'free') {
    return {
      eyebrow: `Agora · livre até ${clock(window.end)}`,
      title: `${span(minutesLeft)} para usar`,
      note: freeInDay.value,
    };
  }
  return {
    eyebrow: block ? `Agora · ${block.name} até ${clock(block.end)}` : 'Daqui a pouco',
    title: `Livre às ${clock(window.start)}`,
    note: `${span(minutesLeft)} nessa janela · ${freeInDay.value}`,
  };
});

/** A missão já posta na janela do cartão; sugestão sem janela não aparece como marcada. */
const queued = computed(() => {
  const first = props.state.quests[0];
  return first && props.day.placed.value[first.id] !== undefined ? first.name : '';
});

/** A âncora que já começou e não teve resposta: ela não some com o tempo. */
const pending = computed(() =>
  props.day.anchors.value.filter((a) => !isAnsweredAnchor(a) && a.start <= props.minute),
);

const after = computed(() => props.entries.filter((e) => e.start > props.minute).slice(0, 3));

function nameOf(entry: AgendaEntry): string {
  if (entry.type === 'anchor') return entry.anchor.name;
  if (entry.type !== 'window') return entry.name;
  return `Livre · ${span(entry.window.minutes)}`;
}
</script>

<style scoped src="./PhoneDayNow.css"></style>
