<template>
  <form v-if="!draft" class="contract-form questions" @submit.prevent="review">
    <label class="pick">
      <span>Começa</span>
      <select v-model="start" class="field">
        <option value="now">Agora</option>
        <option value="later">Em outro momento</option>
      </select>
    </label>
    <label v-if="start === 'later'" class="pick">
      <span>Dia e hora</span>
      <input v-model="startsAt" class="field" type="datetime-local" required />
    </label>
    <label class="pick">
      <span>Vale por</span>
      <select v-model="length" class="field">
        <option v-for="minutes in SESSIONS" :key="minutes" :value="String(minutes)">
          {{ minutes }} minutos
        </option>
        <option value="until">Até um horário</option>
        <option value="day">Até o fim do dia</option>
      </select>
    </label>
    <label v-if="length === 'until'" class="pick">
      <span>Até as</span>
      <input v-model="until" class="field" type="time" required />
    </label>
    <fieldset class="wide">
      <legend>O que fica coberto</legend>
      <label v-for="(label, id) in LABELS" :key="id" class="check">
        <input v-model="categories" type="checkbox" :value="id" />
        <span>{{ label }}</span>
      </label>
    </fieldset>
    <label class="pick">
      <span>Para sair antes, esperar</span>
      <select v-model.number="waitMinutes" class="field">
        <option v-for="minutes in WAITS" :key="minutes" :value="minutes">{{ minutes }} minutos</option>
      </select>
    </label>
    <label class="pick">
      <span>Saídas antecipadas em 7 dias</span>
      <select v-model.number="weeklyExitLimit" class="field">
        <option :value="0">Nenhuma, só emergência</option>
        <option v-for="n in 3" :key="n" :value="n">Até {{ n }}</option>
      </select>
    </label>
    <label class="pick wide">
      <span>Ao abrir um programa da lista</span>
      <select v-model="appAction" class="field">
        <option value="minimize">Minimizar a janela (padrão)</option>
        <option value="close">Pedir fechamento normal (sem matar processo)</option>
      </select>
    </label>
    <p v-if="problem" class="problem wide" role="alert">{{ problem }}</p>
    <div class="line wide">
      <button type="submit" class="btn">Ver o que muda</button>
      <button type="button" class="btn is-quiet" @click="emit('close')">Desistir</button>
    </div>
  </form>

  <div v-else class="contract-form" role="group" aria-label="Resumo do contrato">
    <h4 class="sub-title">Antes de confirmar, o que muda</h4>
    <ul class="summary">
      <li>
        Vale de <b>{{ when(draft.startsAt) }}</b> até <b>{{ when(draft.endsAt) }}</b
        >.
      </li>
      <li>
        {{ names }}: entram em bloqueio duro, sem “deixar passar”. Sites ficam cobertos pela extensão e
        programas
        {{ draft.appAction === 'close' ? 'recebem pedido normal de fechamento' : 'são minimizados' }}.
        Nada é fechado à força.
      </li>
      <li v-if="draft.weeklyExitLimit">
        Sair antes do fim pede {{ draft.waitMinutes }} minutos de espera e uma frase digitada, até
        {{ draft.weeklyExitLimit === 1 ? '1 vez' : `${draft.weeklyExitLimit} vezes` }} em 7 dias.
      </li>
      <li v-else>Não há saída antecipada: antes do fim, só a emergência encerra.</li>
      <li v-if="stakes.bonus">
        Cumprir sem “deixar passar” e sem quebra rende 5 XP a cada 30 minutos, até 20 XP, uma vez por
        dia.
      </li>
      <li v-if="stakes.exitPenalty && draft.weeklyExitLimit">
        Se você sair antes, tarefas e focos rendem 15% menos XP por 2 horas. Você não perde nada do que
        já tem.
      </li>
      <li>A emergência encerra na hora, sem espera, e só registra o motivo que você quiser dar.</li>
      <li>
        Fechar o Guardião, tirar a extensão, mexer no relógio ou pausar por mais de 1 minuto continua
        possível, mas fica registrado como quebra.
      </li>
      <li>As suas listas ficam como estão: o que você mudar nelas só vale quando o contrato acabar.</li>
      <li>Só funciona com o Guardião aberto no computador, que fica sabendo em até 30 segundos.</li>
    </ul>
    <div class="line">
      <button type="button" class="btn" :disabled="busy" @click="emit('confirm', draft)">
        {{ busy ? 'Confirmando…' : 'Confirmo este contrato' }}
      </button>
      <button type="button" class="btn is-quiet" @click="draft = null">Mudar algo</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  DOPAMINE_CATEGORY_LABELS as LABELS,
  type ContractAppAction,
  type DopamineCategoryId,
} from '~/composables/useMonitoring';
import type {
  FocusContractsView,
  NewFocusContract,
} from '~/features/monitoring/composables/useFocusContracts';
import { when } from '~/composables/utils/timeLeft';

defineProps<{ busy: boolean; stakes: FocusContractsView['stakes'] }>();
const emit = defineEmits<{ confirm: [contract: NewFocusContract]; close: [] }>();

const SESSIONS = [25, 50, 90];
const WAITS = [5, 10, 20, 30];
const MINUTE = 60_000;

const start = ref<'now' | 'later'>('now');
const startsAt = ref('');
const length = ref('50');
const until = ref('');
const categories = ref<DopamineCategoryId[]>(['social', 'short-video', 'games']);
const waitMinutes = ref(10);
const weeklyExitLimit = ref(1);
const appAction = ref<ContractAppAction>('minimize');
const problem = ref('');
const draft = ref<NewFocusContract | null>(null);

const names = computed(() => (draft.value?.categories ?? []).map((id) => LABELS[id]).join(', '));

/** Um horário que já passou no dia do começo é o do dia seguinte. */
function endOf(begin: Date): Date {
  if (length.value === 'day') {
    return new Date(begin.getFullYear(), begin.getMonth(), begin.getDate() + 1);
  }
  if (length.value === 'until') {
    const [hours = NaN, minutes = NaN] = until.value.split(':').map(Number);
    const end = new Date(begin);
    end.setHours(hours, minutes, 0, 0);
    if (end <= begin) end.setDate(end.getDate() + 1);
    return end;
  }
  return new Date(begin.getTime() + Number(length.value) * MINUTE);
}

function review() {
  problem.value = '';
  const begin = start.value === 'now' ? new Date() : new Date(startsAt.value);
  const end = endOf(begin);
  if (Number.isNaN(begin.getTime()) || Number.isNaN(end.getTime())) {
    problem.value = 'Escolha quando começa e quando acaba.';
  } else if (start.value === 'later' && begin.getTime() < Date.now()) {
    problem.value = 'Esse horário já passou.';
  } else if (end.getTime() - begin.getTime() < 15 * MINUTE) {
    problem.value = 'O contrato precisa durar pelo menos 15 minutos.';
  } else if (!categories.value.length) {
    problem.value = 'Escolha pelo menos uma categoria.';
  }
  if (problem.value) return;
  draft.value = {
    startsAt: begin.toISOString(),
    endsAt: end.toISOString(),
    categories: [...categories.value],
    appAction: appAction.value,
    waitMinutes: waitMinutes.value,
    weeklyExitLimit: weeklyExitLimit.value,
  };
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.questions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem 1.25rem;
  align-items: end;
}

.pick {
  display: grid;
  gap: 0.25rem;
  font-size: 0.9rem;
}

.wide {
  grid-column: 1 / -1;
}

fieldset {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1.25rem;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 0.35rem;
  padding: 0;
  font-size: 0.9rem;
}

.summary {
  display: grid;
  gap: 0.3rem;
  margin: 0 0 0.75rem;
  padding-left: 1.1rem;
  font-size: 0.875rem;
  line-height: 1.4;
}

html.is-phone .questions {
  grid-template-columns: minmax(0, 1fr);
}
</style>
