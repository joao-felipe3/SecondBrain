<template>
  <!-- Fase 14: modos do dia, XP de descanso e interações entre vitais -->
  <div class="vitals-settings">
    <v-checkbox
      v-model="settings.dayModesEnabled"
      label="Modos do dia (Berserk e Survival)"
      hint="Compara a Energia da manhã com a sua média: o Survival reduz a capacidade para 60%; o Berserk oferece 120%."
      persistent-hint
      :color="accent"
      :disabled="!settings.gamificationEnabled"
    />
    <template v-if="settings.dayModesEnabled">
      <div v-for="s in SLIDERS" :key="s.key" class="cfg-slider">
        <label class="cfg-slider-label" :for="`cfg-${s.key}`">
          {{ s.label }}: <strong>{{ settings[s.key] }}</strong>
        </label>
        <v-slider
          :id="`cfg-${s.key}`"
          v-model="settings[s.key]"
          :min="s.min"
          :max="s.max"
          :step="5"
          :color="accent"
          :disabled="!settings.gamificationEnabled"
        />
      </div>
    </template>
    <v-checkbox
      v-model="settings.restedXpEnabled"
      label="XP de descanso"
      hint="Dormir bem rende +50% de XP no dia. Dormir mal não tira nada."
      persistent-hint
      :color="accent"
      :disabled="!settings.gamificationEnabled"
    />
    <v-checkbox
      v-model="settings.vitalInteractionsEnabled"
      label="Vitais influenciam uns aos outros"
      hint="Durabilidade alta soma 10 à Energia do check-in; Sanidade crítica faz as missões devolverem menos vida."
      persistent-hint
      :color="accent"
      :disabled="!settings.gamificationEnabled"
    />
    <v-checkbox
      v-model="settings.vitalAlertsEnabled"
      label="Avisos leves de vital crítico"
      hint="Um aviso por dia para Vida, Energia e Sanidade, com uma sugestão. No Modo Gentil, a Vida não avisa."
      persistent-hint
      :color="accent"
      :disabled="!settings.gamificationEnabled"
    />
    <v-checkbox
      v-model="settings.rpePromptEnabled"
      label="Perguntar o esforço ao concluir e a qualidade da sessão"
      hint="Esforço: missões de 25 min ou mais, até 5 vezes por dia, com o jogo ligado. Qualidade: sessões de 25 min ou mais, uma nota de 1 a 5 para o diário. Responder é opcional."
      persistent-hint
      :color="accent"
    />
    <v-checkbox
      v-model="settings.debriefEnabled"
      label="Conversa curta no “Encerrar o dia”"
      hint="No máximo uma por dia, só quando uma tarefa levou o dobro ou a metade do plano, ou foi adiada 3 vezes. São até 3 perguntas com opções prontas, e pular não custa nada."
      persistent-hint
      :color="accent"
    />
    <div class="cfg-slider">
      <label class="cfg-slider-label" for="cfg-longFocusMinutes">
        Foco sem pausa pesa na Sanidade depois de: <strong>{{ settings.longFocusMinutes }} min</strong>
      </label>
      <v-slider
        id="cfg-longFocusMinutes"
        v-model="settings.longFocusMinutes"
        :min="60"
        :max="180"
        :step="15"
        :color="accent"
        :disabled="!settings.gamificationEnabled"
      />
    </div>
    <v-checkbox
      v-model="settings.ultradianBreakEnabled"
      label="Sugerir uma pausa no foco longo"
      hint="Um aviso discreto no app, inclusive no Bloco Maker, e também com ele fechado, se você ligou os avisos do foco. Adiar ou deixar passar não custa nada."
      persistent-hint
      :color="accent"
      :disabled="!settings.gamificationEnabled"
    />
    <template v-if="settings.ultradianBreakEnabled">
      <v-checkbox
        v-model="learnsRhythm"
        label="Aprender o meu ritmo"
        :hint="rhythmHint"
        persistent-hint
        :color="accent"
        :disabled="!settings.gamificationEnabled"
      />
      <div v-if="!learnsRhythm" class="cfg-slider">
        <label class="cfg-slider-label" for="cfg-ultradianBreakMinutes">
          Sugerir a pausa depois de: <strong>{{ settings.ultradianBreakMinutes }} min</strong>
        </label>
        <v-slider
          id="cfg-ultradianBreakMinutes"
          v-model="settings.ultradianBreakMinutes"
          :min="60"
          :max="90"
          :step="5"
          :color="accent"
          :disabled="!settings.gamificationEnabled"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRecovery } from '~/composables/useRecovery';
import { rhythmText } from '~/composables/utils/recovery';

interface VitalsSettings {
  gamificationEnabled: boolean;
  dayModesEnabled: boolean;
  dayBerserkMargin: number;
  daySurvivalMargin: number;
  daySurvivalFloor: number;
  restedXpEnabled: boolean;
  vitalInteractionsEnabled: boolean;
  longFocusMinutes: number;
  vitalAlertsEnabled: boolean;
  rpePromptEnabled: boolean;
  debriefEnabled: boolean;
  ultradianBreakEnabled: boolean;
  ultradianBreakMinutes: number;
}

/** O rascunho das configurações do diálogo, editado no lugar. */
const settings = defineModel<VitalsSettings>('settings', { required: true });
defineProps<{ accent: string }>();

const { view } = useRecovery();
/** 0 no servidor quer dizer "use o ritmo aprendido". */
const learnsRhythm = computed({
  get: () => !settings.value.ultradianBreakMinutes,
  set: (learns: boolean) => {
    settings.value.ultradianBreakMinutes = learns ? 0 : (view.value?.rhythm.minutes ?? 80);
  },
});
const rhythmHint = computed(() =>
  view.value && learnsRhythm.value && view.value.rhythm.source !== 'fixed'
    ? rhythmText(view.value.rhythm)
    : 'O app observa as suas sequências longas de foco e ajusta o aviso, sempre entre 60 e 90 min.',
);

const SLIDERS = [
  { key: 'dayBerserkMargin', label: 'Berserk: pontos acima da média', min: 5, max: 40 },
  { key: 'daySurvivalMargin', label: 'Survival: pontos abaixo da média', min: 5, max: 40 },
  { key: 'daySurvivalFloor', label: 'Survival sempre que a Energia for menor que', min: 0, max: 60 },
] as const;
</script>
