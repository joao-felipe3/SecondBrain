<template>
  <!-- o placar da ajuda para começar (Fase 16, item 20); sem nenhuma resposta, não há o que mostrar -->
  <div v-if="view && (view.answers || cleared)" class="block">
    <h4>O que ajuda quando você trava</h4>
    <p v-if="cleared && !view.answers" role="status">Placar zerado. O app recomeça a aprender.</p>
    <template v-else>
      <p>{{ scoreSummary(view) }}</p>
      <ul>
        <li v-for="score in view.ways" :key="score.way" class="row">
          <span>{{ START_WAYS[score.way].label }}</span>
          <span>{{ score.total ? `${score.helped} de ${score.total}` : 'sem resposta' }}</span>
        </li>
      </ul>
      <p class="hint">
        Quantas vezes cada jeito ajudou, nos últimos 6 meses. O que é recente pesa mais no destaque.
      </p>
      <div class="actions">
        <template v-if="asking">
          <span>Zerar o placar?</span>
          <button type="button" class="link" :disabled="busy" @click="clear">Zerar</button>
          <button type="button" class="link" @click="asking = false">Cancelar</button>
        </template>
        <button v-else type="button" class="link" @click="asking = true">Zerar placar</button>
        <WhyLink id="start-help-learning" text="Como funciona e desligar" />
      </div>
    </template>
    <p v-if="failed" class="hint" role="status">Não foi possível zerar agora.</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useApi, type ApiResult } from '~/composables/api/useApi';
import { useSettings } from '~/composables/useSettings';
import { isSuggestionOn } from '~/composables/utils/suggestions';
import { START_WAYS, scoreSummary, type StartScoreView } from '~/features/mirror/utils/startHelp';

const { effective } = useSettings();
const view = ref<StartScoreView | null>(null);
const asking = ref(false);
const cleared = ref(false);
const busy = ref(false);
const failed = ref(false);

function take({ data, error }: ApiResult<StartScoreView>): boolean {
  const ok = !error && Array.isArray(data?.ways);
  if (ok) view.value = data;
  return ok;
}
const load = async () => take(await useApi('/mirror/start-help/score').get<StartScoreView>());

async function clear() {
  busy.value = true;
  cleared.value = take(await useApi('/mirror/start-help/score').remove<StartScoreView>());
  busy.value = false;
  failed.value = !cleared.value;
  asking.value = false;
}

onMounted(load);
// ligar ou desligar pelo painel muda o que o placar diz
watch(() => isSuggestionOn(effective.value, 'start-help-learning'), load);
</script>

<style scoped src="./mirrorPanel.css"></style>
<style scoped>
.row {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
.row span:last-child {
  flex: none;
  font-variant-numeric: tabular-nums;
}
</style>
