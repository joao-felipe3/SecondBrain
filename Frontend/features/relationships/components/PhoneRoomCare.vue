<!-- Cuidado: a ajuda combinada consigo, se ela ajudou mesmo, e o que falta agradecer. -->
<template>
  <PhoneAcademyPage
    title="Cuidado"
    :sub="`com ${person.displayName}`"
    art="room-care"
    back-label="Voltar ao Quarto"
    @close="$emit('close')"
  >
    <template #top>
      <PhoneAcademySeg
        v-model="part"
        label="Cuidado"
        :options="[
          { id: 'help', label: 'Ajudar' },
          { id: 'thank', label: 'Agradecer', count: care.toThank.length || undefined },
        ]"
      />
    </template>

    <template v-if="part === 'help'">
      <section v-if="care.ask" class="rp-now">
        <p class="rp-kicker">Isso ajudou?</p>
        <button type="button" class="rp-main" @click="openId = care.ask.id">
          <strong>{{ care.ask.title }}</strong
          ><small>{{ helpLine(care.ask, today) }}</small>
        </button>
        <div class="lf-row">
          <button
            v-for="item in OUTCOMES"
            :key="item.id"
            type="button"
            class="lf-plain is-wide"
            :disabled="busy"
            :data-helped="item.id"
            @click="answer(care.ask.id, item.id)"
          >
            {{ item.label }}
          </button>
        </div>
      </section>
      <template v-if="care.planned.length">
        <h3 class="lf-heading">Planejado</h3>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="item in care.planned"
            :key="item.id"
            icon="help"
            :title="item.title"
            :line="helpLine(item, today)"
            @open="openId = item.id"
          />
        </ul>
      </template>
      <div v-if="!care.ask && !care.planned.length" class="lf-blank">
        <PhoneRoomMedal name="care" />
        <p>
          <strong>O que dá para tirar do caminho?</strong>
          Antes de uma semana pesada, escolha uma coisa pequena para resolver.
        </p>
      </div>
      <template v-if="pastHelpfulIdeas.length">
        <h3 class="lf-heading">Já funcionou antes</h3>
        <PhoneRoomChips
          :model-value="null"
          :options="pastHelpfulIdeas.slice(0, 4).map((idea) => ({ id: idea, label: idea }))"
          label="Planejar de novo"
          @pick="plan"
        />
        <p class="lf-small">Toque em uma para planejar de novo.</p>
      </template>
      <button v-if="care.past.length" type="button" class="rp-line" @click="pastOpen = true">
        <PhoneRoomMedal name="care" />
        <span><strong>O que você já fez</strong>{{ care.past.length }} até aqui</span>
        <i aria-hidden="true">›</i>
      </button>
    </template>

    <template v-else>
      <form class="rp-now" @submit.prevent="thank">
        <label class="lf-field">
          O que {{ person.displayName }} fez por você?
          <textarea
            v-model="gratitude"
            class="lf-input"
            rows="2"
            maxlength="260"
            placeholder="Uma coisa concreta, com suas palavras"
            data-input="gratitude"
          />
        </label>
        <button type="submit" class="lf-go" :disabled="busy || !gratitude.trim()">Guardar</button>
      </form>
      <template v-if="care.toThank.length">
        <h3 class="lf-heading">Falta agradecer</h3>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="item in care.toThank"
            :key="item.id"
            icon="heart"
            :title="item.title"
            :line="upperFirst(nearDay(dayOf(item), today))"
            @open="openId = item.id"
          >
            <button
              type="button"
              class="lf-plain"
              :disabled="busy"
              @click="vault.updateCareItem(item.id, { thanked: true })"
            >
              Agradeci
            </button>
          </PhoneRoomRow>
        </ul>
      </template>
      <template v-if="care.thanked.length">
        <h3 class="lf-heading">Já agradecidas</h3>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="item in care.thanked"
            :key="item.id"
            icon="heart"
            :title="item.title"
            :line="upperFirst(nearDay(dayOf(item), today))"
            @open="openId = item.id"
          />
        </ul>
      </template>
    </template>

    <template v-if="part === 'help'" #foot>
      <button type="button" class="lf-go" data-action="new-help" @click="plan('')">
        Planejar uma ajuda
      </button>
    </template>

    <PhoneRoomHelpSheet
      v-if="planning !== null"
      :vault="vault"
      :person="person"
      :start="planning"
      @close="planning = null"
    />
    <PhoneRoomPast
      v-else-if="pastOpen && !open"
      :vault="vault"
      title="O que você já fez"
      icon="help"
      :items="past"
      @open="openId = $event"
      @close="pastOpen = false"
    />
    <PhoneRoomSheet
      v-if="open"
      :key="open.id"
      :vault="vault"
      :title="open.title"
      remove="Apagar"
      @close="openId = null"
      @remove="erase(open.id)"
    >
      <template v-if="open.kind === 'discreet_help'">
        <p class="lf-text">{{ helpLine(open, today) }}</p>
        <div class="lf-field">
          Isso ajudou?
          <div class="lf-row">
            <button
              v-for="item in OUTCOMES"
              :key="item.id"
              type="button"
              class="lf-plain is-wide"
              :class="{ 'is-picked': open.helped === item.id }"
              :aria-pressed="open.helped === item.id"
              :disabled="busy"
              @click="answer(open.id, item.id)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>
      </template>
      <button
        v-else
        type="button"
        class="lf-plain"
        :disabled="busy"
        @click="vault.updateCareItem(open.id, { thanked: !open.thanked })"
      >
        {{ open.thanked ? 'Ainda não agradeci' : 'Já agradeci' }}
      </button>
    </PhoneRoomSheet>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { CareItemView, HelpOutcome } from '../care-gifts.types';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { nearDay } from '../phoneRoom';
import { helpLine, sortCare, upperFirst } from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomChips from './PhoneRoomChips.vue';
import PhoneRoomHelpSheet from './PhoneRoomHelpSheet.vue';
import PhoneRoomMedal from './PhoneRoomMedal.vue';
import PhoneRoomPast from './PhoneRoomPast.vue';
import PhoneRoomRow from './PhoneRoomRow.vue';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
defineEmits<{ close: [] }>();

const today = todayKey();
const { careItems, pastHelpfulIdeas, busy } = props.vault;
const part = ref<'help' | 'thank'>('help');
const care = computed(() => sortCare(careItems.value, today));
const dayOf = (item: CareItemView) => todayKey(new Date(item.createdAt));

const OUTCOMES: ReadonlyArray<{ id: HelpOutcome; label: string }> = [
  { id: 'yes', label: 'Ajudou' },
  { id: 'partial', label: 'Em parte' },
  { id: 'no', label: 'Não' },
];
const past = computed(() =>
  care.value.past.map((item) => ({
    id: item.id,
    title: item.title,
    line: [OUTCOMES.find((one) => one.id === item.helped)?.label, helpLine(item, today)]
      .filter(Boolean)
      .join(' · '),
  })),
);
const pastOpen = ref(false);
const openId = ref<string | null>(null);
const open = computed(() => careItems.value.find((item) => item.id === openId.value) ?? null);

/** o texto com que a folha de planejar começa; nulo, ela está fechada */
const planning = ref<string | null>(null);
const plan = (idea: string) => {
  planning.value = idea;
};

async function answer(id: string, helped: HelpOutcome) {
  if (await props.vault.updateCareItem(id, { helped, status: 'done' })) openId.value = null;
}
async function erase(id: string) {
  if (await props.vault.deleteCareItem(id)) openId.value = null;
}

const gratitude = ref('');
async function thank() {
  const sent = gratitude.value;
  const saved = await props.vault.createCareItem({
    personId: props.person.id,
    kind: 'gratitude',
    title: sent.trim(),
  });
  // o que foi escrito enquanto salvava fica
  if (saved && gratitude.value === sent) gratitude.value = '';
}
</script>

<style scoped>
.is-picked {
  border-color: #e5b65c;
  background: linear-gradient(#9a3524, #631b11);
  color: #fdeec6;
}
</style>
