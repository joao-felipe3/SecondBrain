<!-- Uma ideia de encontro: guardar uma nova ou marcar se vocês já fizeram e querem repetir. -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    :title="idea ? 'Ideia de encontro' : 'Nova ideia'"
    save="Guardar"
    :remove="idea ? 'Apagar ideia' : ''"
    :ready="Boolean(form.title.trim()) && cost !== undefined"
    @close="$emit('close')"
    @save="save"
    @remove="erase"
  >
    <label class="lf-field">
      O que vocês querem fazer?
      <input
        v-model="form.title"
        type="text"
        class="lf-input"
        maxlength="200"
        placeholder="Ex.: piquenique no jardim"
        data-input="idea-title"
      />
    </label>
    <template v-if="idea">
      <label class="lf-switch is-boxed">
        <span>Já fizemos</span><input v-model="form.tried" type="checkbox" />
      </label>
      <label class="lf-switch is-boxed">
        <span>Quero repetir</span><input v-model="form.again" type="checkbox" />
      </label>
    </template>
    <div class="rp-two">
      <label class="lf-field">
        Quanto custa
        <select v-model="form.level" class="lf-input">
          <option v-for="(label, id) in DATE_COST_LABELS" :key="id" :value="id">{{ label }}</option>
        </select>
      </label>
      <label class="lf-field">
        Valor (opcional)
        <input
          v-model="form.cost"
          type="text"
          inputmode="decimal"
          class="lf-input"
          placeholder="R$"
          maxlength="12"
        />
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
      <label class="lf-field">
        Lugar
        <select v-model="form.weather" class="lf-input">
          <option value="any">Tanto faz</option>
          <option value="indoor">Fechado</option>
          <option value="outdoor">Ar livre</option>
        </select>
      </label>
      <label class="lf-field">
        Energia
        <select v-model="form.energy" class="lf-input">
          <option value="low">Pouca</option>
          <option value="medium">Média</option>
          <option value="high">Muita</option>
        </select>
      </label>
    </div>
    <p v-if="cost === undefined" class="lf-small is-wrong">Escreva o valor assim: 120 ou 120,50.</p>
    <label class="lf-switch is-boxed">
      <span>Precisa de reserva</span><input v-model="form.reserve" type="checkbox" />
    </label>
    <div v-if="form.reserve" class="rp-two">
      <label class="lf-field">
        Dias antes
        <select v-model.number="form.lead" class="lf-input">
          <option v-for="n in withOwn([0, 1, 2, 3, 5, 7, 14, 30], form.lead)" :key="n" :value="n">
            {{ n === 0 ? 'No dia' : n === 1 ? '1 dia' : `${n} dias` }}
          </option>
        </select>
      </label>
      <label class="lf-field">
        Onde reservar
        <input v-model="form.info" type="text" class="lf-input" maxlength="240" />
      </label>
    </div>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { DATE_COST_LABELS, type DateIdeaView } from '../dates-time.types';
import { moneyOf, spanText, withOwn } from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  idea: DateIdeaView | null;
}>();
const emit = defineEmits<{ close: [] }>();

const { idea } = props;
const form = reactive({
  title: idea?.title ?? '',
  level: idea?.costLevel ?? 'low',
  cost: idea?.estimatedCostBrl == null ? '' : String(idea.estimatedCostBrl).replace('.', ','),
  minutes: idea?.durationMinutes ?? 120,
  travel: idea?.travelMinutes ?? 15,
  weather: idea?.weather ?? 'any',
  energy: idea?.energyRequired ?? 'medium',
  reserve: idea?.needsReservation ?? false,
  lead: idea?.reservationLeadDays ?? 2,
  info: idea?.reservationInfo ?? '',
  tried: idea?.tried ?? false,
  again: idea?.wantToRepeat ?? false,
});
const cost = computed(() => moneyOf(form.cost));

async function save() {
  const payload = {
    title: form.title.trim(),
    costLevel: form.level,
    estimatedCostBrl: cost.value,
    durationMinutes: form.minutes,
    travelMinutes: form.travel,
    weather: form.weather,
    energyRequired: form.energy,
    needsReservation: form.reserve,
    ...(form.reserve ? { reservationLeadDays: form.lead } : {}),
    reservationInfo: form.info.trim(),
  };
  const saved = idea
    ? await props.vault.updateDateIdea(idea.id, {
        ...payload,
        tried: form.tried,
        wantToRepeat: form.again,
      })
    : await props.vault.createDateIdea({ personId: props.person.id, ...payload });
  if (saved) emit('close');
}
async function erase() {
  if (idea && (await props.vault.deleteDateIdea(idea.id))) emit('close');
}
</script>
