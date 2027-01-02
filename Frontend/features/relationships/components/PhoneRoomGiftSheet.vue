<!-- Uma ideia de presente: o que é e de quem veio; preço, dia, link e entrega ficam guardados até alguém pedir. -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    title="Nova ideia de presente"
    save="Guardar"
    :ready="Boolean(form.title.trim()) && price !== undefined && budget !== undefined"
    @close="$emit('close')"
    @save="save"
  >
    <label class="lf-field">
      Qual é a ideia?
      <input
        v-model="form.title"
        type="text"
        class="lf-input"
        maxlength="160"
        placeholder="Ex.: vaso para as peônias"
        data-input="gift-title"
      />
    </label>
    <PhoneRoomChips
      :model-value="form.origin"
      :options="[
        { id: 'she_asked', label: `${person.displayName} pediu` },
        { id: 'my_idea', label: 'Ideia minha' },
      ]"
      label="De quem foi a ideia"
      @pick="form.origin = $event"
    />
    <PhoneRoomChips
      :model-value="form.kind"
      :options="[
        { id: 'item', label: 'Objeto' },
        { id: 'experience', label: 'Experiência' },
      ]"
      label="Que tipo de presente"
      @pick="form.kind = $event"
    />
    <div class="rp-two">
      <label class="lf-field">
        Preço
        <input
          v-model="form.price"
          type="text"
          inputmode="decimal"
          class="lf-input"
          placeholder="R$"
          maxlength="12"
          data-input="gift-price"
        />
      </label>
      <label class="lf-field">
        Para quando
        <select v-model="form.when" class="lf-input" data-input="gift-when">
          <option value="">Sem dia</option>
          <option v-for="day in importantDates" :key="day.id" :value="day.id">{{ day.title }}</option>
          <option value="other">Outro dia…</option>
        </select>
      </label>
    </div>
    <label v-if="form.when === 'other'" class="lf-field">
      Que dia
      <input v-model="form.day" type="date" class="lf-input" />
    </label>
    <p v-if="price === undefined || budget === undefined" class="lf-small is-wrong">
      Escreva o valor assim: 120 ou 120,50.
    </p>
    <button v-if="!more" type="button" class="lf-plain" data-action="gift-more" @click="more = true">
      Link, limite de preço e mais
    </button>
    <template v-else>
      <label class="lf-field">
        Link
        <input
          v-model="form.url"
          type="text"
          inputmode="url"
          class="lf-input"
          maxlength="400"
          placeholder="https://"
        />
      </label>
      <div class="rp-two">
        <label class="lf-field">
          Gastar até
          <input
            v-model="form.budget"
            type="text"
            inputmode="decimal"
            class="lf-input"
            placeholder="R$"
            maxlength="12"
          />
        </label>
        <label v-if="form.kind === 'item'" class="lf-field">
          Entrega leva
          <select v-model.number="form.delivery" class="lf-input">
            <option v-for="n in [0, 3, 7, 15, 30]" :key="n" :value="n">
              {{ n ? `${n} dias` : 'Nada, busco eu' }}
            </option>
          </select>
        </label>
        <label v-else class="lf-field">
          Vale até
          <input v-model="form.validUntil" type="date" class="lf-input" />
        </label>
      </div>
      <template v-if="form.kind === 'experience'">
        <div class="rp-two">
          <label class="lf-field">
            Dia marcado
            <input v-model="form.experienceDay" type="date" class="lf-input" />
          </label>
          <label class="lf-field">
            Reserva
            <input
              v-model="form.reservation"
              type="text"
              class="lf-input"
              maxlength="240"
              placeholder="Mesa para 2"
            />
          </label>
        </div>
      </template>
      <label v-if="notes.length" class="lf-field">
        Veio de uma anotação?
        <select v-model="form.noteId" class="lf-input">
          <option value="">Não</option>
          <option v-for="note in notes.slice(0, 30)" :key="note.id" :value="note.id">
            {{ note.text.slice(0, 60) }}
          </option>
        </select>
      </label>
    </template>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import type { GiftKind, GiftOrigin } from '../care-gifts.types';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { moneyOf } from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomChips from './PhoneRoomChips.vue';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
const emit = defineEmits<{ close: [] }>();

const { importantDates, notes } = props.vault;
const more = ref(false);
const form = reactive({
  title: '',
  origin: 'she_asked' as GiftOrigin,
  kind: 'item' as GiftKind,
  price: '',
  when: '',
  day: '',
  url: '',
  budget: '',
  delivery: 7,
  validUntil: '',
  experienceDay: '',
  reservation: '',
  noteId: '',
});
const price = computed(() => moneyOf(form.price));
const budget = computed(() => moneyOf(form.budget));

async function save() {
  const occasion = importantDates.value.find((day) => day.id === form.when);
  const note = notes.value.find((item) => item.id === form.noteId);
  const trip = form.kind === 'experience';
  const saved = await props.vault.createGift(
    {
      personId: props.person.id,
      title: form.title.trim(),
      origin: form.origin,
      kind: form.kind,
      priceBrl: price.value,
      budgetBrl: budget.value,
      url: form.url.trim(),
      targetDate: occasion?.schedule.nextOccurrence ?? (form.when === 'other' ? form.day || null : null),
      occasionTitle: occasion?.title ?? '',
      deliveryLeadDays: trip ? 0 : form.delivery,
      experienceDate: trip ? form.experienceDay || null : null,
      validUntil: trip ? form.validUntil || null : null,
      reservationInfo: trip ? form.reservation.trim() : '',
      linkedNoteId: note?.id ?? null,
      linkedNotePreview: note?.text.slice(0, 120) ?? '',
    },
    props.person.id,
  );
  if (saved) emit('close');
}
</script>
