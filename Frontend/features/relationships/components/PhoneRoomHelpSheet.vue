<!-- Planejar uma ajuda: o que fazer e, se quiser, o dia. Na agenda ela aparece só como "Reservado". -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    title="Planejar uma ajuda"
    save="Planejar"
    :ready="Boolean(form.title.trim())"
    @close="$emit('close')"
    @save="save"
  >
    <label class="lf-field">
      O que você pode resolver?
      <input
        v-model="form.title"
        type="text"
        class="lf-input"
        maxlength="260"
        placeholder="Ex.: fazer o mercado da semana"
        data-input="help-title"
      />
    </label>
    <label class="lf-field">
      Por que agora (opcional)
      <input
        v-model="form.why"
        type="text"
        class="lf-input"
        maxlength="200"
        placeholder="Ex.: semana de provas"
      />
    </label>
    <label class="lf-field">
      Que dia (opcional)
      <input v-model="form.day" type="date" class="lf-input" data-input="help-day" />
    </label>
    <template v-if="form.day">
      <div class="rp-two">
        <label class="lf-field">
          Começa às
          <input v-model="form.start" type="time" class="lf-input" />
        </label>
        <label class="lf-field">
          Dura
          <select v-model.number="form.minutes" class="lf-input">
            <option v-for="n in [15, 30, 45, 60, 90, 120, 180, 240, 360]" :key="n" :value="n">
              {{ spanText(n) }}
            </option>
          </select>
        </label>
      </div>
      <label class="lf-switch is-boxed">
        <span>Reservar na agenda<small class="lf-small">Aparece só “Reservado”</small></span>
        <input v-model="form.reserve" type="checkbox" />
      </label>
    </template>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { parseTimeToMinute } from '../dates-time.types';
import { spanText } from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  /** uma ideia que já funcionou */
  start: string;
}>();
const emit = defineEmits<{ close: [] }>();

const form = reactive({
  title: props.start,
  why: '',
  day: '',
  start: '18:00',
  minutes: 45,
  reserve: false,
});
async function save() {
  const saved = await props.vault.createCareItem({
    personId: props.person.id,
    kind: 'discreet_help',
    title: form.title.trim(),
    heavyPeriodLabel: form.why.trim(),
    scheduledDate: form.day || null,
    startMinute: parseTimeToMinute(form.start),
    durationMinutes: form.minutes,
    reserveInRoutine: Boolean(form.day) && form.reserve,
  });
  if (saved) emit('close');
}
</script>
