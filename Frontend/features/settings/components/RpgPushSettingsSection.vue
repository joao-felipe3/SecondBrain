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
  </div>
</template>

<script setup lang="ts">
import { usePushNotifications } from '~/composables/usePushNotifications';

const rogueliteEnabled = defineModel<boolean>('rogueliteEnabled', { default: false });
const pushNotificationsEnabled = defineModel<boolean>('pushNotificationsEnabled', { default: false });
const quietHoursUseRoutineSleep = defineModel<boolean>('quietHoursUseRoutineSleep', { default: true });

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
