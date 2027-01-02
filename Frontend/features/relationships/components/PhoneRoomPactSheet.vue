<!-- Um combinado novo entre os dois, com um dia para rever se quiserem. -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    title="Novo combinado"
    save="Guardar"
    :ready="Boolean(form.title.trim())"
    @close="$emit('close')"
    @save="save"
  >
    <label class="lf-field">
      O que vocês combinaram?
      <input
        v-model="form.title"
        type="text"
        class="lf-input"
        maxlength="200"
        placeholder="Ex.: sexta sem celular na mesa"
        data-input="pact-title"
      />
    </label>
    <label class="lf-field">
      Detalhes (opcional)
      <input v-model="form.details" type="text" class="lf-input" maxlength="2000" />
    </label>
    <label class="lf-field">
      Rever em (opcional)
      <input v-model="form.review" type="date" class="lf-input" />
    </label>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
const emit = defineEmits<{ close: [] }>();

const form = reactive({ title: '', details: '', review: '' });
async function save() {
  const saved = await props.vault.createAgreement({
    personId: props.person.id,
    title: form.title.trim(),
    details: form.details.trim(),
    reviewDate: form.review || null,
  });
  if (saved) emit('close');
}
</script>
