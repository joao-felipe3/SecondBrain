<!-- A folha de uma pessoa nova e, com `person`, só a do lembrete de mandar um oi para ela. -->
<template>
  <PhoneAcademyBottom
    :title="person ? `Mandar um oi para ${person.displayName}` : 'Nova pessoa'"
    close-text=""
    @close="$emit('close')"
  >
    <form class="sheet-form" @submit.prevent="save">
      <p v-if="vault.error.value" class="lf-notice is-error" role="alert">{{ vault.error.value }}</p>
      <template v-if="!person">
        <label class="lf-field">
          Nome ou apelido
          <input
            v-model="name"
            type="text"
            class="lf-input"
            maxlength="120"
            autocomplete="off"
            data-input="person-name"
          />
        </label>
        <div class="lf-field">
          Quem é para você
          <PhoneAcademySeg v-model="role" :options="roles" label="Quem é para você" />
        </div>
      </template>
      <label v-if="role === 'partner'" class="lf-field">
        Como gosta de receber apoio (opcional)
        <input
          v-model="support"
          type="text"
          class="lf-input"
          maxlength="300"
          placeholder="Ex.: ouvir primeiro, com calma"
        />
      </label>
      <template v-else>
        <label class="lf-field">
          Lembrar a cada quantos dias
          <input
            v-model="every"
            type="text"
            inputmode="numeric"
            class="lf-input"
            maxlength="3"
            placeholder="Sem lembrete"
            data-input="person-every"
          />
        </label>
        <p class="lf-small" :class="{ 'is-wrong': !everyFits }">De 3 a 365 dias. Vazio, não lembra.</p>
        <label class="lf-field">
          Último assunto (opcional)
          <input
            v-model="topic"
            type="text"
            class="lf-input"
            maxlength="200"
            placeholder="Ex.: a viagem de julho"
            data-input="person-topic"
          />
        </label>
      </template>
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
        <button type="submit" class="lf-go" :disabled="vault.busy.value || !name.trim() || !everyFits">
          {{ person ? 'Salvar' : 'Criar a página' }}
        </button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { contactEvery } from '../phoneRoom';
import type { PersonRole, RelationshipPersonItem } from '../relationships.types';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person?: RelationshipPersonItem | null;
}>();
const emit = defineEmits<{ close: [] }>();

const hasPartner = props.vault.people.value.some((item) => item.role === 'partner');
const roles: Array<{ id: PersonRole; label: string }> = [
  ...(hasPartner ? [] : [{ id: 'partner' as const, label: 'Par' }]),
  { id: 'family', label: 'Família' },
  { id: 'friend', label: 'Amizade' },
  { id: 'other', label: 'Outra' },
];

const name = ref(props.person?.displayName ?? '');
const role = ref<PersonRole>(props.person?.role ?? roles[0]!.id);
const support = ref('');
const every = ref(props.person ? String(props.person.checkInIntervalDays ?? '') : '21');
const topic = ref(props.person?.lastTopic ?? '');
const everyFits = computed(
  () => role.value === 'partner' || !every.value.trim() || contactEvery(every.value) !== null,
);

async function save() {
  if (!name.value.trim() || !everyFits.value) return;
  const contact = {
    checkInIntervalDays: contactEvery(every.value),
    lastTopic: topic.value.trim(),
  };
  const displayName = name.value.trim();
  const saved = props.person
    ? await props.vault.savePerson({ displayName, ...contact }, props.person.id)
    : await props.vault.savePerson({
        displayName,
        role: role.value,
        ...(role.value === 'partner'
          ? { isPrimaryPartner: true, essentials: { supportStyle: support.value.trim() } }
          : { isPrimaryPartner: false, ...contact }),
      });
  if (saved) emit('close');
}
</script>

<style scoped>
.sheet-form {
  display: grid;
  gap: 10px;
  padding-bottom: 4px;
}

.is-wrong {
  color: #9a2413;
  font-weight: 600;
}
</style>
