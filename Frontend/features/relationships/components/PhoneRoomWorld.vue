<!-- As pessoas e os objetivos do par. Os objetivos são dele: sem barra de progresso nem cobrança. -->
<template>
  <h3 class="lf-heading">Pessoas</h3>
  <ul v-if="person.circle.length" class="rp-list">
    <PhoneRoomRow
      v-for="item in person.circle"
      :key="item.id"
      icon="person"
      :title="item.name"
      :line="item.lastTopic ? `${item.relation} · último assunto: ${item.lastTopic}` : item.relation"
      @open="openPerson(item)"
    />
  </ul>
  <p v-else class="lf-text">Família e amizades de {{ person.displayName }}, para lembrar os nomes.</p>
  <button type="button" class="lf-plain add" data-action="new-circle" @click="openPerson()">
    Nova pessoa
  </button>

  <h3 class="lf-heading">Objetivos de {{ person.displayName }}</h3>
  <ul v-if="person.goals.length" class="rp-list">
    <PhoneRoomRow
      v-for="item in person.goals"
      :key="item.id"
      icon="leaf"
      :title="item.title"
      :line="goalLine(item)"
      @open="openGoal(item)"
    />
  </ul>
  <p v-else class="lf-text">O que {{ person.displayName }} quer, e como você pode apoiar.</p>
  <button type="button" class="lf-plain add" data-action="new-goal" @click="openGoal()">
    Novo objetivo
  </button>

  <PhoneRoomSheet
    v-if="friend"
    :vault="vault"
    :title="friend.id ? friend.name || 'Pessoa' : 'Nova pessoa'"
    save="Guardar"
    :remove="friend.id ? 'Tirar da lista' : ''"
    :ready="Boolean(friend.name.trim() && friend.relation.trim())"
    @close="friend = null"
    @save="saveFriend"
    @remove="eraseFriend"
  >
    <label class="lf-field">
      Nome
      <input
        v-model="friend.name"
        type="text"
        class="lf-input"
        maxlength="80"
        autocomplete="off"
        data-input="circle-name"
      />
    </label>
    <label class="lf-field">
      Quem é
      <input
        v-model="friend.relation"
        type="text"
        class="lf-input"
        maxlength="60"
        placeholder="Ex.: irmã, melhor amiga"
        data-input="circle-relation"
      />
    </label>
    <label class="lf-field">
      Último assunto (opcional)
      <input v-model="friend.lastTopic" type="text" class="lf-input" maxlength="300" />
    </label>
  </PhoneRoomSheet>
  <PhoneRoomSheet
    v-else-if="goal"
    :vault="vault"
    :title="goal.id ? 'Objetivo' : 'Novo objetivo'"
    save="Guardar"
    :remove="goal.id ? 'Apagar objetivo' : ''"
    :ready="Boolean(goal.title.trim())"
    @close="goal = null"
    @save="saveGoal"
    @remove="eraseGoal"
  >
    <label class="lf-field">
      O que {{ person.displayName }} quer
      <input
        v-model="goal.title"
        type="text"
        class="lf-input"
        maxlength="140"
        placeholder="Ex.: passar na residência"
        data-input="goal-title"
      />
    </label>
    <label class="lf-field">
      Por que importa (opcional)
      <input v-model="goal.whyItMatters" type="text" class="lf-input" maxlength="300" />
    </label>
    <div class="rp-two">
      <label class="lf-field">
        Próximo marco
        <input
          v-model="goal.nextMilestone"
          type="text"
          class="lf-input"
          maxlength="180"
          placeholder="Ex.: prova escrita"
        />
      </label>
      <label class="lf-field">
        Que dia
        <input v-model="goal.milestoneDate" type="date" class="lf-input" />
      </label>
    </div>
    <label class="lf-field">
      Como apoiar (opcional)
      <input
        v-model="goal.howToSupport"
        type="text"
        class="lf-input"
        maxlength="300"
        placeholder="Ex.: jantar pronto na véspera"
      />
    </label>
    <p class="lf-small">O marco vira um lembrete em Assuntos.</p>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { shortDate } from '../phoneRoom';
import type { PersonCircleMember, PersonGoalItem, RelationshipPersonItem } from '../relationships.types';
import PhoneRoomRow from './PhoneRoomRow.vue';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();

const friend = ref<{ id?: string; name: string; relation: string; lastTopic: string } | null>(null);
const openPerson = (item?: PersonCircleMember) => {
  friend.value = {
    id: item?.id,
    name: item?.name ?? '',
    relation: item?.relation ?? '',
    lastTopic: item?.lastTopic ?? '',
  };
};
async function saveFriend() {
  const { id, name, relation, lastTopic } = friend.value!;
  const saved = await props.vault.upsertCircleMember(props.person.id, {
    ...(id ? { id } : {}),
    name: name.trim(),
    relation: relation.trim(),
    lastTopic: lastTopic.trim(),
  });
  if (saved) friend.value = null;
}
async function eraseFriend() {
  if (await props.vault.removeCircleMember(props.person.id, friend.value!.id!)) friend.value = null;
}

const goalLine = (item: PersonGoalItem) => {
  if (item.nextMilestone) {
    return `Próximo marco: ${item.nextMilestone}${item.milestoneDate ? `, ${shortDate(item.milestoneDate)}` : ''}`;
  }
  return item.howToSupport ? `Como apoiar: ${item.howToSupport}` : item.whyItMatters;
};
const goal = ref<{
  id?: string;
  title: string;
  whyItMatters: string;
  nextMilestone: string;
  milestoneDate: string;
  howToSupport: string;
} | null>(null);
const openGoal = (item?: PersonGoalItem) => {
  goal.value = {
    id: item?.id,
    title: item?.title ?? '',
    whyItMatters: item?.whyItMatters ?? '',
    nextMilestone: item?.nextMilestone ?? '',
    milestoneDate: item?.milestoneDate ?? '',
    howToSupport: item?.howToSupport ?? '',
  };
};
async function saveGoal() {
  const { id, title, whyItMatters, nextMilestone, milestoneDate, howToSupport } = goal.value!;
  const saved = await props.vault.upsertGoal(props.person.id, {
    ...(id ? { id } : {}),
    title: title.trim(),
    whyItMatters: whyItMatters.trim(),
    nextMilestone: nextMilestone.trim(),
    milestoneDate: milestoneDate || null,
    howToSupport: howToSupport.trim(),
  });
  if (saved) goal.value = null;
}
async function eraseGoal() {
  if (await props.vault.removeGoal(props.person.id, goal.value!.id!)) goal.value = null;
}
</script>

<style scoped>
.add {
  flex: none;
}
</style>
