<!-- Uma data importante, nova ou já guardada, e com quantos dias de antecedência avisar. -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    :title="day ? 'Data importante' : 'Nova data'"
    save="Guardar"
    :remove="day ? 'Apagar data' : ''"
    :ready="Boolean(form.title.trim() && form.date && form.leads.length)"
    @close="$emit('close')"
    @save="save"
    @remove="erase"
  >
    <label class="lf-field">
      O que é
      <input
        v-model="form.title"
        type="text"
        class="lf-input"
        maxlength="120"
        placeholder="Ex.: aniversário de namoro"
        data-input="day-title"
      />
    </label>
    <label class="lf-field">
      Que dia
      <input v-model="form.date" type="date" class="lf-input" data-input="day-date" />
    </label>
    <div class="lf-field">
      Avisar quantos dias antes
      <PhoneRoomChips
        :model-value="form.leads.map(String)"
        :options="leadOptions"
        label="Avisar quantos dias antes"
        @pick="toggle(Number($event))"
      />
    </div>
    <label class="lf-switch is-boxed">
      <span>Repete todo ano</span>
      <input v-model="form.yearly" type="checkbox" />
    </label>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import type { ImportantDateView } from '../care-gifts.types';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomChips from './PhoneRoomChips.vue';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  day: ImportantDateView | null;
}>();
const emit = defineEmits<{ close: [] }>();

const { day } = props;
const form = reactive({
  title: day?.title ?? '',
  date: day?.exactDate ?? day?.schedule.nextOccurrence ?? '',
  leads: [...(day?.leadDays ?? [21, 7, 1])],
  yearly: day?.recurringYearly ?? true,
});
const leadOptions = [...new Set([30, 21, 14, 7, 3, 1, ...form.leads])]
  .sort((a, b) => b - a)
  .map((n) => ({ id: String(n), label: n ? String(n) : 'No dia' }));
/** o servidor guarda até seis avisos */
function toggle(n: number) {
  if (form.leads.includes(n)) form.leads = form.leads.filter((lead) => lead !== n);
  else if (form.leads.length < 6) form.leads = [...form.leads, n].sort((a, b) => b - a);
}

async function save() {
  const payload = {
    title: form.title.trim(),
    exactDate: form.date,
    recurringYearly: form.yearly,
    leadDays: form.leads,
  };
  const saved = day
    ? await props.vault.updateImportantDate(day.id, payload)
    : await props.vault.createImportantDate({ personId: props.person.id, ...payload });
  if (saved) emit('close');
}
async function erase() {
  if (day && (await props.vault.deleteImportantDate(day.id))) emit('close');
}
</script>
