<!-- Trava das fontes (extensão da Fase 6): desligada até a pessoa ligar, sempre com prazo e com emergência. -->
<template>
  <div v-if="lock" class="lock">
    <template v-if="on">
      <p class="lead" role="status">{{ status }}</p>
      <p v-if="gap" class="callout" role="status">{{ gap }}</p>
      <p v-if="lock.sources.length" class="note">
        Fecha {{ sourcesText(lock.sources) }}. A lista vem das recompensas da Taverna.
      </p>
      <p v-if="lock.pending" class="note">{{ pendingText }}</p>

      <div v-if="lock.canRest" class="callout" role="status">
        <p>Hoje está pesado. Quer deixar as fontes abertas até amanhã?</p>
        <button type="button" class="btn" :disabled="busy" @click="rest()">Abrir mão hoje</button>
      </div>

      <label class="check">
        <input
          type="checkbox"
          :checked="lock.includeOffDays"
          :disabled="busy"
          @change="update({ includeOffDays: ($event.target as HTMLInputElement).checked })"
        />
        Trancar também nos dias sem trabalho nem aula
      </label>
      <label class="line limit">
        Limite de passes por dia
        <input
          class="field"
          type="number"
          min="5"
          max="480"
          step="5"
          :value="lock.dailyLimitMinutes"
          :disabled="busy"
          @change="onLimit(Number(($event.target as HTMLInputElement).value))"
        />
        minutos
      </label>
      <button
        type="button"
        class="btn"
        :disabled="busy"
        @click="turnsOff ? turnOn() : update({ enabled: false })"
      >
        {{ turnsOff ? 'Manter a trava ligada' : 'Desligar a partir de amanhã' }}
      </button>

      <form v-if="lock.current" class="block emergency" @submit.prevent="onEmergency">
        <p class="note">Emergência abre tudo até o fim do dia. Contar o motivo é opcional.</p>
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
            Emergência: abrir as fontes agora
          </button>
        </div>
      </form>
    </template>

    <template v-else>
      <p v-if="lock.expired" class="callout" role="status">
        Os 30 dias acabaram e a trava desligou. Quer renovar?
      </p>
      <p v-else class="lead">
        As fontes das suas recompensas ficam fechadas durante o dia, e resgatar na Taverna abre por um
        tempo contado.
      </p>
      <p v-if="!lock.sources.length" class="note">
        Para começar, cadastre na Taverna uma recompensa que abra um site ou app.
      </p>
      <button v-else-if="!asking" type="button" class="btn" @click="asking = true">
        {{ lock.expired ? 'Renovar' : 'Ligar a trava' }}
      </button>
      <div v-else class="block" role="group" aria-label="Confirmar a trava">
        <ul class="summary">
          <li>
            Fecha <b>{{ sourcesText(lock.sources) }}</b
            >, da hora de acordar da sua rotina até você encerrar o dia.
          </li>
          <li>
            Não há "deixar passar". Abre com um passe, com os 10 min grátis do dia ou na emergência.
          </li>
          <li>Desligar ou afrouxar só vale no dia seguinte.</li>
          <li>Vale por 30 dias e depois pergunta se continua.</li>
        </ul>
        <div class="line">
          <button type="button" class="btn" :disabled="busy" @click="turnOn()">Entendi, ligar</button>
          <button type="button" class="btn is-quiet" @click="asking = false">Agora não</button>
        </div>
      </div>
    </template>
    <p v-if="error" class="problem" role="alert">{{ error }}</p>
  </div>
  <p v-else class="note" role="status">
    {{ failed ? 'Não consegui ler a trava agora.' : 'Carregando a trava…' }}
  </p>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useLockClock } from '~/composables/useLockClock';
import { useSourceLock } from '~/composables/useSourceLock';
import { guardianGap, shortDay, sourcesText } from '~/composables/utils/lockSources';

const { lock, failed, busy, error, update, emergency, rest } = useSourceLock();
useLockClock();

const asking = ref(false);
const reason = ref('');

const on = computed(() => lock.value?.enabled === true && !lock.value.expired);
const turnsOff = computed(() => lock.value?.pending?.enabled === false);
const gap = computed(() => (lock.value ? guardianGap(lock.value.guardian) : null));
const hour = (ms: number) =>
  new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const status = computed(() => {
  const view = lock.value;
  if (!view) return '';
  const until = view.expiresAt
    ? ` A trava vale até ${new Date(view.expiresAt).toLocaleDateString('pt-BR')}.`
    : '';
  if (view.current)
    return `Fontes fechadas até ${hour(view.current.endsAt)}, ou até você encerrar o dia.${until}`;
  if (view.released) return `Fontes abertas pelo resto do dia.${until}`;
  return `Fontes abertas agora.${until}`;
});

const pendingText = computed(() => {
  const pending = lock.value?.pending;
  if (!pending) return '';
  const changes = [
    pending.enabled === false && 'a trava desliga',
    pending.includeOffDays === false && 'os dias livres deixam de ser trancados',
    pending.dailyLimitMinutes && `o limite passa a ${pending.dailyLimitMinutes} min`,
  ].filter(Boolean);
  return `Em ${shortDay(pending.fromDay)}: ${changes.join(', ')}.`;
});

async function turnOn() {
  if (await update({ enabled: true, confirmed: true })) asking.value = false;
}

function onLimit(minutes: number) {
  if (Number.isInteger(minutes) && minutes >= 5 && minutes <= 480) {
    void update({ dailyLimitMinutes: minutes });
  }
}

async function onEmergency() {
  if (await emergency(reason.value)) reason.value = '';
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.lock > * + * {
  margin-top: 0.7rem;
}

.limit {
  font-size: 0.9rem;
}

.limit .field {
  width: 4.5rem;
}

.summary {
  display: grid;
  gap: 0.35rem;
  margin: 0;
  padding-left: 1.1rem;
  font-size: 0.9rem;
  line-height: 1.45;
}

.emergency {
  break-inside: avoid;
}
</style>
