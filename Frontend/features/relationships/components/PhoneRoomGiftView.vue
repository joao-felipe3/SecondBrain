<!-- Um presente aberto: o que se sabe dele, o passo seguinte e, ao entregar, como foi. -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    :title="gift.title"
    :save="asking ? 'Entreguei' : ''"
    :remove="asking ? '' : 'Apagar presente'"
    @close="$emit('close')"
    @save="give"
    @remove="erase"
  >
    <label v-if="asking" class="lf-field">
      Como foi a reação? (opcional)
      <textarea
        v-model="reaction"
        class="lf-input"
        rows="2"
        maxlength="400"
        placeholder="Fica no histórico, para você lembrar"
        data-input="gift-reaction"
      />
    </label>
    <template v-else>
      <div class="rp-read">
        <p class="lf-small">
          {{
            [giftTag(gift, person.displayName), giftLine(gift)].filter(Boolean).join(' · ') ||
            'Ideia sua'
          }}
        </p>
        <p v-if="giftPlan(gift) && gift.status !== 'given'">{{ giftPlan(gift) }}</p>
        <p v-if="gift.givenAt">Entregue em {{ shortDate(gift.givenAt) }}</p>
        <p v-if="gift.reactionNote">{{ gift.reactionNote }}</p>
        <p v-if="gift.experienceDate">Dia marcado: {{ shortDate(gift.experienceDate) }}</p>
        <p v-if="gift.reservationInfo">{{ gift.reservationInfo }}</p>
        <p v-if="gift.budgetBrl !== null">Gastar até {{ moneyText(gift.budgetBrl) }}</p>
        <p v-if="gift.linkedNotePreview">Da anotação: “{{ gift.linkedNotePreview }}”</p>
        <p v-if="gift.notes">{{ gift.notes }}</p>
      </div>
      <p v-if="gift.timeline.deliveryRiskWarning && gift.status !== 'given'" class="lf-notice">
        {{ gift.timeline.deliveryRiskWarning }}
      </p>
      <a v-if="href" class="lf-plain link" :href="href" target="_blank" rel="noopener noreferrer">
        Abrir o link
      </a>
      <div v-if="gift.status !== 'given'" class="lf-row">
        <button
          v-if="step.status !== 'given'"
          type="button"
          class="lf-plain is-wide"
          @click="asking = true"
        >
          Já entreguei
        </button>
        <button type="button" class="lf-go" :disabled="busy" @click="walk">{{ step.button }}</button>
      </div>
    </template>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { GiftView } from '../care-gifts.types';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { shortDate } from '../phoneRoom';
import { giftLine, giftPlan, giftStep, giftTag, moneyText, safeHref } from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  gift: GiftView;
  /** já abre perguntando como foi */
  giving: boolean;
}>();
const emit = defineEmits<{ close: [] }>();

const { busy } = props.vault;
const asking = ref(props.giving);
const reaction = ref('');
const step = computed(() => giftStep(props.gift));
const href = computed(() => safeHref(props.gift.url));

const update = (payload: Record<string, unknown>) =>
  props.vault.updateGift(props.gift.id, payload, props.person.id);
async function walk() {
  if (step.value.status === 'given') asking.value = true;
  else if (await update({ status: step.value.status })) emit('close');
}
async function give() {
  const reactionNote = reaction.value.trim();
  if (await update({ status: 'given', ...(reactionNote ? { reactionNote } : {}) })) emit('close');
}
async function erase() {
  if (await props.vault.deleteGift(props.gift.id, props.person.id)) emit('close');
}
</script>

<style scoped>
.link {
  text-decoration: none;
}
</style>
