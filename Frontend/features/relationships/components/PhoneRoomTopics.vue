<!-- Assuntos: o que perguntar e comemorar e, na outra parte, as anotações soltas, uma por vez. -->
<template>
  <PhoneAcademyPage
    title="Assuntos"
    :sub="`com ${person.displayName}`"
    art="room-letters"
    back-label="Voltar ao Quarto"
    @close="$emit('close')"
  >
    <template #top>
      <PhoneAcademySeg
        v-model="part"
        label="Assuntos"
        :options="[
          { id: 'talk', label: 'Para falar' },
          { id: 'sort', label: 'A organizar', count: loose.length || undefined },
        ]"
      />
    </template>

    <PhoneRoomSorting v-if="part === 'sort'" :vault="vault" :person="person" :notes="loose" />
    <template v-else>
      <section v-if="topics.now" class="rp-now">
        <p class="rp-kicker">Está na hora</p>
        <button type="button" class="rp-main" @click="openId = topics.now.id">
          <strong>{{ topics.now.title }}</strong
          ><small>{{ topics.now.line }}</small>
        </button>
        <button type="button" class="lf-go" :disabled="busy" @click="done(topics.now.id)">
          {{ topics.now.done }}
        </button>
      </section>
      <template v-if="topics.chats.length">
        <h3 class="lf-heading">Na próxima conversa</h3>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="item in topics.chats"
            :key="item.id"
            icon="chat"
            :title="item.title"
            :line="item.details"
            @open="openId = item.id"
          >
            <button type="button" class="lf-plain" :disabled="busy" @click="done(item.id)">
              Já falei
            </button>
          </PhoneRoomRow>
        </ul>
      </template>
      <template v-if="topics.later.length">
        <h3 class="lf-heading">Mais adiante</h3>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="item in topics.later"
            :key="item.id"
            :icon="ICONS[item.kind]"
            :title="item.title"
            :line="topicLine(item, today)"
            @open="openId = item.id"
          />
        </ul>
      </template>
      <div v-if="!topics.now && !topics.chats.length && !topics.later.length" class="lf-blank">
        <PhoneRoomMedal name="capture" />
        <p>
          <strong>Nada em aberto</strong>
          Guarde o que vale perguntar depois ou contar quando vocês se virem.
        </p>
      </div>
      <button v-if="topics.goodNews.length" type="button" class="rp-line" @click="sheet = 'good'">
        <PhoneRoomMedal name="capture" />
        <span
          ><strong>Boas notícias guardadas</strong>{{ topics.goodNews.length }} para um dia difícil</span
        >
        <i aria-hidden="true">›</i>
      </button>
    </template>

    <template v-if="part === 'talk'" #foot>
      <button type="button" class="lf-go" data-action="new-topic" @click="sheet = 'new'">
        Novo assunto
      </button>
    </template>

    <PhoneRoomTopicSheet v-if="sheet === 'new'" :vault="vault" :person="person" @close="sheet = ''" />
    <PhoneRoomPast
      v-else-if="sheet === 'good' && !open"
      :vault="vault"
      title="Boas notícias guardadas"
      icon="star"
      :items="goodNews"
      @open="openId = $event"
      @close="sheet = ''"
    />
    <PhoneRoomSheet
      v-if="open"
      :key="open.id"
      :vault="vault"
      :title="open.title"
      remove="Apagar assunto"
      @close="openId = null"
      @remove="erase(open.id)"
    >
      <div class="rp-read">
        <p v-if="open.details">{{ open.details }}</p>
        <p class="lf-small">
          {{ open.status === 'open' ? topicLine(open, today) : 'Você já falou disso.' }}
          <template v-if="open.targetDate"> · dia {{ shortDate(open.targetDate) }}</template>
        </p>
      </div>
      <button
        v-if="open.status === 'open'"
        type="button"
        class="lf-go"
        :disabled="busy"
        @click="done(open.id)"
      >
        {{
          open.kind === 'good_news' ? 'Comemorei' : open.kind === 'next_chat' ? 'Já falei' : 'Perguntei'
        }}
      </button>
    </PhoneRoomSheet>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { nearDay, shortDate } from '../phoneRoom';
import { sortTopics, topicLine, upperFirst } from '../phoneRoomPlaces';
import type { RelationshipPersonItem, ThreadKind } from '../relationships.types';
import type { RoomIcon } from './PhoneRoomIcon.vue';
import PhoneRoomMedal from './PhoneRoomMedal.vue';
import PhoneRoomPast from './PhoneRoomPast.vue';
import PhoneRoomRow from './PhoneRoomRow.vue';
import PhoneRoomSheet from './PhoneRoomSheet.vue';
import PhoneRoomSorting from './PhoneRoomSorting.vue';
import PhoneRoomTopicSheet from './PhoneRoomTopicSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
defineEmits<{ close: [] }>();

const today = todayKey();
const { notes, threads, busy } = props.vault;
const ICONS: Record<ThreadKind, RoomIcon> = {
  event: 'chat',
  good_news: 'star',
  goal_milestone: 'flag',
  next_chat: 'chat',
};

const loose = computed(() => notes.value.filter((note) => note.inInbox));
const topics = computed(() => sortTopics(threads.value, today));
const part = ref<'talk' | 'sort'>('talk');
// sem nada para falar, o que pede atenção são as anotações soltas
if (loose.value.length && !threads.value.some((item) => item.status === 'open')) part.value = 'sort';

const sheet = ref<'' | 'new' | 'good'>('');
const openId = ref<string | null>(null);
const open = computed(() => threads.value.find((item) => item.id === openId.value) ?? null);
const goodNews = computed(() =>
  topics.value.goodNews.map((item) => ({
    id: item.id,
    title: item.title,
    line: item.targetDate ? upperFirst(nearDay(item.targetDate, today)) : item.details,
  })),
);

async function done(id: string) {
  if (await props.vault.updateThread(id, { status: 'followed_up' })) openId.value = null;
}
async function erase(id: string) {
  if (await props.vault.deleteThread(id)) openId.value = null;
}
</script>
