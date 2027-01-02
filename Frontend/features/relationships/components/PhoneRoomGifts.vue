<!-- Presentes: o que pede um passo agora, as ideias, as datas importantes e a pesquisa. -->
<template>
  <PhoneAcademyPage
    title="Presentes"
    :sub="`para ${person.displayName}`"
    art="room-gifts"
    back-label="Voltar ao Quarto"
    @close="$emit('close')"
  >
    <template #top>
      <PhoneAcademySeg v-model="part" label="Presentes" :options="parts" />
    </template>

    <template v-if="part === 'ideas'">
      <section v-if="next && step" class="rp-now">
        <p class="rp-kicker">{{ next.occasionTitle || 'O próximo passo' }}</p>
        <button type="button" class="rp-main" @click="openId = next.id">
          <strong>{{ next.title }}</strong
          ><small>{{ giftPlan(next) || giftLine(next) }}</small>
        </button>
        <p v-if="next.timeline.deliveryRiskWarning" class="lf-notice">
          {{ next.timeline.deliveryRiskWarning }}
        </p>
        <div class="rp-steps" role="img" :aria-label="`${step.done} de ${step.of} passos`">
          <i v-for="n in step.of" :key="n" :class="{ 'is-done': n <= step.done }" />
        </div>
        <button type="button" class="lf-go" :disabled="busy" data-action="gift-step" @click="walk(next)">
          {{ step.button }}
        </button>
      </section>
      <template v-if="others.length">
        <h3 class="lf-heading">
          {{ next ? 'Outras ideias' : 'Ideias' }}<small>{{ others.length }}</small>
        </h3>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="gift in others"
            :key="gift.id"
            :icon="gift.origin === 'she_asked' ? 'star' : 'gift'"
            :title="gift.title"
            :tag="giftTag(gift, person.displayName)"
            :line="giftLine(gift)"
            @open="openId = gift.id"
          />
        </ul>
      </template>
      <div v-if="!giftIdeas.length" class="lf-blank">
        <PhoneRoomMedal name="gifts" />
        <p>
          <strong>Nenhuma ideia guardada</strong>
          Ouviu “queria tanto um desses”? Guarde aqui antes que escape.
        </p>
      </div>
      <button v-if="offDateTreat?.enabled" type="button" class="rp-line" :disabled="busy" @click="treat">
        <PhoneRoomMedal name="gifts" />
        <span>
          <strong>{{ offDateTreat.suggestion?.title || 'Mimo fora de data' }}</strong>
          {{ offDateTreat.suggestion?.hint || 'ver uma ideia das suas notas' }}
        </span>
        <i aria-hidden="true">›</i>
      </button>
      <button v-if="giftHistory.length" type="button" class="rp-line" @click="pastOpen = true">
        <PhoneRoomMedal name="journal" />
        <span
          ><strong>O que já foi dado</strong
          >{{ giftHistory.length === 1 ? '1 presente' : `${giftHistory.length} presentes` }}, para não
          repetir</span
        >
        <i aria-hidden="true">›</i>
      </button>
    </template>

    <template v-else-if="part === 'days'">
      <section v-if="days[0]" class="rp-ticket">
        <div class="rp-day">
          <b>{{ Number(days[0].schedule.nextOccurrence.slice(8)) }}</b>
          {{ monthName(days[0].schedule.nextOccurrence) }}
        </div>
        <button type="button" class="rp-main" @click="openDay(days[0])">
          <strong>{{ days[0].title }}</strong>
          <small>
            {{ daysLeft(days[0].schedule.daysUntil) }} ·
            {{ days[0].recurringYearly ? 'todo ano' : 'uma vez só' }}<br />
            {{ alertsOf(days[0]) }}
          </small>
        </button>
      </section>
      <ul v-if="days.length > 1" class="rp-list">
        <PhoneRoomRow
          v-for="item in days.slice(1)"
          :key="item.id"
          icon="day"
          :title="item.title"
          :line="`${shortDate(item.schedule.nextOccurrence)} · ${daysLeft(item.schedule.daysUntil).toLowerCase()}`"
          @open="openDay(item)"
        />
      </ul>
      <div v-if="!days.length" class="lf-blank">
        <PhoneRoomMedal name="gifts" />
        <p><strong>Nenhuma data</strong>Aniversários e dias que não dá para esquecer.</p>
      </div>
    </template>

    <PhoneRoomResearch v-else :vault="vault" :person="person" place="gifts" />

    <template v-if="part !== 'research'" #foot>
      <button
        v-if="part === 'ideas'"
        type="button"
        class="lf-go"
        data-action="new-gift"
        @click="adding = true"
      >
        Nova ideia
      </button>
      <button v-else type="button" class="lf-go" data-action="new-day" @click="openDay(null)">
        Nova data
      </button>
    </template>

    <PhoneRoomGiftSheet v-if="adding" :vault="vault" :person="person" @close="adding = false" />
    <PhoneRoomDaySheet
      v-else-if="dayOpen"
      :vault="vault"
      :person="person"
      :day="day"
      @close="dayOpen = false"
    />
    <PhoneRoomPast
      v-else-if="pastOpen && !open"
      :vault="vault"
      title="O que já foi dado"
      icon="gift"
      :items="given"
      @open="openId = $event"
      @close="pastOpen = false"
    />
    <PhoneRoomGiftView
      v-if="open"
      :key="open.id"
      :vault="vault"
      :person="person"
      :gift="open"
      :giving="giving"
      @close="shut"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { GiftView, ImportantDateView } from '../care-gifts.types';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { shortDate } from '../phoneRoom';
import {
  daysLeft,
  giftLine,
  giftPlan,
  giftStep,
  giftTag,
  monthName,
  nextGift,
  sortDates,
} from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomDaySheet from './PhoneRoomDaySheet.vue';
import PhoneRoomGiftSheet from './PhoneRoomGiftSheet.vue';
import PhoneRoomGiftView from './PhoneRoomGiftView.vue';
import PhoneRoomMedal from './PhoneRoomMedal.vue';
import PhoneRoomPast from './PhoneRoomPast.vue';
import PhoneRoomResearch from './PhoneRoomResearch.vue';
import PhoneRoomRow from './PhoneRoomRow.vue';

type Part = 'ideas' | 'days' | 'research';
const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
defineEmits<{ close: [] }>();

const { giftIdeas, giftHistory, importantDates, offDateTreat, busy } = props.vault;
const part = ref<Part>('ideas');
const parts = computed<Array<{ id: Part; label: string }>>(() => [
  { id: 'ideas', label: 'Ideias' },
  { id: 'days', label: 'Datas' },
  ...(props.person.role === 'partner' ? [{ id: 'research' as const, label: 'Pesquisar' }] : []),
]);

const next = computed(() => nextGift(giftIdeas.value));
const step = computed(() => (next.value ? giftStep(next.value) : null));
const others = computed(() => giftIdeas.value.filter((gift) => gift !== next.value));
const given = computed(() =>
  giftHistory.value.map((gift) => ({
    id: gift.id,
    title: gift.title,
    line: [gift.givenAt ? shortDate(gift.givenAt) : '', gift.reactionNote].filter(Boolean).join(' · '),
  })),
);

const adding = ref(false);
const pastOpen = ref(false);
const openId = ref<string | null>(null);
/** a folha do presente já abre perguntando como foi */
const giving = ref(false);
const open = computed(
  () => [...giftIdeas.value, ...giftHistory.value].find((gift) => gift.id === openId.value) ?? null,
);
function shut() {
  openId.value = null;
  giving.value = false;
}
function walk(gift: GiftView) {
  const { status } = giftStep(gift);
  if (status !== 'given') {
    void props.vault.updateGift(gift.id, { status }, props.person.id);
    return;
  }
  giving.value = true;
  openId.value = gift.id;
}
const treat = () => props.vault.previewOffDateTreat(props.person.id);

const days = computed(() => sortDates(importantDates.value));
const day = ref<ImportantDateView | null>(null);
const dayOpen = ref(false);
function openDay(item: ImportantDateView | null) {
  day.value = item;
  dayOpen.value = true;
}
function alertsOf(item: ImportantDateView): string {
  const dates = item.schedule.alertDates.map((alert) => shortDate(alert.date));
  if (!dates.length) return 'Sem avisos pela frente';
  return `${dates.length === 1 ? 'Aviso' : 'Avisos'} em ${dates.join(', ')}`;
}
</script>
