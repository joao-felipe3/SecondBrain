<!-- Encontros: o próximo marcado e o que falta nele, as ideias guardadas e a pesquisa. -->
<template>
  <PhoneAcademyPage
    title="Encontros"
    :sub="`com ${person.displayName}`"
    art="room-dates"
    back-label="Voltar ao Quarto"
    @close="$emit('close')"
  >
    <template #top>
      <PhoneAcademySeg
        v-model="part"
        label="Encontros"
        :options="[
          { id: 'set', label: 'Marcados' },
          { id: 'ideas', label: 'Ideias' },
          { id: 'research', label: 'Pesquisar' },
        ]"
      />
    </template>

    <template v-if="part === 'set'">
      <section v-if="blocks.next" class="rp-ticket">
        <div class="rp-day">
          <b>{{ Number(blocks.next.date.slice(8)) }}</b
          >{{ dayName(blocks.next.date) }}
        </div>
        <button type="button" class="rp-main" @click="openId = blocks.next.id">
          <strong>{{ blocks.next.title }}</strong>
          <small>
            {{ blockLine(blocks.next) }}
            <template v-if="blocks.next.routineCommitmentId">
              <br />Na agenda aparece só “Reservado”
            </template>
          </small>
        </button>
      </section>
      <div v-for="item in toReserve" :key="item.id" class="lf-box">
        <div>
          <strong>Falta fazer a reserva</strong>{{ item.title }}, {{ nearDay(item.date, today) }}
        </div>
        <button type="button" class="lf-plain" :disabled="busy" @click="reserved(item.id)">
          Reservei
        </button>
      </div>
      <template v-for="group in groups" :key="group.title">
        <h3 class="lf-heading">{{ group.title }}</h3>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="item in group.items"
            :key="item.id"
            :icon="item.isRitual ? 'again' : 'day'"
            :title="item.title"
            :line="`${upperFirst(group.weekly ? dayName(item.date) : nearDay(item.date, today))} · ${blockLine(item)}`"
            @open="openId = item.id"
          >
            <button
              v-if="group.past"
              type="button"
              class="lf-plain"
              :disabled="busy"
              @click="finish(item.id)"
            >
              Aconteceu
            </button>
          </PhoneRoomRow>
        </ul>
      </template>
      <template v-if="weekSpaceWarning?.shouldWarn">
        <p class="lf-notice">{{ weekSpaceWarning.message }}</p>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="slot in weekSpaceWarning.suggestedSlots.slice(0, 3)"
            :key="`${slot.date}-${slot.startMinute}`"
            icon="day"
            :title="`${upperFirst(nearDay(slot.date, today))} às ${hourText(slot.startMinute)}`"
            :line="`${spanText(slot.freeMinutes)} livres`"
            @open="book({ date: slot.date, startMinute: slot.startMinute })"
          >
            <button
              type="button"
              class="lf-plain"
              @click="book({ date: slot.date, startMinute: slot.startMinute })"
            >
              Usar
            </button>
          </PhoneRoomRow>
        </ul>
      </template>
      <div v-if="!blocks.next && !groups.length && !weekSpaceWarning?.shouldWarn" class="lf-blank">
        <PhoneRoomMedal name="dates" />
        <p><strong>Nada marcado</strong>Reserve um tempo de vocês antes que a semana encha.</p>
      </div>
    </template>

    <template v-else-if="part === 'ideas'">
      <button type="button" class="rp-line" data-action="what-fits" @click="sheet = 'fits'">
        <PhoneRoomMedal name="dates" />
        <span><strong>O que cabe no dia?</strong>pelo tempo livre, dinheiro e energia</span>
        <i aria-hidden="true">›</i>
      </button>
      <PhoneRoomChips
        :model-value="filter"
        :options="[
          { id: 'all', label: 'Todas' },
          { id: 'new', label: 'Algo novo juntos' },
          { id: 'repeat', label: 'Repetir' },
        ]"
        label="Que ideias mostrar"
        @pick="filter = $event"
      />
      <ul v-if="shown.length" class="rp-list">
        <PhoneRoomRow
          v-for="item in shown"
          :key="item.id"
          :icon="item.wantToRepeat ? 'again' : 'star'"
          :title="item.title"
          :tag="item.tried ? 'Já fizemos' : ''"
          :line="ideaLine(item)"
          @open="openIdea(item)"
        >
          <button type="button" class="lf-plain" @click="book({ idea: item })">Marcar</button>
        </PhoneRoomRow>
      </ul>
      <div v-else class="lf-blank">
        <PhoneRoomMedal name="dates" />
        <p v-if="dateIdeas.length"><strong>Nada com esse filtro</strong>Veja todas as ideias.</p>
        <p v-else><strong>Nenhuma ideia</strong>Guarde aqui o que vocês querem fazer um dia.</p>
      </div>
    </template>

    <PhoneRoomResearch v-else :vault="vault" :person="person" place="dates" />

    <template v-if="part !== 'research'" #foot>
      <button
        v-if="part === 'set'"
        type="button"
        class="lf-go"
        data-action="new-block"
        @click="book({})"
      >
        Reservar um tempo
      </button>
      <button v-else type="button" class="lf-go" data-action="new-idea" @click="openIdea(null)">
        Nova ideia
      </button>
    </template>

    <PhoneRoomFits
      v-if="sheet === 'fits'"
      :vault="vault"
      :person="person"
      @close="sheet = ''"
      @book="book"
    />
    <PhoneRoomBlockSheet
      v-else-if="sheet === 'block'"
      :vault="vault"
      :person="person"
      :start="start"
      @close="booked"
    />
    <PhoneRoomIdeaSheet
      v-else-if="sheet === 'idea'"
      :vault="vault"
      :person="person"
      :idea="idea"
      @close="sheet = ''"
    />
    <PhoneRoomSheet
      v-else-if="open"
      :key="open.id"
      :vault="vault"
      :title="open.title"
      :remove="open.isRitual ? 'Desmarcar só este dia' : 'Desmarcar'"
      @close="openId = null"
      @remove="erase(open.id)"
    >
      <div class="rp-read">
        <p>{{ upperFirst(dayName(open.date)) }}, {{ shortDate(open.date) }} · {{ blockLine(open) }}</p>
        <p class="lf-small">
          {{
            [
              open.isRitual ? 'Toda semana' : '',
              open.routineCommitmentId ? '“Reservado” na agenda' : '',
              open.silenceGuardian ? 'Guardião cobre as distrações' : '',
              open.muteWorkNotices ? 'Avisos do app esperam' : '',
            ]
              .filter(Boolean)
              .join(' · ')
          }}
        </p>
        <p v-if="open.needsReservation" class="lf-small">
          {{
            open.reservationDone
              ? 'Reserva feita.'
              : `Falta a reserva. O lembrete chega ${open.reservationLeadDays} dias antes.`
          }}
        </p>
      </div>
      <button type="button" class="lf-go" :disabled="busy" @click="finish(open.id)">Aconteceu</button>
    </PhoneRoomSheet>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import { hourText } from '~/features/training/phoneTraining';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { DateIdeaView, ProtectedBlockView } from '../dates-time.types';
import { nearDay, shortDate } from '../phoneRoom';
import {
  blockLine,
  dayName,
  filterIdeas,
  ideaLine,
  sortBlocks,
  spanText,
  upperFirst,
  type IdeaFilter,
} from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomBlockSheet, { type BlockStart } from './PhoneRoomBlockSheet.vue';
import PhoneRoomChips from './PhoneRoomChips.vue';
import PhoneRoomFits from './PhoneRoomFits.vue';
import PhoneRoomIdeaSheet from './PhoneRoomIdeaSheet.vue';
import PhoneRoomMedal from './PhoneRoomMedal.vue';
import PhoneRoomResearch from './PhoneRoomResearch.vue';
import PhoneRoomRow from './PhoneRoomRow.vue';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
defineEmits<{ close: [] }>();

const today = todayKey();
const { protectedBlocks, dateIdeas, weekSpaceWarning, busy } = props.vault;
const part = ref<'set' | 'ideas' | 'research'>('set');
const sheet = ref<'' | 'fits' | 'block' | 'idea'>('');

const blocks = computed(() => sortBlocks(protectedBlocks.value, today));
interface Group {
  title: string;
  items: ProtectedBlockView[];
  weekly?: boolean;
  past?: boolean;
}
const groups = computed(() => {
  const { others, rituals, past } = blocks.value;
  const all: Group[] = [
    { title: 'Depois', items: others },
    { title: 'Toda semana', items: rituals, weekly: true },
    { title: 'Aconteceu?', items: past.slice(0, 5), past: true },
  ];
  return all.filter((group) => group.items.length);
});
const toReserve = computed(() =>
  protectedBlocks.value.filter(
    (block) =>
      block.status === 'scheduled' &&
      block.date >= today &&
      block.needsReservation &&
      !block.reservationDone,
  ),
);

const openId = ref<string | null>(null);
const open = computed(() => protectedBlocks.value.find((item) => item.id === openId.value) ?? null);
const change = (id: string, payload: Record<string, unknown>) =>
  props.vault.updateProtectedBlock(id, payload, props.person.id);
const reserved = (id: string) => change(id, { reservationDone: true });
async function finish(id: string) {
  if (await change(id, { status: 'completed' })) openId.value = null;
}
async function erase(id: string) {
  if (await props.vault.deleteProtectedBlock(id, props.person.id)) openId.value = null;
}

/** com o que a folha de reservar já começa: um horário livre ou uma ideia */
const start = ref<BlockStart>({});
function book(from: BlockStart) {
  start.value = from;
  sheet.value = 'block';
}
function booked(saved: boolean) {
  sheet.value = '';
  // o que acabou de ser marcado aparece na primeira parte
  if (saved) part.value = 'set';
}

const filter = ref<IdeaFilter>('all');
const shown = computed(() => filterIdeas(dateIdeas.value, filter.value));
const idea = ref<DateIdeaView | null>(null);
function openIdea(item: DateIdeaView | null) {
  idea.value = item;
  sheet.value = 'idea';
}
</script>
