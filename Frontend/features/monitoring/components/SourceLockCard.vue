<template>
  <!-- Trava das fontes (extensão da Fase 6): desligada até a pessoa ligar, sempre com prazo e com emergência. -->
  <section v-if="lock" class="contract-card lock-card" aria-label="Trava das fontes">
    <strong>Trava das fontes</strong>

    <template v-if="on">
      <p class="contract-hint" role="status">{{ status }}</p>
      <p v-if="gap" class="contract-hint" role="status">{{ gap }}</p>
      <p v-if="lock.pending" class="contract-hint">{{ pendingText }}</p>

      <div v-if="lock.canRest" class="contract-form" role="status">
        <p class="contract-hint">Hoje está pesado. Quer deixar as fontes abertas até amanhã?</p>
        <button type="button" class="contract-btn is-main" :disabled="busy" @click="rest()">
          Abrir mão hoje
        </button>
      </div>

      <label class="lock-row">
        <input
          type="checkbox"
          :checked="lock.includeOffDays"
          :disabled="busy"
          @change="update({ includeOffDays: ($event.target as HTMLInputElement).checked })"
        />
        Trancar também nos dias sem trabalho nem aula
      </label>
      <label class="lock-row">
        Limite de passes por dia, em minutos
        <input
          type="number"
          min="5"
          max="480"
          step="5"
          :value="lock.dailyLimitMinutes"
          :disabled="busy"
          @change="onLimit(Number(($event.target as HTMLInputElement).value))"
        />
      </label>
      <button
        type="button"
        class="contract-btn"
        :disabled="busy"
        @click="turnsOff ? turnOn() : update({ enabled: false })"
      >
        {{ turnsOff ? 'Manter a trava ligada' : 'Desligar a partir de amanhã' }}
      </button>

      <form v-if="lock.current" class="contract-emergency" @submit.prevent="onEmergency">
        <label>
          <span>Emergência abre tudo até o fim do dia. Motivo, se quiser contar:</span>
          <input v-model="reason" type="text" maxlength="200" />
        </label>
        <button type="submit" class="contract-btn is-emergency" :disabled="busy">
          Emergência: abrir as fontes agora
        </button>
      </form>
    </template>

    <template v-else>
      <p v-if="lock.expired" class="contract-hint" role="status">
        Os 30 dias acabaram e a trava desligou. Quer renovar?
      </p>
      <p v-else class="contract-hint">
        As fontes das suas recompensas ficam fechadas durante o dia, e resgatar na Taverna abre por um
        tempo contado.
      </p>
      <p v-if="!lock.sources.length" class="contract-hint">
        Para começar, cadastre na Taverna uma recompensa que abra um site ou app.
      </p>
      <button v-else-if="!asking" type="button" class="contract-btn is-main" @click="asking = true">
        {{ lock.expired ? 'Renovar' : 'Ligar a trava' }}
      </button>
      <div v-else class="contract-form" role="group" aria-label="Confirmar a trava">
        <ul class="lock-summary">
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
        <div class="contract-actions">
          <button type="button" class="contract-btn is-main" :disabled="busy" @click="turnOn()">
            Entendi, ligar
          </button>
          <button type="button" class="contract-btn" @click="asking = false">Agora não</button>
        </div>
      </div>
    </template>
    <p v-if="error" class="contract-problem" role="alert">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useLockClock } from '~/composables/useLockClock';
import { useSourceLock } from '~/composables/useSourceLock';
import { guardianGap, shortDay, sourcesText } from '~/composables/utils/lockSources';

const { lock, busy, error, update, emergency, rest } = useSourceLock();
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

<style scoped src="./FocusContract.css" />
<style scoped>
.lock-card {
  color: #35190a;
  font-size: 12px;
}

.lock-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.lock-row input[type='number'] {
  width: 5rem;
  padding: 5px 8px;
  background: rgba(255, 252, 242, 0.85);
  border: 1px solid rgba(106, 69, 32, 0.45);
  border-radius: 6px;
  color: #35190a;
}

.lock-summary {
  display: grid;
  gap: 4px;
  margin: 0;
  padding-left: 1.1rem;
  line-height: 1.45;
}
</style>
