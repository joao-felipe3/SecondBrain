<template>
  <div class="contract-tab">
    <p v-if="failed" class="contract-hint" role="alert">
      Não consegui ler os contratos agora.
      <button type="button" class="contract-btn" @click="load()">Tentar de novo</button>
    </p>

    <template v-else-if="contracts">
      <section v-if="active" class="contract-card" aria-label="Contrato valendo">
        <p class="contract-title">
          Faltam <strong>{{ left(msTo(active.endsAt)) }}</strong>
        </p>
        <p class="contract-hint">
          Até {{ when(active.endsAt) }}, cobrindo {{ names(active) }}.
          <template v-if="active.passes">
            Você deixou passar {{ active.passes === 1 ? '1 vez' : `${active.passes} vezes` }}.
          </template>
        </p>
        <ul v-if="active.breaches.length" class="contract-breaches">
          <li v-for="breach in active.breaches" :key="breach.kind + breach.at">
            {{ breach.label }} ({{ when(breach.at) }})
          </li>
        </ul>

        <div v-if="warning" class="contract-form" role="status">
          <p class="contract-hint">
            {{ warning }}. Que tal voltar ao modo Guardião, que só lembra e não prende?
          </p>
          <button
            type="button"
            class="contract-btn is-main"
            :disabled="busy"
            @click="emergency(active.id, `${warning}.`)"
          >
            Voltar ao modo Guardião
          </button>
          <p class="contract-hint">
            Encerra o contrato na hora, sem espera, e não gasta saída antecipada. A escolha é sua.
          </p>
        </div>

        <template v-if="active.exit">
          <template v-if="msTo(active.exit.readyAt) > 0">
            <p class="contract-hint">
              Você pode sair em <b>{{ countdown(msTo(active.exit.readyAt)) }}</b
              >. Até lá, dá para mudar de ideia.
            </p>
          </template>
          <form v-else class="contract-form" @submit.prevent="confirmExit(active.id, phrase)">
            <label>
              <span>
                Para sair, escreva: <b>{{ contracts.exitPhrase }}</b>
              </span>
              <input v-model="phrase" type="text" maxlength="200" autocomplete="off" />
            </label>
            <button type="submit" class="contract-btn" :disabled="busy || !phrase.trim()">
              Sair do contrato
            </button>
            <p class="contract-hint">Este pedido vale até {{ when(active.exit.expiresAt) }}.</p>
          </form>
          <button
            type="button"
            class="contract-btn is-main"
            :disabled="busy"
            @click="withdrawExit(active.id)"
          >
            Continuar no contrato
          </button>
        </template>
        <template v-else-if="contracts.exitsUsed < active.weeklyExitLimit">
          <button type="button" class="contract-btn" :disabled="busy" @click="requestExit(active.id)">
            Quero sair antes do fim
          </button>
          <p class="contract-hint">
            Começa uma espera de {{ active.waitMinutes }} minutos. Restam
            {{ active.weeklyExitLimit - contracts.exitsUsed }} de {{ active.weeklyExitLimit }} saídas nos
            últimos 7 dias.
            <template v-if="contracts.stakes.exitPenalty">
              Saindo antes, tarefas e focos rendem 15% menos XP por 2 horas.
            </template>
          </p>
        </template>
        <p v-else class="contract-hint">
          Sem saída antecipada disponível. Se precisar, use a emergência.
        </p>

        <form class="contract-emergency" @submit.prevent="onEmergency(active.id)">
          <label>
            <span>Emergência encerra na hora. Motivo, se quiser contar:</span>
            <input v-model="reason" type="text" maxlength="200" />
          </label>
          <button type="submit" class="contract-btn is-emergency" :disabled="busy">
            Emergência: encerrar agora
          </button>
          <p class="contract-hint">Daqui, o computador fica sabendo em até 10 segundos.</p>
        </form>
      </section>

      <section v-else class="contract-card" aria-label="Novo contrato">
        <p v-if="warning" class="contract-hint" role="status">
          {{ warning }}. Por agora, o modo Guardião costuma ser a melhor companhia.
        </p>
        <template v-if="!making">
          <strong>Contrato de foco</strong>
          <p class="contract-hint">
            Um combinado seu com você: por um tempo que você escolhe, as fontes ficam cobertas e sair dá
            um pouco de trabalho. Está desligado e só liga se você fizer um.
          </p>
          <button type="button" class="contract-btn is-main" @click="making = true">
            Fazer um contrato
          </button>
        </template>
        <FocusContractForm
          v-else
          :busy="busy"
          :stakes="contracts.stakes"
          @confirm="onConfirm"
          @close="making = false"
        />
      </section>
      <p v-if="penaltyUntil" class="contract-hint" role="status">
        Pela saída antecipada, tarefas e focos rendem 15% menos XP até {{ when(penaltyUntil) }}.
      </p>
      <p v-if="error" class="contract-problem" role="alert">{{ error }}</p>

      <section v-if="scheduled.length" class="contract-card" aria-label="Agendados">
        <strong>Agendados</strong>
        <ul class="contract-list">
          <li v-for="contract in scheduled" :key="contract.id">
            <span>{{ when(contract.startsAt) }} até {{ when(contract.endsAt) }}</span>
            <button type="button" class="contract-btn" :disabled="busy" @click="cancel(contract.id)">
              Cancelar
            </button>
          </li>
        </ul>
        <p class="contract-hint">Antes de começar, cancelar é livre.</p>
      </section>

      <section v-if="contracts.recent.length" class="contract-card" aria-label="Últimos contratos">
        <strong>Últimos</strong>
        <ul class="contract-list">
          <li v-for="contract in contracts.recent" :key="contract.id">
            <span>{{ when(contract.startsAt) }}</span>
            <span>{{ outcome(contract) }}</span>
          </li>
        </ul>
      </section>

      <details class="contract-card">
        <summary>O que um contrato nunca cobre</summary>
        <p v-for="group in contracts.fixedAllowlist" :key="group.label" class="contract-hint">
          <b>{{ group.label }}:</b> {{ group.items.map((item) => item.pattern).join(', ') }}.
        </p>
      </details>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { currentCharacter } from '~/composables/useCharacter';
import { DOPAMINE_CATEGORY_LABELS as LABELS } from '~/composables/useMonitoring';
import { wellbeingWarning } from '~/composables/utils/vitals';
import FocusContractForm from '~/features/monitoring/components/FocusContractForm.vue';
import {
  useFocusContracts,
  type FocusContractView,
  type NewFocusContract,
} from '~/features/monitoring/composables/useFocusContracts';
import { countdown, left, when } from '~/features/monitoring/utils/contractTime';

const {
  contracts,
  failed,
  busy,
  error,
  load,
  create,
  cancel,
  requestExit,
  withdrawExit,
  confirmExit,
  emergency,
} = useFocusContracts();

/** Salvaguarda de bem-estar (Fase 13, item 19): só sugere, nunca encerra sozinha. */
const warning = computed(() => wellbeingWarning(currentCharacter.value));

const making = ref(false);
const phrase = ref('');
const reason = ref('');
const now = ref(Date.now());

const msTo = (iso: string) => new Date(iso).getTime() - now.value;
const active = computed(() => contracts.value?.open.find((c) => c.state === 'active') ?? null);
const scheduled = computed(() => contracts.value?.open.filter((c) => c.state === 'scheduled') ?? []);
const penaltyUntil = computed(() => {
  const until = contracts.value?.stakes.penaltyUntil;
  return until && msTo(until) > 0 ? until : null;
});
const names = ({ categories }: FocusContractView) => categories.map((id) => LABELS[id]).join(', ');

/** Algo começou, acabou ou venceu desde a última leitura? */
const isStale = computed(() =>
  (contracts.value?.open ?? []).some(
    ({ state, startsAt, endsAt, exit }) =>
      msTo(state === 'active' ? endsAt : startsAt) <= 0 || (exit && msTo(exit.expiresAt) <= 0),
  ),
);
watch(isStale, (stale) => stale && void load());
watch(
  () => active.value?.exit?.readyAt,
  () => (phrase.value = ''),
);

let staleFor = 0;
let timer: ReturnType<typeof setInterval> | undefined;
let stopLive: (() => void) | undefined;
onMounted(() => {
  void load();
  timer = setInterval(() => {
    now.value = Date.now();
    // o relógio daqui pode estar adiantado em relação ao servidor
    staleFor = isStale.value ? staleFor + 1 : 0;
    if (staleFor && staleFor % 5 === 0) void load();
  }, 1000);
  // uma emergência apertada no computador também aparece aqui
  stopLive = onLiveView('monitoring', () => void load());
});
onBeforeUnmount(() => {
  clearInterval(timer);
  stopLive?.();
});

async function onConfirm(contract: NewFocusContract) {
  if (await create(contract)) making.value = false;
}

async function onEmergency(id: string) {
  if (await emergency(id, reason.value)) reason.value = '';
}

function outcome({ state, breaches, bonusXp }: FocusContractView): string {
  switch (state) {
    case 'kept':
      return bonusXp ? `Cumprido, +${bonusXp} XP` : 'Cumprido';
    case 'broken':
      return `Até o fim, com ${breaches.length === 1 ? '1 quebra' : `${breaches.length} quebras`}`;
    case 'left-early':
      return 'Saída antecipada';
    case 'emergency':
      return 'Emergência';
    default:
      return 'Cancelado antes de começar';
  }
}
</script>

<style scoped src="./FocusContract.css" />
