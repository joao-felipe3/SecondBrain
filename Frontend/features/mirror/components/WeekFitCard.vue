<template>
  <section v-if="done || weekFit?.proposals.length || note" class="block" aria-label="Ajustar a semana">
    <h4>Ajustar a semana</h4>
    <p v-if="done" role="status">
      {{ doneText(done.proposal, today) }}
      <button type="button" class="link" :disabled="busy" @click="send('undo', done.proposal)">
        Desfazer
      </button>
    </p>
    <template v-if="weekFit?.proposals.length">
      <p class="hint">
        O que vence nos próximos dias não cabe no tempo livre. Nada muda sem você aceitar.
      </p>
      <ul>
        <li v-for="item in weekFit.proposals" :key="item.key" class="card">
          <strong>{{ proposalTitle(item, today) }}</strong>
          <span class="hint">{{ proposalReason(item, today) }}</span>
          <div class="actions">
            <button type="button" class="btn" :disabled="busy" @click="send('accept', item)">
              Aceitar
            </button>
            <button type="button" class="link" :disabled="busy" @click="send('ignore', item)">
              Ignorar
            </button>
          </div>
        </li>
      </ul>
      <p class="hint">{{ leftOutText(weekFit) }} <WhyLink id="week-adjust" /></p>
    </template>
    <p v-if="note" class="hint" role="status">{{ note }}</p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useWeekFit, type WeekProposal } from '~/composables/useWeekFit';
import { todayKey } from '~/composables/utils/dayKeys';
import { doneText, leftOutText, proposalReason, proposalTitle } from '~/features/mirror/utils/weekFit';

const { weekFit, done, load, answer } = useWeekFit();
const today = todayKey();
const busy = ref(false);
const note = ref('');

async function send(choice: 'accept' | 'ignore' | 'undo', item: WeekProposal) {
  if (busy.value) return;
  busy.value = true;
  const result = await answer(choice, item);
  busy.value = false;
  note.value =
    result === 'changed'
      ? 'Algo mudou enquanto isso, e a conta foi refeita.'
      : result === 'failed'
        ? 'Não foi possível guardar agora.'
        : '';
}

onMounted(() => void load());
</script>

<style scoped src="./mirrorPanel.css"></style>
