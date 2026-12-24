<template>
  <div class="rpg-push-settings mt-3">
    <v-checkbox
      v-model="rogueliteEnabled"
      label="Modo Roguelite (Recuo ao Acampamento)"
      hint="Quando HP ou Sanidade zerarem, restaura 70% e regenera +25% do Boss mantendo Nível, XP, Loot e Skill Tree."
      persistent-hint
      :color="accent"
      :disabled="!gamificationEnabled || gentleMode"
    />
    <v-checkbox
      v-model="pushNotificationsEnabled"
      label="Notificações Web Push (app fechado)"
      hint="Receba alertas de ameaça (< 24h) e lembretes mesmo com o navegador minimizado."
      persistent-hint
      :color="accent"
      @update:model-value="onTogglePush"
    />
    <div v-if="deviceText" class="push-device">
      <p class="push-text" :class="{ 'is-problem': problem }" role="status">{{ deviceText }}</p>
      <button
        v-if="pushNotificationsEnabled"
        type="button"
        class="push-btn"
        :disabled="busy !== null"
        @click="subscribed ? test() : activate()"
      >
        {{ buttonText }}
      </button>
    </div>
    <v-checkbox
      v-if="pushNotificationsEnabled"
      v-model="quietHoursUseRoutineSleep"
      label="Respeitar bloco de Sono da Rotina (Quiet Hours)"
      hint="Suprime alertas Web Push durante o seu horário de sono cadastrado na Rotina. O lembrete que você marca para uma hora toca mesmo assim."
      persistent-hint
      :color="accent"
    />
    <div v-if="pushNotificationsEnabled && !quietHoursUseRoutineSleep" class="quiet-hours-manual">
      <label class="quiet-field">
        <span>Silêncio início:</span>
        <input
          type="time"
          class="quiet-time-input"
          :value="minutesToHhmm(quietHoursStart)"
          aria-label="Início do horário de silêncio"
          @input="quietHoursStart = hhmmToMinutes(($event.target as HTMLInputElement).value)"
        />
      </label>
      <label class="quiet-field">
        <span>Silêncio fim:</span>
        <input
          type="time"
          class="quiet-time-input"
          :value="minutesToHhmm(quietHoursEnd)"
          aria-label="Fim do horário de silêncio"
          @input="quietHoursEnd = hhmmToMinutes(($event.target as HTMLInputElement).value)"
        />
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useSettings } from '~/composables/useSettings';
import { usePushNotifications } from '~/composables/usePushNotifications';
import { PUSH_HELD, PUSH_PROBLEMS, type PushProblem } from '~/composables/utils/pushText';

const rogueliteEnabled = defineModel<boolean>('rogueliteEnabled', { default: false });
const pushNotificationsEnabled = defineModel<boolean>('pushNotificationsEnabled', { default: false });
const quietHoursUseRoutineSleep = defineModel<boolean>('quietHoursUseRoutineSleep', { default: true });
const quietHoursStart = defineModel<number>('quietHoursStart', { default: 1320 });
const quietHoursEnd = defineModel<number>('quietHoursEnd', { default: 420 });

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

defineProps<{
  gamificationEnabled: boolean;
  gentleMode: boolean;
  accent: string;
}>();

const { subscribed, enablePushNotifications, disablePushNotifications, checkThisDevice, sendPushTest } =
  usePushNotifications();

const { settings } = useSettings();
/** O teste sai mesmo assim; os outros avisos só saem com a opção salva. */
const saveHint = computed(() =>
  settings.value && !settings.value.pushNotificationsEnabled
    ? ' Toque em Salvar para os avisos valerem.'
    : '',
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
  if (!pushNotificationsEnabled.value || !checked.value) return '';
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
  if (pushNotificationsEnabled.value) problem.value = found;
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
    if (!(await activate())) pushNotificationsEnabled.value = false;
    return;
  }
  problem.value = null;
  testText.value = '';
  // sem servidor, a inscrição já saiu do navegador, e a do banco cai na próxima tentativa de envio
  await disablePushNotifications().catch(() => undefined);
}
</script>

<style scoped>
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
}
</style>
