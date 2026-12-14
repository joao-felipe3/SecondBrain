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
    <v-checkbox
      v-if="pushNotificationsEnabled"
      v-model="quietHoursUseRoutineSleep"
      label="Respeitar bloco de Sono da Rotina (Quiet Hours)"
      hint="Suprime alertas Web Push durante o seu horário de sono cadastrado na Rotina."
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
import { usePushNotifications } from '~/composables/usePushNotifications';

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

const { enablePushNotifications, disablePushNotifications } = usePushNotifications();

async function onTogglePush(enabled: boolean | null) {
  if (enabled) {
    await enablePushNotifications();
  } else {
    await disablePushNotifications();
  }
}
</script>

<style scoped>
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
