<!-- Um assunto novo: o que é, o que aconteceu e, se houver, o dia. -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    title="Novo assunto"
    save="Guardar"
    :ready="Boolean(form.title.trim())"
    :dirty="Boolean(form.title.trim() || form.details.trim())"
    @close="$emit('close')"
    @save="save"
  >
    <PhoneRoomChips
      :model-value="form.kind"
      :options="TOPIC_KINDS"
      label="Que tipo de assunto"
      @pick="form.kind = $event"
    />
    <label class="lf-field">
      {{ ASK[form.kind][0] }}
      <input
        v-model="form.title"
        type="text"
        class="lf-input"
        maxlength="180"
        :placeholder="ASK[form.kind][1]"
        data-input="topic-title"
      />
    </label>
    <label class="lf-field">
      {{ ASK[form.kind][2] }} (opcional)
      <input v-model="form.day" type="date" class="lf-input" data-input="topic-day" />
    </label>
    <label class="lf-field">
      Detalhes (opcional)
      <input v-model="form.details" type="text" class="lf-input" maxlength="800" />
    </label>
    <p v-if="ASK[form.kind][3]" class="lf-small">{{ ASK[form.kind][3] }}</p>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { TOPIC_KINDS } from '../phoneRoomPlaces';
import type { RelationshipPersonItem, ThreadKind } from '../relationships.types';
import PhoneRoomChips from './PhoneRoomChips.vue';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
const emit = defineEmits<{ close: [] }>();

const ASK: Record<ThreadKind, [ask: string, example: string, day: string, hint: string]> = {
  event: [
    'O que aconteceu ou vai acontecer?',
    'Ex.: apresentação do trabalho',
    'Que dia?',
    'Com o dia, o lembrete chega no dia seguinte, para você perguntar como foi.',
  ],
  good_news: [
    'Qual é a boa notícia?',
    'Ex.: passou na prova',
    'Quando foi?',
    'Com o dia, o lembrete chega quatro dias depois, para comemorar de novo.',
  ],
  next_chat: [
    'O que você quer contar ou perguntar?',
    'Ex.: a viagem de julho',
    'Quando vocês se veem?',
    '',
  ],
  goal_milestone: ['Qual é o marco?', 'Ex.: prova escrita', 'Que dia?', ''],
};
const form = reactive({ kind: 'event' as ThreadKind, title: '', day: '', details: '' });

async function save() {
  const saved = await props.vault.createThread({
    personId: props.person.id,
    title: form.title.trim(),
    kind: form.kind,
    targetDate: form.day || null,
    details: form.details.trim(),
  });
  if (saved) emit('close');
}
</script>
