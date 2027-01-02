<!-- Rever um combinado: funciona, precisa mudar ou não faz mais sentido. Nunca conta falhas. -->
<template>
  <div class="review">
    <label v-if="canPostpone" class="lf-field">
      Rever de novo em (opcional)
      <input v-model="next" type="date" class="lf-input" />
    </label>
    <button type="button" class="lf-go" :disabled="busy" data-review="works" @click="answer('works')">
      Funciona
    </button>
    <div class="lf-row">
      <button type="button" class="lf-plain is-wide" :disabled="busy" @click="answer('needs_change')">
        Precisa mudar
      </button>
      <button type="button" class="lf-plain is-wide" :disabled="busy" @click="answer('retired')">
        Não faz sentido
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { AgreementReviewOutcome, AgreementView } from '../journal.types';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  pact: AgreementView;
  /** mostra o campo da próxima revisão */
  canPostpone?: boolean;
}>();
const emit = defineEmits<{ done: [] }>();

const { busy } = props.vault;
const next = ref('');
async function answer(outcome: AgreementReviewOutcome) {
  const saved = await props.vault.reviewAgreement(props.pact.id, {
    outcome,
    ...(next.value && outcome !== 'retired' ? { nextReviewDate: next.value } : {}),
  });
  if (saved) emit('done');
}
</script>

<style scoped>
.review {
  display: grid;
  gap: 9px;
}
</style>
