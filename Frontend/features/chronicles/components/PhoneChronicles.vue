<!--
  Salão de Crônicas no celular: o Diário (a linha do tempo, um cartão por dia), o Bardo e o Mestre, uma folha de cada
  vez. Com o jogo desligado fica só o Diário, sem abas. No computador é a `ChroniclesRoom.vue`.
-->
<template>
  <PhoneRoom title="Crônicas" art="chronicles" planks>
    <div v-if="game" class="ph-tabs" role="tablist" aria-label="Folhas do Salão de Crônicas">
      <button
        v-for="item in TABS"
        :key="item.id"
        type="button"
        role="tab"
        class="ph-tab"
        :aria-selected="tab === item.id"
        @click="tab = item.id"
      >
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
      <section v-if="tab === 'bard'" class="ph-paper bard" aria-label="Crônica do Bardo">
        <BardVerse :bard="bard" />
      </section>
      <!-- `v-show`: trocar de aba no meio da conversa não apaga o que já foi escrito -->
      <div v-show="tab === 'mentor'" class="ph-paper">
        <MentorSheet @recorded="load" />
      </div>
    </template>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import BardVerse from '~/features/chronicles/components/BardVerse.vue';
import MentorSheet from '~/features/chronicles/components/MentorSheet.vue';
import TimelineDays from '~/features/chronicles/components/TimelineDays.vue';
import { useChronicles } from '~/features/chronicles/composables/useChronicles';
import { useGameSwitch } from '~/features/chronicles/composables/useGameSwitch';
import { TIMELINE_FILTERS, emptyText, useTimeline } from '~/features/chronicles/composables/useTimeline';

const TABS = [
  { id: 'diary', label: 'Diário' },
  { id: 'bard', label: 'Bardo' },
  { id: 'mentor', label: 'Mestre' },
] as const;

const { filter, days, hasOlder, state, older, load, loadOlder } = useTimeline();
const bard = useChronicles({ onComposed: load });
const { game } = useGameSwitch();
const tab = ref<(typeof TABS)[number]['id']>('diary');
</script>

<style scoped>
.diary {
  --more: #ffe19a;
}

.filters {
  display: flex;
  gap: 8px;
  margin: 4px 0 12px;
}

.filters button {
  flex: auto;
  min-height: 44px;
  border: 1px solid #a98457;
  border-radius: 22px;
  background: #1d1714;
  color: #f3e6cc;
  font-size: 0.94rem;
}

.filters button[aria-pressed='true'] {
  background: #ecd6a8;
  color: #2d1a0c;
  font-weight: 600;
}

.filters button:focus-visible {
  outline: 3px solid #ffd98a;
  outline-offset: 1px;
}

.diary :deep(.day) {
  margin-bottom: 10px;
  padding: 14px 16px;
  border-radius: 8px;
  background: linear-gradient(#f7e9c9, #ecd6a8);
  color: #2d1a0c;
}

.diary :deep(h2) {
  margin-bottom: 6px;
  padding-bottom: 4px;
  font-size: 1.02rem;
  font-weight: 600;
}

.diary :deep(small) {
  font-size: 0.85rem;
  font-weight: 500;
}

.diary :deep(li) {
  gap: 10px;
  padding: 5px 0;
  font-size: 0.96rem;
  line-height: 1.4;
}

.diary :deep(strong) {
  font-weight: 600;
}

.diary :deep(li p) {
  font-size: 0.94rem;
}

.diary :deep(.note) {
  margin: 28px 12px;
  color: #dcc6a0;
  text-align: center;
}

.diary :deep(.more) {
  display: block;
  min-height: 44px;
  margin: 6px auto;
  padding: 0 12px;
}

.bard {
  padding: 24px 20px;
  text-align: center;
}

.bard :deep(.wax-seal) {
  font-size: 1.15rem;
}
</style>
