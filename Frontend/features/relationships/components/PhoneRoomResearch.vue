<!--
  A pesquisa sob pedido, em três passos: o que procurar, conferir o texto exato que sai daqui e as opções. Nada é enviado
  antes de a pessoa ler e confirmar.
-->
<template>
  <div class="rp-steps" role="img" :aria-label="`Passo ${step} de 3`">
    <i v-for="n in 3" :key="n" :class="{ 'is-done': n <= step }" />
  </div>

  <template v-if="refusal">
    <p class="lf-notice">{{ refusal.reason }}</p>
    <h3 class="lf-heading">Para pensar</h3>
    <ul class="lf-points">
      <li v-for="item in refusal.reflectionQuestions" :key="item">{{ item }}</li>
    </ul>
    <button type="button" class="lf-plain again" @click="again">Procurar outra coisa</button>
  </template>

  <form v-else-if="step === 1" class="rp-sheet" @submit.prevent="look">
    <p v-if="aiOff" class="lf-notice">
      A pesquisa na internet está desligada no cofre. A busca usa só o que você guardou aqui.
    </p>
    <PhoneRoomChips
      v-if="place === 'dates'"
      :model-value="form.kind"
      :options="[
        { id: 'date', label: 'Encontro' },
        { id: 'itinerary', label: 'Roteiro curto' },
      ]"
      label="O que procurar"
      @pick="form.kind = $event"
    />
    <label class="lf-field">
      O que procurar?
      <textarea
        v-model="form.query"
        class="lf-input"
        rows="2"
        maxlength="360"
        :placeholder="
          place === 'gifts' ? 'Ex.: algo para quem ama peônias' : 'Ex.: café tranquilo com jardim'
        "
        data-input="research-query"
      />
    </label>
    <div class="rp-two">
      <label class="lf-field">
        Gastar até
        <input
          v-model="form.money"
          type="text"
          inputmode="decimal"
          class="lf-input"
          placeholder="R$"
          maxlength="12"
        />
      </label>
      <label class="lf-field">
        Quando ou onde
        <input
          v-model="form.when"
          type="text"
          class="lf-input"
          maxlength="80"
          placeholder="Ex.: sábado"
        />
      </label>
    </div>
    <p v-if="money === undefined" class="lf-small is-wrong">Escreva o valor assim: 120 ou 120,50.</p>
    <label v-if="notes.length" class="lf-field">
      Partir de uma anotação?
      <select v-model="form.noteId" class="lf-input">
        <option value="">Não</option>
        <option v-for="note in notes.slice(0, 30)" :key="note.id" :value="note.id">
          {{ note.text.slice(0, 60) }}
        </option>
      </select>
    </label>
    <button type="submit" class="lf-go" :disabled="busy || !form.query.trim() || money === undefined">
      Montar o texto
    </button>
    <p class="lf-small lf-center">Nada é enviado ainda. Você confere antes.</p>
  </form>

  <form v-else-if="step === 2" class="rp-sheet" @submit.prevent="send">
    <label class="lf-field">
      {{ aiOff ? 'O texto da busca' : 'Só este texto sai daqui' }}
      <textarea
        v-model="text"
        class="lf-input"
        rows="3"
        maxlength="360"
        data-input="research-text"
        @input="sure = false"
      />
    </label>
    <p v-if="researchPreview?.removedItems.length" class="lf-small">
      Já tirei: {{ researchPreview.removedItems.join(', ') }}.
    </p>
    <label class="lf-switch is-boxed">
      <span>Li, e não há nome, contato, saúde nem briga</span>
      <input v-model="sure" type="checkbox" data-input="research-sure" />
    </label>
    <div class="lf-row">
      <button type="button" class="lf-plain" @click="researchPreview = null">Voltar</button>
      <button type="submit" class="lf-go" :disabled="busy || !sure || !text.trim()">Pesquisar</button>
    </div>
  </form>

  <template v-else-if="researchResult">
    <p class="lf-small">
      {{ researchResult.aiUsed ? 'Da internet' : 'Do que você guardou' }}, em
      {{ shortDate(researchResult.consultedAt) }}. São sugestões: confira antes.
    </p>
    <section v-for="item in researchResult.options" :key="item.title" class="rp-now">
      <p class="rp-main">
        <strong>{{ item.title }}</strong
        ><small>{{ item.summary }}</small>
        <small v-if="item.linkedNoteReason && !item.linkedNoteReason.startsWith('Critérios')">{{
          item.linkedNoteReason
        }}</small>
      </p>
      <div class="lf-row">
        <a
          v-if="safeHref(item.url)"
          class="lf-plain link"
          :href="safeHref(item.url)!"
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir
        </a>
        <button
          type="button"
          class="lf-plain is-wide"
          :disabled="busy || kept.includes(item.title)"
          @click="keep(item)"
        >
          {{ kept.includes(item.title) ? 'Já está nas ideias' : 'Guardar nas ideias' }}
        </button>
      </div>
    </section>
    <p v-if="!researchResult.options.length" class="lf-text">Nada encontrado com esses detalhes.</p>
    <button type="button" class="lf-plain again" @click="again">Procurar outra coisa</button>
  </template>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import { shortDate } from '../phoneRoom';
import { moneyOf, safeHref } from '../phoneRoomPlaces';
import type { RelationshipPersonItem, ResearchKind, ResearchOptionItem } from '../relationships.types';
import { dateFromResearch, giftFromResearch } from '../research.util';
import PhoneRoomChips from './PhoneRoomChips.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  place: 'gifts' | 'dates';
}>();

const { notes, researchPreview, researchResult, vaultStatus, busy } = props.vault;
const aiOff = computed(() => vaultStatus.value?.researchAiEnabled === false);
const refusal = computed(() => researchResult.value?.refusal ?? researchPreview.value?.refusal ?? null);
const step = computed(() => (researchResult.value ? 3 : researchPreview.value ? 2 : 1));

const form = reactive({
  kind: (props.place === 'gifts' ? 'gift' : 'date') as ResearchKind,
  query: '',
  money: '',
  when: '',
  noteId: '',
});
const money = computed(() => moneyOf(form.money));
const look = () =>
  props.vault.previewResearch({
    personId: props.person.id,
    kind: form.kind,
    queryText: form.query.trim(),
    linkedNoteId: form.noteId || null,
    maxBudgetBrl: money.value ?? null,
    whenHint: form.when.trim() || undefined,
  });

const text = ref('');
const sure = ref(false);
watch(researchPreview, (preview) => {
  text.value = preview?.previewText ?? '';
  sure.value = false;
});
async function send() {
  if (!sure.value) return;
  await props.vault.executeResearch({
    personId: props.person.id,
    kind: form.kind,
    approvedPreviewText: text.value.trim(),
    previewConfirmed: true,
    linkedNoteId: researchPreview.value?.linkedNoteId ?? null,
  });
}

const { giftIdeas, dateIdeas } = props.vault;
/** a busca local também devolve o que já estava guardado */
const kept = computed(() =>
  (props.place === 'gifts' ? giftIdeas.value : dateIdeas.value).map((item) => item.title),
);
async function keep(item: ResearchOptionItem) {
  const { id } = props.person;
  if (props.place === 'gifts') await props.vault.createGift(giftFromResearch(item, id), id);
  else await props.vault.createDateIdea(dateFromResearch(item, id));
}
function again() {
  researchPreview.value = null;
  researchResult.value = null;
}
// a pesquisa de Presentes não aparece em Encontros
again();
onBeforeUnmount(again);
</script>

<style scoped>
.again {
  flex: none;
}
.link {
  text-decoration: none;
}
</style>
