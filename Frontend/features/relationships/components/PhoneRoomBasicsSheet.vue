<!-- O essencial de uma pessoa: nome, tamanhos, alergias, preferidos e como apoiar. -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    title="O essencial"
    save="Salvar"
    :ready="Boolean(form.name.trim()) && everyFits && listsFit"
    @close="$emit('close')"
    @save="save"
  >
    <div class="rp-two">
      <label class="lf-field">
        Nome
        <input v-model="form.name" type="text" class="lf-input" maxlength="80" autocomplete="off" />
      </label>
      <label class="lf-field">
        Apelido
        <input v-model="form.nickname" type="text" class="lf-input" maxlength="60" autocomplete="off" />
      </label>
    </div>
    <label class="lf-field">
      Tamanhos
      <input
        v-model="form.sizes"
        type="text"
        class="lf-input"
        placeholder="Ex.: sapato 37, blusa P"
        data-input="sizes"
      />
    </label>
    <label class="lf-field">
      Alergias
      <input v-model="form.allergies" type="text" class="lf-input" placeholder="Ex.: camarão" />
    </label>
    <label class="lf-field">
      Preferidos
      <input
        v-model="form.favorites"
        type="text"
        class="lf-input"
        placeholder="Ex.: peônias, café coado"
      />
    </label>
    <p class="lf-small" :class="{ 'is-wrong': !listsFit }">Separe com vírgula. Até 30 em cada linha.</p>
    <label class="lf-field">
      {{ isPartner ? 'Como gosta de apoio' : 'Contato e apoio' }}
      <input
        v-model="form.support"
        type="text"
        class="lf-input"
        maxlength="400"
        placeholder="Ex.: ouvir primeiro, com calma"
      />
    </label>
    <div v-if="!isPartner" class="rp-two">
      <label class="lf-field">
        Oi a cada (dias)
        <input
          v-model="form.every"
          type="text"
          inputmode="numeric"
          class="lf-input"
          maxlength="3"
          placeholder="Sem lembrete"
        />
      </label>
      <label class="lf-field">
        Último assunto
        <input v-model="form.topic" type="text" class="lf-input" maxlength="200" />
      </label>
    </div>
    <p v-if="!everyFits" class="lf-small is-wrong">O lembrete vai de 3 a 365 dias.</p>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { contactEvery } from '../phoneRoom';
import { splitList } from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
const emit = defineEmits<{ close: [] }>();

const { essentials } = props.person;
const isPartner = props.person.role === 'partner';
const form = reactive({
  name: props.person.displayName,
  nickname: props.person.nickname,
  sizes: essentials.sizes.join(', '),
  allergies: essentials.allergies.join(', '),
  favorites: essentials.favorites.join(', '),
  support: essentials.supportStyle,
  every: String(props.person.checkInIntervalDays ?? ''),
  topic: props.person.lastTopic ?? '',
});
const everyFits = computed(() => isPartner || !form.every.trim() || contactEvery(form.every) !== null);
const listsFit = computed(() =>
  [form.sizes, form.allergies, form.favorites].every((raw) => splitList(raw).length <= 30),
);

async function save() {
  const saved = await props.vault.savePerson(
    {
      displayName: form.name.trim(),
      nickname: form.nickname.trim(),
      essentials: {
        sizes: splitList(form.sizes),
        allergies: splitList(form.allergies),
        favorites: splitList(form.favorites),
        supportStyle: form.support.trim(),
      },
      ...(isPartner
        ? {}
        : { checkInIntervalDays: contactEvery(form.every), lastTopic: form.topic.trim() }),
    },
    props.person.id,
  );
  if (saved) emit('close');
}
</script>
