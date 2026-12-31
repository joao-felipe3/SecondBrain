<template>
  <!-- Fase 17, itens 16 e 30: o que chega com o app fechado, e onde -->
  <div class="push-settings">
    <h4>Com o app fechado</h4>
    <v-checkbox
      v-model="settings.pushNotificationsEnabled"
      label="Avisar também com o app fechado"
      hint="Lembretes, prazos e o que você escolher aqui, em cada aparelho ativado. Uma pulseira ou um relógio ligado ao celular mostra os mesmos avisos."
      persistent-hint
      :color="accent"
      :disabled="settings.silenceNotifications"
      @update:model-value="onTogglePush"
    />
    <div v-if="deviceText" class="push-device">
      <p class="push-text" :class="{ 'is-problem': problem }" role="status">{{ deviceText }}</p>
      <button
        v-if="settings.pushNotificationsEnabled"
        type="button"
        class="push-btn"
        :disabled="busy !== null"
        @click="subscribed ? test() : activate()"
      >
        {{ buttonText }}
      </button>
    </div>
    <template v-if="settings.pushNotificationsEnabled">
      <v-checkbox
        v-model="settings.notifySessionEnd"
        label="Fim do foco e da pausa"
        hint="E a hora de parar um pouco, no meio de um foco longo."
        persistent-hint
        :color="accent"
        :disabled="settings.silenceNotifications"
      />
      <label class="push-choice">
        Começo das âncoras da rotina
        <select v-model="settings.notifyAnchors" :disabled="settings.silenceNotifications">
          <option v-for="{ value, label } in ANCHOR_OPTIONS" :key="value" :value="value">
            {{ label }}
          </option>
        </select>
      </label>
      <v-checkbox
        v-model="settings.notifyKitchen"
        label="Lembretes da Cozinha"
        hint="Na véspera: descongelar, separar a marmita e comprar o que falta."
        persistent-hint
        :color="accent"
        :disabled="settings.silenceNotifications"
      />
      <v-checkbox
        v-model="settings.notifyVigil"
        label="Vigília e Guardião"
        :hint="
          settings.monitoringEnabled
            ? 'As regras com hora, o que você adiou, as distrações e a cota do dia.'
            : 'Ligue a Vigília para receber estes avisos.'
        "
        persistent-hint
        :color="accent"
        :disabled="settings.silenceNotifications || !settings.monitoringEnabled"
      />
      <v-checkbox
        v-model="settings.quietHoursUseRoutineSleep"
        label="Silêncio durante o bloco de Sono da Rotina"
        hint="Passa só o que tem a hora que você escolheu: lembretes, âncoras, regras com hora e o relógio do foco."
        persistent-hint
        :color="accent"
        :disabled="settings.silenceNotifications"
      />
      <div v-if="!settings.quietHoursUseRoutineSleep" class="quiet-hours-manual">
        <label class="quiet-field">
          <span>Silêncio início:</span>
          <input
            type="time"
            class="quiet-time-input"
            :value="minutesToHhmm(settings.quietHoursStart)"
            aria-label="Início do horário de silêncio"
            @input="settings.quietHoursStart = hhmmToMinutes(($event.target as HTMLInputElement).value)"
          />
        </label>
        <label class="quiet-field">
          <span>Silêncio fim:</span>
          <input
            type="time"
            class="quiet-time-input"
            :value="minutesToHhmm(settings.quietHoursEnd)"
            aria-label="Fim do horário de silêncio"
            @input="settings.quietHoursEnd = hhmmToMinutes(($event.target as HTMLInputElement).value)"
          />
        </label>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useSettings, type AnchorNotices, type Settings } from '~/composables/useSettings';
import { usePushNotifications } from '~/composables/usePushNotifications';
import { PUSH_HELD, PUSH_PROBLEMS, type PushProblem } from '~/composables/utils/pushText';

/** O rascunho das configurações do diálogo, editado no lugar. */
const settings = defineModel<
  Pick<
    Settings,
    | 'silenceNotifications'
    | 'pushNotificationsEnabled'
    | 'notifySessionEnd'
    | 'notifyAnchors'
    | 'notifyKitchen'
    | 'notifyVigil'
    | 'monitoringEnabled'
    | 'quietHoursUseRoutineSleep'
    | 'quietHoursStart'
    | 'quietHoursEnd'
  >
>('settings', { required: true });
defineProps<{ accent: string }>();

const ANCHOR_OPTIONS: { value: AnchorNotices; label: string }[] = [
  { value: 'off', label: 'Não avisar' },
  { value: 'with-tasks', label: 'Só as que têm tarefa presa' },
  { value: 'all', label: 'Todas' },
];

function minutesToHhmm(min: number): string {
  const safe = ((Math.round(Number(min) || 0) % 1440) + 1440) % 1440;
  const h = String(Math.floor(safe / 60)).padStart(2, '0');
  const m = String(safe % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function hhmmToMinutes(val: string): number {
  const [h = 0, m = 0] = val.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

const { subscribed, enablePushNotifications, disablePushNotifications, checkThisDevice, sendPushTest } =
  usePushNotifications();

const { settings: saved } = useSettings();
/** O teste sai mesmo assim; os outros avisos só saem com a opção salva. */
const saveHint = computed(() =>
  saved.value && !saved.value.pushNotificationsEnabled ? ' Toque em Salvar para os avisos valerem.' : '',
);

const problem = ref<PushProblem | null>(null);
/** O resultado do último teste que saiu. */
const testText = ref('');
const busy = ref<'activating' | 'testing' | null>(null);
const checked = ref(false);

const deviceText = computed(() => {
  if (busy.value === 'activating') return 'Ativando os avisos neste aparelho...';
  if (busy.value === 'testing') return 'Teste enviado. Esperando chegar...';
  if (problem.value) return PUSH_PROBLEMS[problem.value];
  if (!settings.value.pushNotificationsEnabled || !checked.value) return '';
  if (testText.value) return testText.value + saveHint.value;
  return subscribed.value
    ? `Este aparelho recebe os avisos.${saveHint.value}`
    : 'Este aparelho ainda não recebe os avisos. Cada aparelho é ativado uma vez.';
});
const buttonText = computed(() => {
  if (subscribed.value) return 'Enviar teste';
  return problem.value ? 'Tentar de novo' : 'Ativar neste aparelho';
});

onMounted(async () => {
  const found = await checkThisDevice();
  // com a opção desligada, um bloqueio do navegador ainda não é problema de ninguém
  if (settings.value.pushNotificationsEnabled) problem.value = found;
  checked.value = true;
});

async function activate(): Promise<boolean> {
  busy.value = 'activating';
  problem.value = null;
  testText.value = '';
  const { ok, reason } = await enablePushNotifications();
  problem.value = ok ? null : (reason ?? 'unsupported');
  busy.value = null;
  return ok;
}

async function test() {
  busy.value = 'testing';
  problem.value = null;
  const result = await sendPushTest();
  busy.value = null;
  if ('problem' in result) {
    problem.value = result.problem;
    return;
  }
  const arrived = result.arrived
    ? 'O teste chegou. Se nada apareceu na tela, o sistema está escondendo as notificações do navegador (modo foco ou não perturbe).'
    : 'O teste foi enviado, mas não chegou ainda. Confira se as notificações do navegador estão ligadas no sistema.';
  testText.value = result.held ? `${arrived} ${PUSH_HELD[result.held]}` : arrived;
}

async function onTogglePush(enabled: boolean | null) {
  if (enabled) {
    // sem conseguir ativar, a opção não fica marcada prometendo avisos que não chegam
    if (!(await activate())) settings.value.pushNotificationsEnabled = false;
    return;
  }
  problem.value = null;
  testText.value = '';
  // sem servidor, a inscrição já saiu do navegador, e a do banco cai na próxima tentativa de envio
  await disablePushNotifications().catch(() => undefined);
}
</script>

<style scoped>
.push-settings {
  margin: 1.5rem 0;
}
h4 {
  margin: 0 0 0.4rem;
  font-size: 1.05rem;
}
.push-choice {
  display: block;
  margin: 0.6rem 0 0.9rem;
}
.push-choice select {
  display: block;
  width: 100%;
  max-width: 22rem;
  min-height: 2.75rem;
  margin-top: 0.35rem;
  padding: 0.3rem 0.6rem;
  border: 1px solid rgba(212, 165, 55, 0.35);
  border-radius: 6px;
  background: hsl(24, 30%, 12%);
  color: var(--ink);
  font: inherit;
  /* o Vuetify tira a setinha, e o campo pareceria de texto */
  appearance: auto;
}
.push-device {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin: 8px 0 16px;
  font-size: 0.82rem;
}
.push-text {
  flex: 1 1 280px;
  margin: 0;
  color: var(--ink-soft, inherit);
  line-height: 1.4;
}
.push-text.is-problem {
  color: #f0b48a;
}
.push-btn {
  min-height: 36px;
  padding: 4px 14px;
  border: 1px solid var(--line, rgba(212, 165, 55, 0.4));
  border-radius: 6px;
  color: var(--ink, inherit);
}
.push-btn:hover:not(:disabled) {
  border-color: var(--accent, #d4a537);
}
.push-btn:disabled {
  opacity: 0.55;
}
@media (max-width: 700px) {
  .push-btn {
    min-height: 44px;
  }
}
.quiet-hours-manual {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin: 6px 0 8px 28px;
  font-size: 0.82rem;
}
.quiet-field {
  display: flex;
  align-items: center;
  gap: 6px;
}
.quiet-time-input {
  padding: 3px 6px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: rgba(255, 255, 255, 0.08);
  color: inherit;
  color-scheme: dark;
}
</style>
