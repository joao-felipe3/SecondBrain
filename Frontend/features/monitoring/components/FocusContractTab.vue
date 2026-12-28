<!-- Contrato de foco: por um tempo escolhido, as fontes ficam cobertas e sair antes dá um pouco de trabalho. -->
<template>
  <div class="contract">
    <p v-if="failed" class="callout" role="alert">
      Não consegui ler os contratos agora.
      <button type="button" class="btn" @click="load()">Tentar de novo</button>
    </p>

    <template v-else-if="contracts">
      <section v-if="active" class="running" aria-label="Contrato valendo">
        <p class="remaining">
          Faltam <strong>{{ left(msTo(active.endsAt)) }}</strong>
        </p>
        <p class="lead">
          Até {{ when(active.endsAt) }}, em bloqueio duro para {{ names(active) }} ({{
            active.appAction === 'close' ? 'pedido normal de fechamento' : 'minimizar apps'
          }}).
          <template v-if="active.passes">
            Você deixou passar {{ active.passes === 1 ? '1 vez' : `${active.passes} vezes` }}.
          </template>
        </p>
        <ul v-if="active.breaches.length" class="breaches">
          <li v-for="breach in active.breaches" :key="breach.kind + breach.at">
            {{ breach.label }} ({{ when(breach.at) }})
          </li>
        </ul>

        <div v-if="warning" class="callout" role="status">
          <p>
            {{ warning }}. Que tal voltar ao modo Guardião, que só lembra e não prende? Encerra o
            contrato na hora, sem espera, e não gasta saída antecipada. A escolha é sua.
          </p>
          <button
            type="button"
            class="btn"
            :disabled="busy"
            @click="emergency(active.id, `${warning}.`)"
          >
            Voltar ao modo Guardião
          </button>
        </div>

        <div class="block">
          <template v-if="active.exit">
            <p v-if="msTo(active.exit.readyAt) > 0" class="lead">
              Você pode sair em <b>{{ countdown(msTo(active.exit.readyAt)) }}</b
              >. Até lá, dá para mudar de ideia.
            </p>
            <form v-else class="contract-form" @submit.prevent="confirmExit(active.id, phrase)">
              <p class="note">
                Para sair, escreva: <b>{{ contracts.exitPhrase }}</b
                >. Este pedido vale até {{ when(active.exit.expiresAt) }}.
              </p>
              <div class="line">
                <input
                  v-model="phrase"
                  class="field grow"
                  type="text"
                  maxlength="200"
                  autocomplete="off"
                  aria-label="A frase para sair"
                />
                <button type="submit" class="btn" :disabled="busy || !phrase.trim()">
                  Sair do contrato
                </button>
              </div>
            </form>
            <button type="button" class="btn" :disabled="busy" @click="withdrawExit(active.id)">
              Continuar no contrato
            </button>
          </template>
          <template v-else-if="contracts.exitsUsed < active.weeklyExitLimit">
            <button type="button" class="btn" :disabled="busy" @click="requestExit(active.id)">
              Quero sair antes do fim
            </button>
            <p class="note">
              Começa uma espera de {{ active.waitMinutes }} minutos. {{ exitsLeft }}
              <template v-if="contracts.stakes.exitPenalty">
                Saindo antes, tarefas e focos rendem 15% menos XP por 2 horas.
              </template>
            </p>
          </template>
          <p v-else class="note">Sem saída antecipada disponível. Se precisar, use a emergência.</p>
        </div>

        <form class="block emergency" @submit.prevent="onEmergency(active.id)">
          <p class="note">
            Emergência encerra na hora. Daqui, o computador fica sabendo em até 10 segundos.
          </p>
          <div class="line">
            <input
              v-model="reason"
              class="field grow"
              type="text"
              maxlength="200"
              aria-label="Motivo da emergência"
              placeholder="Motivo, se quiser contar"
            />
            <button type="submit" class="btn is-emergency" :disabled="busy">
              Emergência: encerrar agora
            </button>
          </div>
        </form>
      </section>

      <section v-else class="new-contract" aria-label="Novo contrato">
        <p v-if="warning" class="callout" role="status">
          {{ warning }}. Por agora, o modo Guardião costuma ser a melhor companhia.
        </p>
        <template v-if="!making">
          <p class="lead">
            Um combinado seu com você: por um tempo que você escolhe, as distrações ficam cobertas e sair
            antes dá um pouco de trabalho. Está desligado e só liga se você fizer um.
          </p>
          <button type="button" class="btn" @click="making = true">Fazer um contrato</button>
        </template>
        <FocusContractForm
          v-else
          :busy="busy"
          :stakes="contracts.stakes"
          @confirm="onConfirm"
          @close="making = false"
        />
      </section>
      <p v-if="penaltyUntil" class="callout" role="status">
        Pela saída antecipada, tarefas e focos rendem 15% menos XP até {{ when(penaltyUntil) }}.
      </p>
      <p v-if="error" class="problem" role="alert">{{ error }}</p>

      <!-- com o formulário aberto, o resto sai do caminho -->
      <template v-if="!making || active">
        <section v-if="scheduled.length" class="block" aria-label="Agendados">
          <h4 class="sub-title">Agendados</h4>
          <ul class="rows">
            <li v-for="contract in scheduled" :key="contract.id" class="past">
              <span>{{ when(contract.startsAt) }} até {{ when(contract.endsAt) }}</span>
              <button type="button" class="btn" :disabled="busy" @click="cancel(contract.id)">
                Cancelar
              </button>
            </li>
          </ul>
          <p class="note">Antes de começar, cancelar é livre.</p>
        </section>

        <section v-if="contracts.recent.length" class="block" aria-label="Últimos contratos">
          <h4 class="sub-title">Últimos</h4>
          <ul class="rows">
            <li v-for="contract in contracts.recent" :key="contract.id" class="past">
              <span>{{ when(contract.startsAt) }}</span>
              <span>{{ outcome(contract) }}</span>
            </li>
          </ul>
        </section>

        <details class="block never">
          <summary>O que um contrato nunca cobre</summary>
          <p v-for="group in contracts.fixedAllowlist" :key="group.label" class="note">
            <b>{{ group.label }}:</b> {{ group.items.map((item) => item.pattern).join(', ') }}.
          </p>
        </details>
      </template>
    </template>
    <p v-else class="note" role="status">Carregando os contratos…</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import { DOPAMINE_CATEGORY_LABELS as LABELS } from '~/composables/useMonitoring';
import { countdown, left, when } from '~/composables/utils/timeLeft';
import { wellbeingWarning } from '~/composables/utils/vitals';
import FocusContractForm from '~/features/monitoring/components/FocusContractForm.vue';
import {
  useContractClock,
  useFocusContracts,
  type FocusContractView,
  type NewFocusContract,
} from '~/features/monitoring/composables/useFocusContracts';

const {
  contracts,
  active,
  scheduled,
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
const { now } = useContractClock();

/** Salvaguarda de bem-estar (Fase 13, item 19): só sugere, nunca encerra sozinha. */
const warning = computed(() => wellbeingWarning(currentCharacter.value));

const making = ref(false);
const phrase = ref('');
const reason = ref('');

const msTo = (iso: string) => new Date(iso).getTime() - now.value;
const penaltyUntil = computed(() => {
  const until = contracts.value?.stakes.penaltyUntil;
  return until && msTo(until) > 0 ? until : null;
});
/** "Resta 1 de 1 saída nos últimos 7 dias." */
const exitsLeft = computed(() => {
  const limit = active.value?.weeklyExitLimit ?? 0;
  const left = limit - (contracts.value?.exitsUsed ?? 0);
  return `${left === 1 ? 'Resta' : 'Restam'} ${left} de ${limit} ${limit === 1 ? 'saída' : 'saídas'} nos últimos 7 dias.`;
});
const names = ({ categories }: FocusContractView) => categories.map((id) => LABELS[id]).join(', ');

watch(
  () => active.value?.exit?.readyAt,
  () => (phrase.value = ''),
);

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

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.contract > * + *,
.running > * + *,
.new-contract > * + * {
  margin-top: 0.8rem;
}

.running,
.contract-form,
.never {
  overflow-wrap: anywhere;
}

.remaining {
  margin: 0;
  font-size: 1.1rem;
}

.remaining strong {
  font-size: 1.7rem;
}

.emergency,
.never {
  break-inside: avoid;
}

.breaches {
  margin: 0;
  padding-left: 1.1rem;
  font-size: 0.875rem;
  color: #8e1408;
}

.contract-form > * + * {
  margin-top: 0.5rem;
}

.past {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem 1rem;
  padding: 0.35rem 0;
  font-size: 0.875rem;
  break-inside: avoid;
}

.never summary {
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
}

.never .note {
  margin-top: 0.5rem;
}

html.is-phone .never summary {
  padding: 12px 0;
}
</style>
