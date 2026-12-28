<!--
  Salão de Crônicas no celular: o Diário (fólios por dia), o Bardo e o Mestre, uma folha iluminada de cada vez.
  Com o jogo desligado fica só o Diário, sem abas. No computador é a `ChroniclesRoom.vue`.
-->
<template>
  <PhoneRoom
    class="chron-room"
    title="Crônicas"
    eyebrow="Salão de Crônicas"
    art="chronicles-room"
    art-pos="center top"
    planks
  >
    <template #ambient>
      <PhoneChroniclesStage :game="game" :mouth="bard.mouth.value" :singing="bard.singing.value" />
    </template>
    <div v-if="game" class="ph-tabs chron-tabs" role="tablist" aria-label="Folhas do Salão de Crônicas">
      <button
        v-for="item in TABS"
        :key="item.id"
        type="button"
        role="tab"
        class="ph-tab chron-tab"
        :aria-selected="tab === item.id"
        @click="tab = item.id"
      >
        <svg class="tab-icon" viewBox="0 0 20 20" aria-hidden="true">
          <path
            :d="item.icon"
            fill="none"
            stroke="currentColor"
            stroke-width="1.65"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        {{ item.label }}
      </button>
    </div>

    <div v-show="tab === 'diary' || !game" class="diary">
      <div class="filters" role="group" aria-label="O que mostrar">
        <button
          v-for="item in TIMELINE_FILTERS"
          :key="item.id"
          type="button"
          :aria-pressed="filter === item.id"
          @click="filter = item.id"
        >
          <svg class="filter-icon" viewBox="0 0 20 20" aria-hidden="true">
            <path :d="FILTER_ICONS[item.id]" />
          </svg>
          {{ item.label }}
        </button>
      </div>
      <TimelineDays
        :days="days"
        :state="state"
        :older="older"
        :has-older="hasOlder"
        :empty="emptyText(filter, game)"
        @retry="load"
        @older="loadOlder"
      />
    </div>

    <template v-if="game">
      <section v-if="tab === 'bard'" class="chron-folio bard" aria-label="Crônica do Bardo">
        <PhoneHallFiligree kind="page-corner" class="folio-corner is-tl" />
        <PhoneHallFiligree kind="page-corner" class="folio-corner is-tr" />
        <PhoneHallFiligree kind="page-corner" class="folio-corner is-bl" />
        <PhoneHallFiligree kind="page-corner" class="folio-corner is-br" />
        <span class="folio-medal" aria-hidden="true">
          <svg viewBox="0 0 20 20"><path :d="TABS[1].icon" /></svg>
        </span>
        <div class="folio-crest">
          <h2 class="folio-heading">O Bardo da Guilda</h2>
          <span class="folio-rule" aria-hidden="true" />
        </div>
        <BardVerse :bard="bard" />
      </section>
      <!-- `v-show`: trocar de aba no meio da conversa não apaga o que já foi escrito -->
      <div v-show="tab === 'mentor'" class="chron-folio mentor-folio">
        <PhoneHallFiligree kind="page-corner" class="folio-corner is-tl" />
        <PhoneHallFiligree kind="page-corner" class="folio-corner is-tr" />
        <PhoneHallFiligree kind="page-corner" class="folio-corner is-bl" />
        <PhoneHallFiligree kind="page-corner" class="folio-corner is-br" />
        <span class="folio-medal" aria-hidden="true">
          <svg viewBox="0 0 20 20"><path :d="TABS[2].icon" /></svg>
        </span>
        <MentorSheet @recorded="load" />
      </div>
    </template>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import PhoneChroniclesStage from '~/features/chronicles/components/PhoneChroniclesStage.vue';
import BardVerse from '~/features/chronicles/components/BardVerse.vue';
import MentorSheet from '~/features/chronicles/components/MentorSheet.vue';
import TimelineDays from '~/features/chronicles/components/TimelineDays.vue';
import { useChronicles } from '~/features/chronicles/composables/useChronicles';
import { useGameSwitch } from '~/composables/useGameSwitch';
import {
  TIMELINE_FILTERS,
  emptyText,
  useTimeline,
  type TimelineFilter,
} from '~/features/chronicles/composables/useTimeline';

const TABS = [
  {
    id: 'diary',
    label: 'Diário',
    icon: 'M4 3.5h5.2A1.8 1.8 0 0 1 11 5.3v11.2M16 3.5h-5.2A1.8 1.8 0 0 0 9 5.3M4 3.5v11.5h5.2c1 0 1.8.8 1.8 1.5M16 3.5v11.5h-5.2',
  },
  {
    id: 'bard',
    label: 'Bardo',
    icon: 'M8 14.5V5l7.5-1.5V13M8 14.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm7.5-1.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  },
  {
    id: 'mentor',
    label: 'Mestre',
    icon: 'M15.8 3.2c-3.5.4-7.6 3.4-9.6 7.8L4 16l5-2.2c4.4-2 7.4-6.1 7.8-9.6-.3-.5-.5-.7-1-1ZM8.5 11.5 12 8',
  },
] as const;

const FILTER_ICONS: Record<TimelineFilter, string> = {
  all: 'M10 2.5l2 5.5 5.5 2-5.5 2-2 5.500-2-5.5-5.5-2 5.5-2z',
  task: 'M4 10.5l4 4 8-9',
  memory: 'M5.5 3h9v14l-4.5-3.200L5.5 17z',
};

const { filter, days, hasOlder, state, older, load, loadOlder } = useTimeline();
const bard = useChronicles({ onComposed: load });
const { game } = useGameSwitch();
const tab = ref<(typeof TABS)[number]['id']>('diary');
</script>

<style scoped src="./PhoneChronicles.css"></style>
