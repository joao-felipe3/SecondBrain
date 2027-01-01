<template>
  <v-dialog
    v-model="dialog"
    max-width="900px"
    :z-index="global ? OVERLAY_Z : undefined"
    content-class="settings-dialog-content"
    scrim="rgba(0, 0, 0, 0.62)"
    @update:model-value="onDialogChange"
  >
    <template v-if="!global" #activator="{ props: activatorProps }">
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

    <div class="cfg-panel" role="dialog" aria-label="Configurações">
      <header class="cfg-header">
        <h2 class="cfg-title">Configurações</h2>
        <button
          type="button"
          class="cfg-close"
          aria-label="Fechar as configurações"
          @click="dialog = false"
        >
          ✕
        </button>
      </header>

      <div class="cfg-body">
        <nav class="cfg-nav" role="tablist" aria-orientation="vertical" aria-label="Categorias">
          <button
            v-for="item in SECTIONS"
            :id="`cfg-tab-${item.id}`"
            :key="item.id"
            type="button"
            role="tab"
            class="cfg-tab"
            :class="{ 'is-active': section === item.id }"
            :aria-selected="section === item.id"
            :aria-controls="`cfg-panel-${item.id}`"
            @click="section = item.id"
          >
            <span class="cfg-tab-icon" aria-hidden="true">{{ item.icon }}</span>
            <span>{{ item.label }}</span>
          </button>
        </nav>

        <div class="cfg-content">
          <section
            v-show="section === 'avisos'"
            id="cfg-panel-avisos"
            class="cfg-section"
            role="tabpanel"
            aria-labelledby="cfg-tab-avisos"
          >
            <h3 class="cfg-heading">Avisos</h3>
            <v-checkbox
              v-model="localSettings.silenceNotifications"
              label="Silenciar notificações"
              hint="Desliga todos os avisos, no app e com ele fechado"
              persistent-hint
              :color="ACCENT"
              @update:model-value="onSettingsChange"
            />
            <v-checkbox
              v-model="localSettings.soundEnabled"
              label="Sinos do foco e da pausa"
              hint="Tocam quando o relógio termina. O botão 🔊 das salas silencia todos os sons, inclusive estes"
              persistent-hint
              :color="ACCENT"
              :disabled="localSettings.silenceNotifications"
              @update:model-value="onSettingsChange"
            />
            <v-checkbox
              v-model="localSettings.privateMode"
              label="Modo privado"
              hint="Avisos e telas do Guardião sem o nome das missões nem o texto das suas regras"
              persistent-hint
              :color="ACCENT"
            />
            <p v-if="!inApp" class="cfg-note">
              Notificações do navegador: <strong>{{ permissionLabel }}</strong>. Com o app aberto e sem
              permissão, os avisos saem em pergaminho.
            </p>
            <button
              v-if="!inApp && permission === 'default'"
              type="button"
              class="permission-btn cfg-link"
              @click="askPermission"
            >
              Permitir notificações do navegador
            </button>
            <PushSettingsSection v-model:settings="localSettings" :accent="ACCENT" />
            <button type="button" class="cfg-link" @click="openWhy()">
              Ver por que o app sugere cada coisa e o que ele mudou
            </button>
            <InstallAppSettings />
          </section>

          <section
            v-show="section === 'prazos'"
            id="cfg-panel-prazos"
            class="cfg-section"
            role="tabpanel"
            aria-labelledby="cfg-tab-prazos"
          >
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
              v-model="localSettings.notifyShutdown"
              label="Lembrar de encerrar o dia"
              hint="Avisa uma vez por dia. Com o app fechado, só nos aparelhos ativados na seção Avisos. Ignorar não tem punição"
              persistent-hint
              :color="ACCENT"
              :disabled="localSettings.silenceNotifications"
            />
            <div
              v-if="localSettings.notifyShutdown && !localSettings.silenceNotifications"
              class="cfg-field"
            >
              <label class="cfg-label">
                Avisar às <strong>{{ localSettings.shutdownHour }}h</strong>
              </label>
              <v-slider
                v-model="localSettings.shutdownHour"
                :min="0"
                :max="23"
                :step="1"
                :color="ACCENT"
                hide-details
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
            <div
              v-if="localSettings.notifyIdle && !localSettings.silenceNotifications"
              class="cfg-field"
            >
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

          <section
            v-show="section === 'planejamento'"
            id="cfg-panel-planejamento"
            class="cfg-section"
            role="tabpanel"
            aria-labelledby="cfg-tab-planejamento"
          >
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
                <strong>{{
                  localSettings.wipLimit === 0 ? 'sem limite' : localSettings.wipLimit
                }}</strong>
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
            <v-checkbox
              v-model="localSettings.dayPlanAiEnabled"
              label="Explicar o plano do dia com IA"
              hint="Mostra o botão “Explicar com IA” no Plano. A IA roda quando você clica, até 10 vezes por dia, e uma vez de madrugada, para escrever o motivo dos focos sugeridos."
              persistent-hint
              :color="ACCENT"
            />
            <LifeAreasSettings :active="dialog && section === 'planejamento'" />
            <AbsenceSettings :active="dialog && section === 'planejamento'" />
          </section>

          <section
            v-show="section === 'jogo'"
            id="cfg-panel-jogo"
            class="cfg-section"
            role="tabpanel"
            aria-labelledby="cfg-tab-jogo"
          >
            <h3 class="cfg-heading">Jogo</h3>
            <v-checkbox
              v-model="localSettings.gamificationEnabled"
              label="Gamificação ligada"
              hint="XP, moedas, vida e nível pelo que você faz. Desligada, nada é contado, a Taverna sai da navegação e fica só o seu trabalho."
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
                  Vida perdida em cada perda:
                  <strong>{{ localSettings.hpLossPerDay }} HP</strong>
                </label>
                <v-slider
                  v-model="localSettings.hpLossPerDay"
                  :min="1"
                  :max="25"
                  :step="1"
                  :color="ACCENT"
                  hint="Um dia parado perde uma vez; uma tarefa vencida, uma vez só, e não todo dia. A vida nunca chega a zero e volta com tarefas concluídas e focos."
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
            <v-checkbox
              v-model="localSettings.lootDropsEnabled"
              label="Butim das missões difíceis"
              hint="Prêmio sorteado (item do herói ou XP) ao concluir tarefa difícil ou de prevenção de risco. Desligado, fica só o XP e as moedas de sempre."
              persistent-hint
              :color="ACCENT"
              :disabled="!localSettings.gamificationEnabled"
            />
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
            <DurabilitySettingsSection
              v-model:durability-enabled="localSettings.durabilityEnabled"
              v-model:deep-mission-min-difficulty="localSettings.deepMissionMinDifficulty"
              v-model:deep-mission-min-pomodoros="localSettings.deepMissionMinPomodoros"
              :gamification-enabled="localSettings.gamificationEnabled"
              :accent="ACCENT"
            />
            <VitalsSettingsSection v-model:settings="localSettings" :accent="ACCENT" />
            <v-checkbox
              v-model="localSettings.rogueliteEnabled"
              label="Modo Roguelite (Recuo ao Acampamento)"
              hint="Quando HP ou Sanidade zerarem, restaura 70% e regenera +25% do Boss mantendo Nível, XP, Loot e Skill Tree."
              persistent-hint
              :color="ACCENT"
              :disabled="!localSettings.gamificationEnabled || localSettings.gentleMode"
            />
            <PartnerCharacterSettings :active="dialog && section === 'jogo'" />
            <button type="button" class="cfg-link" @click="rewardsOpen = true">
              Minhas recompensas
            </button>
            <button type="button" class="cfg-link" @click="lootOpen = true">Biblioteca de loot</button>
            <button type="button" class="cfg-link" @click="guideOpen = true">
              Como o jogo funciona
            </button>
          </section>

          <section
            v-show="section === 'vigilia'"
            id="cfg-panel-vigilia"
            class="cfg-section"
            role="tabpanel"
            aria-labelledby="cfg-tab-vigilia"
          >
            <MonitoringSettingsSection
              v-model:monitoring-enabled="localSettings.monitoringEnabled"
              v-model:monitoring-paused="localSettings.monitoringPaused"
              v-model:monitoring-interval-minutes="localSettings.monitoringIntervalMinutes"
              v-model:monitoring-ai-max-per-day="localSettings.monitoringAiMaxPerDay"
              v-model:distraction-streak-threshold="localSettings.distractionStreakThreshold"
              v-model:ema-enabled="localSettings.emaEnabled"
              v-model:ema-questions="localSettings.emaQuestions"
              :active="section === 'vigilia'"
              :accent="ACCENT"
            />
            <PhoneGuardianSection />
            <PhoneHealthSection />
            <GuardianDevices :active="dialog && section === 'vigilia'" />
            <OutsideKeys :active="dialog && section === 'vigilia'" />
            <MemorySettings :active="dialog && section === 'vigilia'" />
            <PrivateRoomPauseSetting :active="dialog && section === 'vigilia'" />
            <BackupSettings :active="dialog && section === 'vigilia'" />
            <TourSettings @started="dialog = false" />
            <ExportSettings />
            <ResetSettings />
            <ProgressSourcesSection
              v-model:sources="localSettings.progressSources"
              :active="dialog && section === 'vigilia'"
              :accent="ACCENT"
            />
          </section>

          <section
            v-show="section === 'cognitivo'"
            id="cfg-panel-cognitivo"
            class="cfg-section"
            role="tabpanel"
            aria-labelledby="cfg-tab-cognitivo"
          >
            <CognitiveSettingsSection
              v-model:visible-limit="localSettings.cognitiveVisibleLimit"
              v-model:chunking-threshold="localSettings.chunkingThreshold"
              v-model:micro-celebration-enabled="localSettings.microCelebrationEnabled"
              v-model:enabled-modules="localSettings.enabledModules"
              v-model:learned-preferences="localSettings.learnedPreferences"
              @update:visible-limit="onSettingsChange"
              @update:chunking-threshold="onSettingsChange"
              @update:micro-celebration-enabled="onSettingsChange"
              @update:enabled-modules="onSettingsChange"
              @update:learned-preferences="onSettingsChange"
            />
          </section>
        </div>
      </div>

      <footer class="cfg-footer">
        <LogoutButton class="cfg-link cfg-logout" />
        <button type="button" class="cfg-link" @click="dialog = false">Fechar</button>
        <button type="button" class="cfg-save" :disabled="saving" @click="saveSettings">
          {{ saving ? 'Salvando…' : 'Salvar' }}
        </button>
      </footer>
    </div>
    <!-- os diálogos abertos daqui ficam por cima das configurações -->
    <GameGuideDialog v-model="guideOpen" :z-index="global ? OVERLAY_Z + 10 : undefined" />
    <RewardsManager v-model="rewardsOpen" :z-index="global ? OVERLAY_Z + 10 : undefined" />
    <LootLibrary v-model="lootOpen" :z-index="global ? OVERLAY_Z + 10 : undefined" />
  </v-dialog>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue';
import { appNotices } from '~/composables/utils/appNotices';
import PhoneGuardianSection from '~/features/settings/components/PhoneGuardianSection.vue';
import PhoneHealthSection from '~/features/settings/components/PhoneHealthSection.vue';
import { isPhoneLayout } from '~/composables/ui/usePhoneLayout';
import GameGuideDialog from '~/features/settings/components/GameGuideDialog.vue';
import VitalsSettingsSection from '~/features/settings/components/VitalsSettingsSection.vue';
import DurabilitySettingsSection from '~/features/settings/components/DurabilitySettingsSection.vue';
import InstallAppSettings from '~/features/settings/components/InstallAppSettings.vue';
import PushSettingsSection from '~/features/settings/components/PushSettingsSection.vue';
import MonitoringSettingsSection from '~/features/settings/components/MonitoringSettingsSection.vue';
import GuardianDevices from '~/features/session/components/GuardianDevices.vue';
import OutsideKeys from '~/features/session/components/OutsideKeys.vue';
import LogoutButton from '~/features/session/components/LogoutButton.vue';
import BackupSettings from '~/features/settings/components/BackupSettings.vue';
import PartnerCharacterSettings from '~/features/settings/components/PartnerCharacterSettings.vue';
import ExportSettings from '~/features/settings/components/ExportSettings.vue';
import ResetSettings from '~/features/settings/components/ResetSettings.vue';
import TourSettings from '~/features/tour/components/TourSettings.vue';
import LifeAreasSettings from '~/features/areas/components/LifeAreasSettings.vue';
import AbsenceSettings from '~/features/absence/components/AbsenceSettings.vue';
import MemorySettings from '~/features/settings/components/MemorySettings.vue';
import PrivateRoomPauseSetting from '~/features/settings/components/PrivateRoomPauseSetting.vue';
import ProgressSourcesSection from '~/features/settings/components/ProgressSourcesSection.vue';
import CognitiveSettingsSection from '~/features/settings/components/CognitiveSettingsSection.vue';
import RewardsManager from '~/features/shop/components/RewardsManager.vue';
import LootLibrary from '~/features/loot/components/LootLibrary.vue';
import { useSettings } from '~/composables/useSettings';
import { openWhy } from '~/composables/useSuggestions';
import { notify } from '~/composables/ui/useNotice';
import { useSettingsDialog } from '~/composables/ui/useSettingsDialog';
import { notificationSupport, requestNotificationPermission } from '~/composables/ui/browserNotify';

const props = defineProps({
  userId: {
    type: String,
    required: true,
  },
  /** A cópia única do app.vue: sem botão próprio, abre quando alguém chama `openSettings()`. */
  global: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['settings-updated']);

const { settings, fetchSettings, updateSettings } = useSettings();
const permission = ref(notificationSupport());
/** No app Android não há notificação de navegador: os avisos são os do app. */
const inApp = !!appNotices();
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

/** cor dos controles: dourado fosco sobre o painel escuro */
const ACCENT = '#d4a537';

/** Acima da ficha do herói (z-index 9999), de onde o diálogo global abre. */
const OVERLAY_Z = 10100;

const SECTIONS = [
  { id: 'avisos', label: 'Avisos', icon: '🔔' },
  { id: 'prazos', label: 'Prazos e foco', icon: '⏱️' },
  { id: 'planejamento', label: 'Planejamento', icon: '🗓️' },
  { id: 'jogo', label: 'Jogo', icon: '🎮' },
  { id: 'vigilia', label: 'Vigília e privacidade', icon: '👁️' },
  { id: 'cognitivo', label: 'Arquitetura cognitiva', icon: '🧠' },
];
const section = ref('avisos');
// no celular as categorias ficam numa fita: a escolhida desliza para o meio
watch(
  section,
  (id) => {
    if (!isPhoneLayout()) return;
    document
      .getElementById(`cfg-tab-${id}`)
      ?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  },
  { flush: 'post' },
);

const dialog = ref(false);
const saving = ref(false);
const localSettings = reactive({
  silenceNotifications: false,
  soundEnabled: true,
  notificationTimeBeforeDueMinutes: 10,
  wipLimit: 3,
  dailyCapacityMinutes: 240,
  notifyDeadline: true,
  notifyIdle: false,
  deadlineReminderHour: 9,
  shutdownHour: 22,
  notifyShutdown: true,
  notifySessionEnd: true,
  notifyAnchors: 'with-tasks',
  notifyKitchen: true,
  notifyVigil: true,
  deadlineReminderLeadDays: 0,
  idleMinutes: 30,
  minimalToday: true,
  dayPlanAiEnabled: true,
  planWeightDeadline: 100,
  planWeightPriority: 100,
  planWeightWave: 100,
  planWeightDependencies: 100,
  gamificationEnabled: true,
  gamificationPaused: false,
  penaltiesEnabled: false,
  gentleMode: false,
  hpGraceHours: 48,
  hpLossPerDay: 5,
  variableRewardsTier: 'off',
  lootDropsEnabled: true,
  deepFocusBonus: 50,
  rewardWeightEffort: 100,
  rewardWeightFocus: 100,
  noiseWarnings: false,
  durabilityEnabled: false,
  deepMissionMinDifficulty: 3,
  deepMissionMinPomodoros: 3,
  dayModesEnabled: true,
  dayBerserkMargin: 15,
  daySurvivalMargin: 15,
  daySurvivalFloor: 40,
  restedXpEnabled: true,
  vitalInteractionsEnabled: true,
  longFocusMinutes: 90,
  vitalAlertsEnabled: true,
  rpePromptEnabled: true,
  debriefEnabled: true,
  ultradianBreakEnabled: true,
  ultradianBreakMinutes: 0,
  pushNotificationsEnabled: false,
  privateMode: false,
  quietHoursUseRoutineSleep: true,
  quietHoursStart: 1320,
  quietHoursEnd: 420,
  rogueliteEnabled: false,
  monitoringEnabled: false,
  monitoringPaused: false,
  monitoringIntervalMinutes: 30,
  monitoringAiMaxPerDay: 20,
  distractionStreakThreshold: 2,
  emaEnabled: false,
  emaQuestions: ['energy', 'anxiety'],
  progressSources: {}, // sem nada marcado até as configurações chegarem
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

// o que muda fora daqui (o painel das sugestões) entra na cópia, sem desfazer o que ainda não foi salvo
watch(settings, (now, before) => {
  if (!now || !before) return;
  for (const key of Object.keys(now)) {
    if (JSON.stringify(now[key]) !== JSON.stringify(before[key])) localSettings[key] = now[key];
  }
});

const openDialog = () => {
  dialog.value = true;
};

const { requested: openRequested, requestedSection, active: settingsActive } = useSettingsDialog();
watch(dialog, (value) => {
  if (props.global) settingsActive.value = value;
});
watch(openRequested, (value) => {
  if (!value || !props.global) return;
  openRequested.value = false;
  if (requestedSection.value) section.value = requestedSection.value;
  requestedSection.value = '';
  openDialog();
});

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
    notify('Não foi possível salvar as configurações. Tente de novo.', 'error');
  } finally {
    saving.value = false;
  }
};
</script>

<style>
/* o diálogo é teleportado: o tamanho vem de uma regra sem escopo */
.settings-dialog-content {
  height: min(88vh, 720px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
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

/* painel sóbrio de configurações: escuro, sem pergaminho, categorias à esquerda */
.cfg-panel {
  --ink: #f0e2c4;
  --ink-soft: #b9a583;
  --line: rgba(212, 165, 55, 0.22);
  --accent: #d4a537;

  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  color: var(--ink);
  font-family: var(--font-guild-body, system-ui, sans-serif);
  font-size: 0.95rem;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(120, 78, 30, 0.28), transparent 60%),
    linear-gradient(180deg, hsl(25, 32%, 14%), hsl(22, 36%, 9%));
  border: 3px solid hsl(28, 40%, 30%);
  border-radius: 10px;
  box-shadow:
    inset 0 0 0 1px rgba(212, 165, 55, 0.4),
    inset 0 0 40px rgba(0, 0, 0, 0.45),
    0 24px 60px rgba(0, 0, 0, 0.65);
}

.cfg-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.9rem 1.2rem;
  border-bottom: 1px solid var(--line);
}

.cfg-title {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.3rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--accent);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
}

.cfg-title::before,
.cfg-title::after {
  content: '❦';
  font-size: 0.95rem;
  opacity: 0.7;
}

.cfg-close {
  width: 2rem;
  height: 2rem;
  border: 0;
  border-radius: 6px;
  background: none;
  color: var(--ink-soft);
  font-size: 1rem;
  cursor: pointer;
}

.cfg-close:hover,
.cfg-close:focus-visible {
  background: rgba(212, 165, 55, 0.15);
  color: var(--ink);
}

.cfg-body {
  display: grid;
  grid-template-columns: 13rem minmax(0, 1fr);
  flex: 1;
  min-height: 0;
}

.cfg-nav {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.8rem 0.6rem;
  border-right: 1px solid var(--line);
  background: rgba(0, 0, 0, 0.28);
}

.cfg-tab {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.55rem 0.7rem;
  border: 0;
  border-radius: 6px;
  background: none;
  color: var(--ink-soft);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.cfg-tab:hover {
  background: rgba(212, 165, 55, 0.1);
  color: var(--ink);
}

.cfg-tab:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.cfg-tab.is-active {
  background: linear-gradient(90deg, rgba(212, 165, 55, 0.22), rgba(212, 165, 55, 0.05));
  box-shadow: inset 3px 0 0 var(--accent);
  color: var(--ink);
  font-weight: 600;
}

.cfg-tab-icon {
  width: 1.3rem;
  text-align: center;
}

.cfg-content {
  min-height: 0;
  padding: 1rem 1.4rem;
  overflow-y: auto;
}

.cfg-heading {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin: 0 0 0.9rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.15rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--accent);
}

.cfg-heading::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, rgba(212, 165, 55, 0.6), transparent);
}

.cfg-field {
  margin: 0.6rem 0 0.9rem;
}

.cfg-label {
  display: block;
  font-size: 0.95rem;
  color: var(--ink);
}

.cfg-label strong {
  color: var(--accent);
  font-weight: 600;
}

.cfg-select {
  display: block;
  width: 100%;
  max-width: 22rem;
  min-height: 2.4rem;
  margin-top: 0.35rem;
  padding: 0.3rem 0.6rem;
  border: 1px solid rgba(212, 165, 55, 0.35);
  border-radius: 6px;
  background: hsl(24, 30%, 12%);
  color: var(--ink);
  font: inherit;
}

.cfg-note {
  margin: 0.4rem 0 0.2rem;
  font-size: 0.82rem;
  color: var(--ink-soft);
}

.cfg-section :deep(.v-label),
.cfg-section :deep(.v-selection-control .v-label) {
  font-size: 0.95rem;
  opacity: 1;
  color: var(--ink);
}

.cfg-section :deep(.v-messages__message) {
  font-size: 0.8rem;
  line-height: 1.4;
  color: var(--ink-soft);
}

.cfg-section :deep(.v-slider-track__background) {
  background: rgba(240, 226, 196, 0.22);
}

.cfg-section :deep(.v-selection-control .v-icon) {
  opacity: 1;
}

.cfg-link {
  display: inline-block;
  margin: 0.2rem 1rem 0.2rem 0;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 0.9rem;
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.cfg-link:hover {
  color: #f0c866;
}

.cfg-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 1rem;
  padding: 0.8rem 1.2rem;
  border-top: 1px solid var(--line);
  background: rgba(0, 0, 0, 0.28);
}

.cfg-footer .cfg-link {
  margin: 0;
  color: var(--ink-soft);
}

.cfg-footer .cfg-logout {
  margin-right: auto;
}

.cfg-save {
  padding: 0.5rem 1.6rem;
  border: 1px solid hsl(38, 60%, 62%);
  border-radius: 6px;
  background: linear-gradient(180deg, hsl(42, 70%, 52%), hsl(36, 65%, 38%));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
  color: hsl(25, 55%, 12%);
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
}

.cfg-save:hover:not(:disabled) {
  filter: brightness(1.1);
}

.cfg-save:focus-visible,
.cfg-close:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.cfg-save:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
