<!-- Reservar um tempo: o que vai ser, quando e por quanto tempo. Na agenda ele vira só "Reservado". -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    title="Reservar um tempo"
    save="Reservar"
    :ready="Boolean(form.title.trim() && form.date && form.start)"
    @close="$emit('close', false)"
    @save="save"
  >
    <label class="lf-field">
      O que vai ser?
      <input
        v-model="form.title"
        type="text"
        class="lf-input"
        maxlength="200"
        placeholder="Ex.: jantar sem celular"
        data-input="block-title"
      />
    </label>
    <div class="rp-two">
      <label class="lf-field">
        Dia
        <input v-model="form.date" type="date" class="lf-input" data-input="block-date" />
      </label>
      <label class="lf-field">
        Começa às
        <input v-model="form.start" type="time" class="lf-input" />
      </label>
      <label class="lf-field">
        Dura
        <select v-model.number="form.minutes" class="lf-input">
          <option
            v-for="n in withOwn([30, 60, 90, 120, 180, 240, 360, 480, 720], form.minutes)"
            :key="n"
            :value="n"
          >
            {{ spanText(n) }}
          </option>
        </select>
      </label>
      <label class="lf-field">
        Caminho (só ida)
        <select v-model.number="form.travel" class="lf-input">
          <option
            v-for="n in withOwn([0, 15, 30, 45, 60, 90, 120, 240], form.travel)"
            :key="n"
            :value="n"
          >
            {{ n ? spanText(n) : 'Nenhum' }}
          </option>
        </select>
      </label>
    </div>
    <label class="lf-switch is-boxed">
      <span>Repete toda semana</span>
      <input v-model="form.ritual" type="checkbox" data-input="block-ritual" />
    </label>
    <label v-if="form.ritual" class="lf-field">
      Por quantas semanas reservar
      <select v-model.number="form.weeks" class="lf-input">
        <option v-for="n in [2, 4, 8, 12, 26]" :key="n" :value="n">
          {{ n }} semanas{{ form.date ? `, sempre ${dayName(form.date)}` : '' }}
        </option>
      </select>
    </label>
    <label class="lf-switch is-boxed">
      <span>Guardião cobre as distrações</span>
      <input v-model="form.guard" type="checkbox" />
    </label>
    <label class="lf-switch is-boxed">
      <span>Avisos do app esperam</span>
      <input v-model="form.mute" type="checkbox" />
    </label>
    <label class="lf-switch is-boxed">
      <span>Precisa de reserva</span>
      <input v-model="form.reserve" type="checkbox" data-input="block-reserve" />
    </label>
    <label v-if="form.reserve" class="lf-field">
      Lembrar quantos dias antes
      <select v-model.number="form.lead" class="lf-input">
        <option v-for="n in withOwn([0, 1, 2, 3, 5, 7, 14, 30], form.lead)" :key="n" :value="n">
          {{ n === 0 ? 'No dia' : n === 1 ? '1 dia' : `${n} dias` }}
        </option>
      </select>
    </label>
  </PhoneRoomSheet>
</template>

<script lang="ts">
import type { DateIdeaView } from '../dates-time.types';

export interface BlockStart {
  date?: string;
  startMinute?: number;
  idea?: DateIdeaView;
}
</script>

<script setup lang="ts">
import { reactive } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { formatMinuteOfDay, parseTimeToMinute } from '../dates-time.types';
import { dayName, spanText, withOwn } from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  start: BlockStart;
}>();
const emit = defineEmits<{ close: [saved: boolean] }>();

const { idea, date, startMinute } = props.start;
const form = reactive({
  title: idea?.title ?? '',
  date: date ?? todayKey(),
  start: formatMinuteOfDay(startMinute ?? 1170),
  minutes: idea?.durationMinutes ?? 120,
  travel: idea?.travelMinutes ?? 0,
  ritual: false,
  weeks: 4,
  guard: true,
  mute: true,
  reserve: idea?.needsReservation ?? false,
  lead: idea?.reservationLeadDays ?? 2,
});

async function save() {
  const saved = await props.vault.createProtectedBlock(
    {
      personId: props.person.id,
      title: form.title.trim(),
      date: form.date,
      startMinute: parseTimeToMinute(form.start),
      durationMinutes: form.minutes,
      travelMinutes: form.travel,
      isRitual: form.ritual,
      recurrenceWeeklyDay: form.ritual ? new Date(`${form.date}T12:00:00Z`).getUTCDay() : null,
      repeatWeeks: form.ritual ? form.weeks : 1,
      silenceGuardian: form.guard,
      muteWorkNotices: form.mute,
      needsReservation: form.reserve,
      ...(form.reserve ? { reservationLeadDays: form.lead } : {}),
      dateIdeaId: idea?.id ?? null,
    },
    props.person.id,
  );
  if (saved) emit('close', true);
}
</script>
