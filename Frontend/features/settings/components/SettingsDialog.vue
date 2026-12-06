<template>
  <v-dialog
    v-model="dialog"
    max-width="820px"
    content-class="settings-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="onDialogChange"
  >
    <template #activator="{ props: activatorProps }">
      <slot name="activator" :props="activatorProps" :open="openDialog" :is-silenced="isSilenced">
        <v-btn
          icon="mdi-bell"
          variant="text"
          size="small"
          v-bind="activatorProps"
          @click="openDialog"
          class="notification-btn"
        >
          <v-icon v-if="!isSilenced" size="small" class="bell-icon">mdi-bell</v-icon>
          <v-icon v-else size="small" class="bell-icon-muted">mdi-bell-off</v-icon>
        </v-btn>
      </slot>
    </template>

    <div class="settings-scroll">
      <ScrollPanel
        title="Configurações"
        subtitle="avisos, foco, planejamento e jogo"
        @close="dialog = false"
      >
        <section class="cfg-section">
          <h3 class="cfg-heading">Avisos</h3>
          <v-checkbox
            v-model="localSettings.silenceNotifications"
            label="Silenciar notificações"
            hint="Desabilita todos os avisos de hábitos e tarefas"
            persistent-hint
            :color="ACCENT"
            @update:model-value="onSettingsChange"
          />
          <v-checkbox
            v-model="localSettings.soundEnabled"
            label="Habilitar som"
            hint="Toca um som ao receber avisos"
            persistent-hint
            :color="ACCENT"
            :disabled="localSettings.silenceNotifications"
            @update:model-value="onSettingsChange"
          />
          <div class="cfg-field">
            <label class="cfg-label">
              Notificar <strong>{{ localSettings.notificationTimeBeforeDueMinutes }}</strong> minutos
              antes do prazo
            </label>
            <v-slider
              v-model="localSettings.notificationTimeBeforeDueMinutes"
              :min="0"
              :max="1440"
              :step="10"
              :color="ACCENT"
              hide-details
              :disabled="localSettings.silenceNotifications"
              @update:model-value="onSettingsChange"
            />
          </div>
          <p class="cfg-note">
            Notificações do navegador: <strong>{{ permissionLabel }}</strong
            >. Os avisos só aparecem com o app aberto; sem permissão, saem em pergaminho dentro do app.
          </p>
          <button
            v-if="permission === 'default'"
            type="button"
            class="permission-btn cfg-link"
            @click="askPermission"
          >
            Permitir notificações do navegador
          </button>
        </section>

        <section class="cfg-section">
          <h3 class="cfg-heading">Prazos e foco</h3>
          <v-checkbox
            v-model="localSettings.notifyDeadline"
            label="Lembrar dos prazos"
            hint="Avisa com o app aberto, uma vez por tarefa"
            persistent-hint
            :color="ACCENT"
            :disabled="localSettings.silenceNotifications"
          />
          <div
            v-if="localSettings.notifyDeadline && !localSettings.silenceNotifications"
            class="cfg-field"
          >
            <label class="cfg-label">
              Avisar a partir das <strong>{{ localSettings.deadlineReminderHour }}h</strong>
              <span v-if="localSettings.deadlineReminderLeadDays === 1"> da véspera do prazo</span>
              <span v-else> do dia do prazo</span>
            </label>
            <v-slider
              v-model="localSettings.deadlineReminderHour"
              :min="0"
              :max="23"
              :step="1"
              :color="ACCENT"
              hide-details
            />
            <v-checkbox
              :model-value="localSettings.deadlineReminderLeadDays === 1"
              label="Avisar na véspera, não no dia"
              :color="ACCENT"
              hide-details
              @update:model-value="localSettings.deadlineReminderLeadDays = $event ? 1 : 0"
            />
          </div>
          <v-checkbox
            v-model="localSettings.notifyIdle"
            label="Sugerir voltar ao foco quando eu parar"
            hint="Só com uma missão em andamento e sem pomodoro rodando"
            persistent-hint
            :color="ACCENT"
            :disabled="localSettings.silenceNotifications"
          />
          <div v-if="localSettings.notifyIdle && !localSettings.silenceNotifications" class="cfg-field">
            <label class="cfg-label">
              Depois de <strong>{{ localSettings.idleMinutes }}</strong> minutos parado
            </label>
            <v-slider
              v-model="localSettings.idleMinutes"
              :min="5"
              :max="120"
              :step="5"
              :color="ACCENT"
              hide-details
            />
          </div>
        </section>

        <section class="cfg-section">
          <h3 class="cfg-heading">Planejamento</h3>
          <div class="cfg-field">
            <label class="cfg-label">
              Capacidade de trabalho por dia:
              <strong>{{ Math.floor(localSettings.dailyCapacityMinutes / 30) }} pomodoros</strong>
              ({{ localSettings.dailyCapacityMinutes / 60 }} h)
            </label>
            <v-slider
              v-model="localSettings.dailyCapacityMinutes"
              :min="30"
              :max="720"
              :step="30"
              :color="ACCENT"
              hint="Usada no plano do dia para sugerir blocos e achar um dia livre ao replanejar."
              persistent-hint
            />
          </div>
          <v-checkbox
            v-model="localSettings.minimalToday"
            label="Lista Hoje curta"
            hint="Mostra só as 7 mais importantes; o resto fica em “mais N”. Desligada, mostra todas."
            persistent-hint
            :color="ACCENT"
          />
          <div v-for="weight in PLAN_WEIGHTS" :key="weight.key" class="cfg-field">
            <label class="cfg-label">
              {{ weight.label }}: <strong>{{ weightText(localSettings[weight.key]) }}</strong>
            </label>
            <v-slider
              v-model="localSettings[weight.key]"
              :min="0"
              :max="200"
              :step="10"
              :color="ACCENT"
              :hint="weight.hint"
              persistent-hint
            />
          </div>
          <button type="button" class="cfg-link" @click="resetPlanWeights">
            Restaurar pesos do plano
          </button>
          <div class="cfg-field">
            <label class="cfg-label">
              Limite de missões em andamento:
              <strong>{{ localSettings.wipLimit === 0 ? 'sem limite' : localSettings.wipLimit }}</strong>
            </label>
            <v-slider
              v-model="localSettings.wipLimit"
              :min="0"
              :max="10"
              :step="1"
              :color="ACCENT"
              hint="O mural avisa quando você abre mais uma além do limite. Com 0, não avisa."
              persistent-hint
            />
          </div>
          <div class="cfg-field">
            <label class="cfg-label">
              IA no Quick Add:
              <strong>{{
                localSettings.quickAddAiMaxPerDay === 0
                  ? 'desligada'
                  : `até ${localSettings.quickAddAiMaxPerDay} chamadas por dia`
              }}</strong>
            </label>
            <v-slider
              v-model="localSettings.quickAddAiMaxPerDay"
              :min="0"
              :max="100"
              :step="5"
              :color="ACCENT"
              hint="Cada chamada usa créditos do Gemini. Com 0, o Quick Add usa só as regras locais."
              persistent-hint
            />
          </div>
        </section>

        <section class="cfg-section" aria-label="Jogo">
          <h3 class="cfg-heading">Jogo</h3>
          <v-checkbox
            v-model="localSettings.gamificationEnabled"
            label="Gamificação ligada"
            hint="XP, moedas, vida e nível pelo que você faz. Desligada, nada é contado."
            persistent-hint
            :color="ACCENT"
          />
          <v-checkbox
            v-model="localSettings.gamificationPaused"
            label="Pausar o jogo"
            hint="Pausado, nada é ganho nem perdido; tudo o que você tem fica guardado."
            persistent-hint
            :color="ACCENT"
            :disabled="!localSettings.gamificationEnabled"
          />
          <v-checkbox
            v-model="localSettings.gentleMode"
            label="Modo Gentil"
            hint="Nenhuma perda de vida; os ganhos continuam. Para fases difíceis."
            persistent-hint
            :color="ACCENT"
            :disabled="!localSettings.gamificationEnabled"
          />
          <v-checkbox
            v-model="localSettings.penaltiesEnabled"
            label="Penalidades leves"
            hint="A vida cai devagar por dias parados ou tarefas muito atrasadas, só depois do período de graça."
            persistent-hint
            :color="ACCENT"
            :disabled="!localSettings.gamificationEnabled || localSettings.gentleMode"
          />
          <template v-if="penaltiesActive">
            <div class="cfg-field">
              <label class="cfg-label">
                Período de graça: <strong>{{ graceText(localSettings.hpGraceHours) }}</strong>
              </label>
              <v-slider
                v-model="localSettings.hpGraceHours"
                :min="12"
                :max="168"
                :step="12"
                :color="ACCENT"
                hint="Quanto tempo parado (ou com tarefa vencida) antes de perder vida."
                persistent-hint
              />
            </div>
            <div class="cfg-field">
              <label class="cfg-label">
                Vida perdida por dia depois da graça:
                <strong>{{ localSettings.hpLossPerDay }} HP</strong>
              </label>
              <v-slider
                v-model="localSettings.hpLossPerDay"
                :min="1"
                :max="25"
                :step="1"
                :color="ACCENT"
                hint="A vida nunca chega a zero e volta com tarefas concluídas e focos."
                persistent-hint
              />
            </div>
          </template>
          <div class="cfg-field">
            <label class="cfg-label" for="cfg-variable-tier"
              >Recompensas aleatórias (bônus surpresa)</label
            >
            <select
              id="cfg-variable-tier"
              v-model="localSettings.variableRewardsTier"
              class="cfg-select"
              :disabled="!localSettings.gamificationEnabled"
            >
              <option v-for="tier in TIER_OPTIONS" :key="tier.value" :value="tier.value">
                {{ tier.label }}
              </option>
            </select>
            <p class="cfg-note">{{ tierNote(localSettings.variableRewardsTier) }}</p>
          </div>
          <div class="cfg-field">
            <label class="cfg-label">
              Bônus do foco profundo: <strong>{{ bonusText(localSettings.deepFocusBonus) }}</strong>
            </label>
            <v-slider
              v-model="localSettings.deepFocusBonus"
              :min="0"
              :max="200"
              :step="10"
              :color="ACCENT"
              hint="Tarefa com 3 ou mais pomodoros, ou foco completo de 45 min, rende este tanto a mais."
              persistent-hint
            />
          </div>
          <div v-for="weight in REWARD_WEIGHTS" :key="weight.key" class="cfg-field">
            <label class="cfg-label">
              {{ weight.label }}: <strong>{{ weightText(localSettings[weight.key]) }}</strong>
            </label>
            <v-slider
              v-model="localSettings[weight.key]"
              :min="0"
              :max="200"
              :step="10"
              :color="ACCENT"
              :hint="weight.hint"
              persistent-hint
            />
          </div>
          <v-checkbox
            v-model="localSettings.noiseWarnings"
            label="Avisar quando o dia virar ruído"
            hint="Depois de muitas tarefas triviais no mesmo dia, avisa e sugere uma missão profunda."
            persistent-hint
            :color="ACCENT"
            :disabled="!localSettings.gamificationEnabled"
          />
          <button type="button" class="cfg-link" @click="rewardsOpen = true">Minhas recompensas</button>
          <button type="button" class="cfg-link" @click="lootOpen = true">Biblioteca de loot</button>
          <button type="button" class="cfg-link" @click="guideOpen = true">Como o jogo funciona</button>
        </section>

        <template #footer>
          <button type="button" class="cfg-link" @click="dialog = false">Fechar</button>
          <button type="button" class="cfg-save" :disabled="saving" @click="saveSettings">
            {{ saving ? 'Salvando…' : '✦ Salvar ✦' }}
          </button>
        </template>
      </ScrollPanel>
    </div>
    <GameGuideDialog v-model="guideOpen" />
    <RewardsManager v-model="rewardsOpen" />
    <LootLibrary v-model="lootOpen" />
  </v-dialog>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import GameGuideDialog from '~/features/settings/components/GameGuideDialog.vue';
import RewardsManager from '~/features/shop/components/RewardsManager.vue';
import LootLibrary from '~/features/loot/components/LootLibrary.vue';
import { useSettings } from '~/composables/useSettings';
import { notificationSupport, requestNotificationPermission } from '~/composables/ui/browserNotify';

const props = defineProps({
  userId: {
    type: String,
    required: true,
  },
});

const emit = defineEmits(['settings-updated']);

const { settings, fetchSettings, updateSettings } = useSettings();
const permission = ref(notificationSupport());
const permissionLabel = computed(
  () =>
    ({
      granted: 'permitidas',
      denied: 'bloqueadas no navegador',
      default: 'ainda não pedidas',
      unsupported: 'sem suporte',
    })[permission.value],
);
const askPermission = async () => {
  permission.value = await requestNotificationPermission();
};

/** vermelho-selo dos controles, o mesmo dos selos de cera */
const ACCENT = '#8e1408';

const dialog = ref(false);
const saving = ref(false);
const localSettings = reactive({
  silenceNotifications: false,
  soundEnabled: true,
  notificationTimeBeforeDueMinutes: 10,
  quickAddAiMaxPerDay: 30,
  wipLimit: 3,
  dailyCapacityMinutes: 240,
  notifyDeadline: true,
  notifyIdle: false,
  deadlineReminderHour: 9,
  deadlineReminderLeadDays: 0,
  idleMinutes: 30,
  minimalToday: true,
  planWeightDeadline: 100,
  planWeightPriority: 100,
  planWeightWave: 100,
  planWeightDependencies: 100,
  gamificationEnabled: true,
  gamificationPaused: false,
  penaltiesEnabled: true,
  gentleMode: false,
  hpGraceHours: 48,
  hpLossPerDay: 5,
  variableRewardsTier: 'off',
  deepFocusBonus: 50,
  rewardWeightEffort: 100,
  rewardWeightFocus: 100,
  noiseWarnings: false,
});

/** "Minhas recompensas" (cadastro), aberto pela seção Jogo. */
const rewardsOpen = ref(false);
/** Biblioteca de loot (item 17), também pela seção Jogo até ter lugar no saguão (P-06). */
const lootOpen = ref(false);

/** Faixas da sorte (item 18). O texto diz o que cada uma faz: nada de sorteio escondido. */
const TIER_OPTIONS = [
  { value: 'off', label: 'Desligado', note: 'Sem sorteio: cada conclusão rende sempre o mesmo.' },
  { value: 'light', label: 'Leve', note: 'Cerca de 1 em 10 conclusões rende +25%.' },
  { value: 'medium', label: 'Média', note: 'Cerca de 1 em 7 conclusões rende +50%.' },
  { value: 'high', label: 'Alta', note: 'Cerca de 1 em 5 conclusões rende o dobro.' },
];
const tierNote = (value) => TIER_OPTIONS.find((t) => t.value === value)?.note ?? '';
const bonusText = (value) => (value === 0 ? 'desligado' : `+${value}%`);

/** Pesos da recompensa por impacto (item 23): 100% é o padrão. */
const REWARD_WEIGHTS = [
  {
    key: 'rewardWeightEffort',
    label: 'Peso da dificuldade e prioridade',
    hint: 'Quanto a dificuldade e a prioridade de uma tarefa pesam no XP.',
  },
  {
    key: 'rewardWeightFocus',
    label: 'Peso do foco',
    hint: 'Quanto os pomodoros feitos e o tempo em foco pesam no XP.',
  },
];

/** Os controles do HP só aparecem quando a perda pode acontecer. */
const penaltiesActive = computed(
  () => localSettings.gamificationEnabled && localSettings.penaltiesEnabled && !localSettings.gentleMode,
);
/** "48 h (2 dias)". */
const graceText = (hours) =>
  hours % 24 === 0 ? `${hours} h (${hours / 24} ${hours === 24 ? 'dia' : 'dias'})` : `${hours} h`;

/** "Como o jogo funciona", aberto pelo link da seção Jogo. */
const guideOpen = ref(false);

const isSilenced = ref(false);

/** Os pesos do plano do dia: 100% é o padrão; 0 ignora o fator e 200% o dobra. */
const PLAN_WEIGHTS = [
  { key: 'planWeightDeadline', label: 'Peso do prazo', hint: 'Atrasada e vencendo logo sobem mais.' },
  {
    key: 'planWeightPriority',
    label: 'Peso da prioridade',
    hint: 'Prioridade alta e urgente sobem mais.',
  },
  {
    key: 'planWeightWave',
    label: 'Peso da onda atual',
    hint: 'Dar vez ao que é da onda atual do projeto.',
  },
  {
    key: 'planWeightDependencies',
    label: 'Peso das dependências',
    hint: 'Em 0, o plano ignora bloqueios e liberações.',
  },
];
const weightText = (value) => (value === 100 ? 'padrão' : value === 0 ? 'ignorado' : `${value}%`);
const resetPlanWeights = () => {
  for (const { key } of PLAN_WEIGHTS) localSettings[key] = 100;
};

onMounted(async () => {
  await fetchSettings(props.userId);
  if (settings.value) {
    Object.assign(localSettings, settings.value);
    isSilenced.value = settings.value.silenceNotifications;
  }
});

const openDialog = () => {
  dialog.value = true;
};

const onDialogChange = (value) => {
  if (!value) {
    dialog.value = false;
  }
};

const onSettingsChange = () => {
  // Validar dependências
  if (localSettings.silenceNotifications) {
    localSettings.soundEnabled = false;
  }
};

const saveSettings = async () => {
  saving.value = true;
  try {
    const updated = await updateSettings(props.userId, localSettings);
    isSilenced.value = updated.silenceNotifications;
    emit('settings-updated', updated);
    dialog.value = false;
  } catch (error) {
    console.error('Erro ao salvar configurações:', error);
  } finally {
    saving.value = false;
  }
};
</script>

<style>
/* o diálogo é teleportado: o tamanho da folha vem de uma regra sem escopo */
.settings-dialog-content {
  height: min(90vh, 880px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}

@media (max-width: 600px) {
  .settings-dialog-content {
    margin: 8px !important;
    max-width: calc(100vw - 16px) !important;
    height: calc(100dvh - 16px);
  }
}
</style>

<style scoped>
.notification-btn {
  position: relative;
}

.bell-icon {
  color: var(--v-primary-base);
}

.bell-icon-muted {
  color: var(--v-error-base);
}

.settings-scroll {
  height: 100%;
  --ink: #241002;
  --ink-soft: #3f220a;
  font-family: 'IM Fell English', Georgia, serif;
}

.cfg-section {
  margin-bottom: 0.9rem;
}

.cfg-heading {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0 0 0.3rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.7rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.cfg-heading::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, var(--ink-soft), transparent);
}

.cfg-field {
  margin: 0.5rem 0 0.8rem;
}

.cfg-label {
  display: block;
  font-size: 1.4rem;
  color: var(--ink);
}

.cfg-select {
  display: block;
  width: 100%;
  max-width: 22rem;
  min-height: 2.6rem;
  margin-top: 0.3rem;
  padding: 0.3rem 0.6rem;
  border: 1px solid rgba(60, 30, 10, 0.45);
  border-radius: 6px;
  background: rgba(255, 250, 235, 0.85);
  color: var(--ink);
  font-family: 'IM Fell English', Georgia, serif;
  font-size: 1.3rem;
}

.cfg-note {
  margin: 0.4rem 0 0.2rem;
  font-size: 1.25rem;
  font-style: italic;
  color: var(--ink-soft);
}

.cfg-section :deep(.v-label),
.cfg-section :deep(.v-selection-control .v-label) {
  font-family: 'IM Fell English', Georgia, serif;
  font-size: 1.45rem;
  opacity: 1;
  color: var(--ink);
}

.cfg-section :deep(.v-messages__message) {
  font-family: 'IM Fell English', Georgia, serif;
  font-size: 1.2rem;
  font-style: italic;
  color: var(--ink-soft);
}

.cfg-section :deep(.v-slider-track__background) {
  background: rgba(36, 16, 2, 0.35);
}

.cfg-link {
  border: 0;
  background: none;
  font: inherit;
  font-size: 1.4rem;
  color: var(--ink-soft);
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.cfg-link:hover {
  color: #8e1408;
}

/* faixa vermelha de pontas recortadas, como o "Novo projeto" da Lista de Tomos */
.cfg-save {
  padding: 0.6rem 1.8rem;
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 95% 50%, 100% 100%, 0 100%, 5% 50%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.45rem;
  color: #f8e3b4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  cursor: pointer;
}

.cfg-save:hover:not(:disabled) {
  filter: brightness(1.15);
}

.cfg-save:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
