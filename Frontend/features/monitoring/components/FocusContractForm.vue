<template>
  <form v-if="!draft" class="contract-form" @submit.prevent="review">
    <label>
      <span>Começa</span>
      <select v-model="start">
        <option value="now">Agora</option>
        <option value="later">Em outro momento</option>
      </select>
    </label>
    <label v-if="start === 'later'">
      <span>Dia e hora</span>
      <input v-model="startsAt" type="datetime-local" required />
    </label>
    <label>
      <span>Vale por</span>
      <select v-model="length">
        <option v-for="minutes in SESSIONS" :key="minutes" :value="String(minutes)">
          {{ minutes }} minutos
        </option>
        <option value="until">Até um horário</option>
        <option value="day">Até o fim do dia</option>
      </select>
    </label>
    <label v-if="length === 'until'">
      <span>Até as</span>
      <input v-model="until" type="time" required />
    </label>
    <fieldset>
      <legend>O que fica coberto</legend>
      <label v-for="(label, id) in LABELS" :key="id" class="contract-check">
        <input v-model="categories" type="checkbox" :value="id" />
        <span>{{ label }}</span>
      </label>
    </fieldset>
    <label>
      <span>Para sair antes, esperar</span>
      <select v-model.number="waitMinutes">
        <option v-for="minutes in WAITS" :key="minutes" :value="minutes">{{ minutes }} minutos</option>
      </select>
    </label>
    <label>
      <span>Saídas antecipadas em 7 dias</span>
      <select v-model.number="weeklyExitLimit">
        <option :value="0">Nenhuma, só emergência</option>
        <option v-for="n in 3" :key="n" :value="n">Até {{ n }}</option>
      </select>
    </label>
    <p v-if="problem" class="contract-problem" role="alert">{{ problem }}</p>
    <div class="contract-actions">
      <button type="submit" class="contract-btn is-main">Ver o que muda</button>
      <button type="button" class="contract-btn" @click="emit('close')">Desistir</button>
    </div>
  </form>

  <div v-else class="contract-form" role="group" aria-label="Resumo do contrato">
    <strong>Antes de confirmar, o que muda</strong>
    <ul class="contract-summary">
      <li>
        Vale de <b>{{ when(draft.startsAt) }}</b> até <b>{{ when(draft.endsAt) }}</b
        >.
      </li>
      <li>
        {{ names }}: ficam cobertas pela tela da intenção. “Deixar passar” continua a um clique, libera
        por 15 minutos e fica contado. Nada é fechado à força.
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
    <div class="contract-actions">
      <button
        type="button"
        class="contract-btn is-main"
        :disabled="busy"
        @click="emit('confirm', draft)"
      >
        {{ busy ? 'Confirmando…' : 'Confirmo este contrato' }}
      </button>
      <button type="button" class="contract-btn" @click="draft = null">Mudar algo</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  DOPAMINE_CATEGORY_LABELS as LABELS,
  type DopamineCategoryId,
} from '~/composables/useMonitoring';
import type {
  FocusContractsView,
  NewFocusContract,
} from '~/features/monitoring/composables/useFocusContracts';
import { when } from '~/features/monitoring/utils/contractTime';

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
    waitMinutes: waitMinutes.value,
    weeklyExitLimit: weeklyExitLimit.value,
  };
}
</script>

<style scoped src="./FocusContract.css" />
