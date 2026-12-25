<template>
  <Teleport to="body">
    <Transition name="hero-sheet">
      <div v-if="player.isSheetOpen" class="hero-sheet-overlay" @click.self="player.closeSheet()">
        <div
          class="hero-sheet"
          :class="{ 'is-simple': !gameOn }"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hero-sheet-title"
        >
          <button
            type="button"
            class="settings-btn"
            title="Configurações: avisos, foco, planejamento e jogo"
            aria-label="Abrir as configurações"
            @click="openSettingsFromSheet()"
          >
            ⚙️
          </button>
          <button
            ref="closeBtn"
            type="button"
            class="close-seal-btn"
            title="Fechar a ficha"
            aria-label="Fechar a ficha"
            @click="player.closeSheet()"
          >
            <UiWaxSeal color="red" size="sm" icon="✕" interactive />
          </button>

          <div v-if="gameOn" class="sheet-portrait">
            <HeroAvatar
              :level="player.level"
              :equipped="player.equipped"
              :mood="player.mood"
              :wound="wound"
              :tired="tired"
              :level-up="player.leveledUpTo !== null"
              :live="actorLiveParams"
              @level-up-done="player.clearLevelUp()"
            />
          </div>

          <div class="sheet-body">
            <!-- modo simples (Fase 17B, item 21): com o jogo desligado, fica só o que é da pessoa -->
            <header v-if="!gameOn">
              <h2 id="hero-sheet-title" class="sheet-title">Como estou</h2>
            </header>
            <header v-else>
              <p class="sheet-kicker">Ficha do Aventureiro</p>
              <h2 id="hero-sheet-title" class="sheet-title">{{ tier.name }}</h2>
              <p class="sheet-level">
                Nível <strong>{{ player.level }}</strong>
                <span class="sheet-mood" :class="`mood-${player.mood}`">{{
                  MOOD_LABEL[player.mood]
                }}</span>
                <span v-if="wound !== 'none'" class="sheet-mood sheet-wound">{{
                  WOUND_LABELS[wound]
                }}</span>
                <span v-if="tired" class="sheet-mood sheet-wound">Cansado</span>
              </p>
            </header>

            <div v-if="gameOn" class="xp">
              <div
                class="xp-bar"
                role="progressbar"
                :aria-valuenow="player.xp"
                aria-valuemin="0"
                :aria-valuemax="player.xpForNext"
                aria-label="Experiência do nível"
              >
                <span class="xp-fill" :style="{ width: `${progress * 100}%` }"></span>
              </div>
              <p class="xp-caption">
                {{ player.xp }} / {{ player.xpForNext }} XP
                <template v-if="player.totalXp"> · {{ player.totalXp }} no total</template>
                <template v-if="next"> · {{ next.name }} no nível {{ next.minLevel }}</template>
                <template v-else> · auge da guilda</template>
              </p>
            </div>

            <!-- abas em vez de uma pilha de seções: a ficha cabe na tela sem rolar -->
            <div class="sheet-tabs" role="tablist" aria-label="Seções da ficha" @keydown="onTabKey">
              <button
                v-for="t in tabs"
                :id="`hero-tab-${t.id}`"
                :key="t.id"
                type="button"
                role="tab"
                class="sheet-tab"
                :class="{ 'is-active': tab === t.id }"
                :aria-selected="tab === t.id"
                :aria-controls="`hero-panel-${t.id}`"
                :tabindex="tab === t.id ? 0 : -1"
                @click="tab = t.id"
              >
                {{ t.label }}
                <span
                  v-if="t.id === 'alertas' && alertsStore.unreadCount"
                  class="tab-count"
                  :aria-label="`${alertsStore.unreadCount} não lidos`"
                  >{{ alertsStore.unreadCount }}</span
                >
              </button>
            </div>

            <div
              v-show="tab === 'hoje'"
              id="hero-panel-hoje"
              class="sheet-panel"
              role="tabpanel"
              aria-labelledby="hero-tab-hoje"
            >
              <DayEnergyCard />
              <section aria-labelledby="hero-checkin-title">
                <h3 id="hero-checkin-title" class="section-title">Como você está agora?</h3>
                <!-- duas perguntas, um lugar só: o combustível (energia) e o rendimento (como foi) -->
                <p class="row-label" id="hero-energy-label">Energia</p>
                <EnergyCheckin part="levels" />
                <StressCheckin />
                <p class="row-label" id="hero-mood-label">Rendimento</p>
                <div class="checkin" role="group" aria-labelledby="hero-mood-label">
                  <button
                    v-for="c in CHECKINS"
                    :key="c.mood"
                    type="button"
                    class="checkin-btn"
                    :class="{ 'is-current': player.checkedInToday && player.mood === c.mood }"
                    :aria-pressed="player.checkedInToday && player.mood === c.mood"
                    :disabled="checkingIn"
                    @click="checkin(c.mood)"
                  >
                    <UiWaxSeal :color="c.color" size="sm" :icon="c.icon" />
                    <span>{{ c.label }}</span>
                  </button>
                </div>
                <p class="empty">
                  <template v-if="player.checkedInToday">
                    Check-in de hoje feito às {{ checkinTime }}.
                    {{
                      checkinWait > 0
                        ? `Dá para marcar de novo em ${checkinWait} min.`
                        : 'Pode marcar de novo.'
                    }}
                  </template>
                  <template v-else
                    >Sem check-in hoje.<template v-if="gameOn">
                      O herói muda de semblante com a sua resposta.</template
                    ></template
                  >
                </p>
              </section>

              <HeroGameSections v-if="gameOn" part="today" @navigate="player.closeSheet()" />
              <button v-else type="button" class="slot-item" @click="openRecovery">
                🌬️ Fazer uma pausa guiada
              </button>
            </div>

            <div
              v-show="tab === 'alertas'"
              id="hero-panel-alertas"
              class="sheet-panel"
              role="tabpanel"
              aria-labelledby="hero-tab-alertas"
            >
              <HeroAlertsPanel v-if="tab === 'alertas'" @navigate="player.closeSheet()" />
            </div>

            <div
              v-show="tab === 'vitais'"
              id="hero-panel-vitais"
              class="sheet-panel"
              role="tabpanel"
              aria-labelledby="hero-tab-vitais"
            >
              <HeroVitalsPanel v-if="tab === 'vitais'" />
            </div>

            <div
              v-show="tab === 'missoes'"
              id="hero-panel-missoes"
              class="sheet-panel"
              role="tabpanel"
              aria-labelledby="hero-tab-missoes"
            >
              <HeroGameSections part="missions" @navigate="player.closeSheet()" />
            </div>

            <div
              v-show="tab === 'conquistas'"
              id="hero-panel-conquistas"
              class="sheet-panel"
              role="tabpanel"
              aria-labelledby="hero-tab-conquistas"
            >
              <HeroGameSections part="achievements" @navigate="player.closeSheet()" />
            </div>

            <div
              v-show="tab === 'heroi'"
              id="hero-panel-heroi"
              class="sheet-panel"
              role="tabpanel"
              aria-labelledby="hero-tab-heroi"
            >
              <EnergyCheckin part="week" />

              <section aria-labelledby="hero-body-title">
                <h3 id="hero-body-title" class="section-title">Corpo</h3>
                <dl class="body-summary">
                  <dt>Exercício</dt>
                  <dd>{{ wellbeing.exercise7d }} min nesta semana</dd>
                  <dt>Peso</dt>
                  <dd>{{ weightLabel }}</dd>
                </dl>
                <label v-if="gameOn" class="body-toggle">
                  <input
                    type="checkbox"
                    :checked="wellbeing.settings.bodyFollowsLogs"
                    @change="wellbeing.setBodyFollowsLogs(($event.target as HTMLInputElement).checked)"
                  />
                  Corpo segue meus registros
                </label>
                <div class="body-actions">
                  <button type="button" class="slot-item" @click="openWellbeingLog()">
                    Registrar peso e exercício
                  </button>
                  <button
                    v-if="wellbeing.entries.length"
                    type="button"
                    class="link-btn"
                    @click="clearLogs"
                  >
                    Apagar registros
                  </button>
                </div>
                <p class="empty">
                  Os registros ficam na sua conta e aparecem em todos os aparelhos. Peso e exercício não
                  vão para a IA.
                </p>
              </section>
            </div>

            <div
              v-show="tab === 'itens'"
              id="hero-panel-itens"
              class="sheet-panel"
              role="tabpanel"
              aria-labelledby="hero-tab-itens"
            >
              <HeroInventory @open-loot="lootOpen = true" />
            </div>

            <div
              v-show="tab === 'historico'"
              id="hero-panel-historico"
              class="sheet-panel"
              role="tabpanel"
              aria-labelledby="hero-tab-historico"
            >
              <section aria-labelledby="hero-feats-title">
                <h3 id="hero-feats-title" class="section-title">Últimos ganhos</h3>
                <ul v-if="player.recent.length" class="gains">
                  <li v-for="g in player.recent" :key="`${g.source}:${g.sourceId}`">
                    <strong>+{{ g.amount }} XP</strong>
                    <span>{{ g.label || SOURCE_LABEL[g.source] }}</span>
                  </li>
                </ul>
                <p v-else class="empty">
                  Conclua uma tarefa ou um pomodoro de foco para o herói ganhar experiência.
                </p>
              </section>

              <HeroGameSections part="history" @navigate="player.closeSheet()" />
            </div>

            <div
              v-show="tab === 'skills'"
              id="hero-panel-skills"
              class="sheet-panel"
              role="tabpanel"
              aria-labelledby="hero-tab-skills"
            >
              <HeroSkillTree />
            </div>
          </div>
        </div>
      </div>
    </Transition>
    <!-- por cima da ficha: o diálogo do Vuetify nasce com z-index menor que o dela -->
    <LootLibrary v-model="lootOpen" :z-index="10050" />
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import UiWaxSeal from '~/components/ui/diegetic/UiWaxSeal.vue';
import HeroAvatar from '~/features/hero/components/HeroAvatar.vue';
import DayEnergyCard from '~/features/hero/components/DayEnergyCard.vue';
import EnergyCheckin from '~/features/hero/components/EnergyCheckin.vue';
import HeroAlertsPanel from '~/features/hero/components/HeroAlertsPanel.vue';
import HeroInventory from '~/features/hero/components/HeroInventory.vue';
import HeroGameSections from '~/features/hero/components/HeroGameSections.vue';
import HeroVitalsPanel from '~/features/hero/components/HeroVitalsPanel.vue';
import StressCheckin from '~/features/hero/components/StressCheckin.vue';
import HeroSkillTree from '~/features/hero/components/HeroSkillTree.vue';
import { useGameOn } from '~/composables/useGameSwitch';
import { useRecovery } from '~/composables/useRecovery';
import { currentCharacter, scheduleCharacterRefresh } from '~/composables/useCharacter';
import {
  levelProgress,
  nextTier,
  tierForLevel,
  type HeroMood,
} from '~/features/hero/composables/useHeroAvatar';
import { useHeroTired, useHeroWound } from '~/features/hero/composables/useHeroWound';
import { useAlertsStore } from '~/stores/alerts';
import { WOUND_LABELS } from '~/composables/utils/character';
import { usePlayerStore } from '~/stores/player';
import { useHeroActorStore } from '~/stores/heroActor';
import { deriveActorParams } from '~/features/hero/composables/heroActor';
import { useWellbeingStore } from '~/stores/wellbeing';
import { openWellbeingLog } from '~/composables/ui/useWellbeingDialog';
import { askConfirm } from '~/composables/ui/useConfirm';
import { isWhyOpen } from '~/composables/useSuggestions';
import { openSettings, useSettingsDialog } from '~/composables/ui/useSettingsDialog';
import { isPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { isTypingTarget } from '~/composables/ui/useSearchPalette';
import LootLibrary from '~/features/loot/components/LootLibrary.vue';

type SheetTab =
  'hoje' | 'alertas' | 'vitais' | 'missoes' | 'conquistas' | 'heroi' | 'itens' | 'skills' | 'historico';
const TABS: { id: SheetTab; label: string }[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'alertas', label: 'Alertas' },
  { id: 'vitais', label: 'Vitais' },
  { id: 'missoes', label: 'Missões' },
  { id: 'conquistas', label: 'Conquistas' },
  { id: 'heroi', label: 'Herói' },
  { id: 'itens', label: 'Itens' },
  { id: 'historico', label: 'Histórico' },
  { id: 'skills', label: 'Habilidades' },
];
/** O que não é do jogo: o check-in, os avisos e o corpo. */
const SIMPLE_TABS: typeof TABS = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'alertas', label: 'Alertas' },
  { id: 'heroi', label: 'Corpo' },
];
const gameOn = useGameOn();
const { open: openRecovery } = useRecovery();
const tabs = computed(() => (gameOn.value ? TABS : SIMPLE_TABS));
const tab = ref<SheetTab>('hoje');
/** Setas, Home e End trocam de aba, como num tablist. */
function onTabKey(event: KeyboardEvent) {
  const list = tabs.value;
  const i = list.findIndex((t) => t.id === tab.value);
  let to = i;
  if (event.key === 'ArrowRight') to = (i + 1) % list.length;
  else if (event.key === 'ArrowLeft') to = (i - 1 + list.length) % list.length;
  else if (event.key === 'Home') to = 0;
  else if (event.key === 'End') to = list.length - 1;
  else return;
  event.preventDefault();
  tab.value = list[to]!.id;
  document.getElementById(`hero-tab-${list[to]!.id}`)?.focus();
}

// no celular as abas ficam numa fita: a escolhida desliza para o meio
watch(
  tab,
  (id) => {
    if (!isPhoneLayout()) return;
    document
      .getElementById(`hero-tab-${id}`)
      ?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  },
  { flush: 'post' },
);

const MOOD_LABEL: Record<HeroMood, string> = {
  produtivo: 'Focado',
  neutro: 'Sereno',
  distracao: 'Disperso',
};
const CHECKINS = [
  { mood: 'produtivo', label: 'Produtivo', color: 'gold', icon: '★' },
  { mood: 'neutro', label: 'Neutro', color: 'amber', icon: '●' },
  { mood: 'distracao', label: 'Distração', color: 'blue', icon: '☁' },
] as const;
/** Origem de um ganho (o tipo do lançamento do razão da gamificação, e os nomes antigos do herói). */
const SOURCE_LABEL: Record<string, string> = {
  task: 'Tarefa concluída',
  pomodoro: 'Pomodoro',
  'task-completed': 'Tarefa concluída',
  'focus-session': 'Foco',
  mission: 'Missão cumprida',
  achievement: 'Conquista',
  bonus: 'Bônus',
  adjustment: 'Ajuste',
};

const player = usePlayerStore();
const alertsStore = useAlertsStore();
const wellbeing = useWellbeingStore();
const actor = useHeroActorStore();
const wound = useHeroWound();
const tired = useHeroTired();
/** o corpo (energia e peso) mais o foco: tudo o que move o boneco */
const actorParams = computed(() => deriveActorParams(wellbeing.bodyParams, actor.focusing));
// HeroAvatar espera um registro numérico (PuppetParams); o espalhamento vira um objeto anônimo, que o TS aceita.
const actorLiveParams = computed<Record<string, number>>(() => ({ ...actorParams.value }));

async function clearLogs() {
  const ok = await askConfirm({
    title: 'Apagar os registros?',
    message:
      'Peso, exercício e energia serão apagados de todos os aparelhos, sem volta. O corpo do herói volta ao desenho.',
    confirmText: 'Apagar',
    danger: true,
  });
  if (ok) wellbeing.clearAll();
}

const weightLabel = computed(() => {
  const kg = wellbeing.latestWeight;
  if (kg === null) return 'sem pesagem';
  const base = wellbeing.baseline;
  const fmt = (x: number) => x.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  if (!base || base === kg) return `${fmt(kg)} kg`;
  const d = kg - base;
  return `${fmt(kg)} kg (${d > 0 ? '+' : ''}${fmt(d)} kg da base)`;
});
const closeBtn = ref<HTMLButtonElement | null>(null);

// o snapshot do jogo (vida, missões, limite do check-in): atualizado ao abrir a ficha
/** Check-in: no máximo um por hora (regra do servidor). */
const checkinWait = computed(() => currentCharacter.value?.mood?.nextInMinutes ?? 0);

const checkingIn = ref(false);
async function checkin(mood: HeroMood) {
  checkingIn.value = true;
  try {
    await player.checkin(mood);
  } finally {
    checkingIn.value = false;
  }
}
const checkinTime = computed(() =>
  player.moodAt
    ? new Date(player.moodAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : '',
);

const tier = computed(() => tierForLevel(player.level));
const next = computed(() => nextTier(player.level));
const progress = computed(() => levelProgress(player.xp, player.xpForNext));

function onKeydown(event: KeyboardEvent) {
  // a biblioteca de loot aberta por cima tem o seu próprio Esc
  if (event.key === 'Escape' && !lootOpen.value && !settingsActive.value && !isWhyOpen())
    player.closeSheet();
}

const lootOpen = ref(false);
const { active: settingsActive } = useSettingsDialog();

/** As configurações abrem por cima da ficha, que continua aberta por baixo. */
function openSettingsFromSheet() {
  openSettings();
}

/** Tecla C: abre e fecha a ficha de qualquer sala (fora de campos de texto e sem modificadores). */
function onGlobalKey(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.repeat) return;
  if (event.key.toLowerCase() !== 'c' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (isTypingTarget(event.target) || settingsActive.value || isWhyOpen()) return;
  event.preventDefault();
  if (player.isSheetOpen) player.closeSheet();
  else player.openSheet();
}
onMounted(() => document.addEventListener('keydown', onGlobalKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onGlobalKey));

watch(
  () => player.isSheetOpen,
  async (open) => {
    if (typeof document === 'undefined') return;
    if (open) {
      tab.value = tabs.value.some(({ id }) => id === player.sheetTab) ? player.sheetTab : 'hoje';
      scheduleCharacterRefresh(0);
      wellbeing.load();
      wellbeing.touch();
      document.addEventListener('keydown', onKeydown);
      await nextTick();
      closeBtn.value?.focus();
    } else {
      document.removeEventListener('keydown', onKeydown);
    }
  },
  // a ficha pode já nascer aberta (`?heroSheet=1` antes de ela montar): sem `immediate` os registros não carregavam
  { immediate: true },
);
</script>

<style scoped>
.hero-sheet-overlay {
  --ink: hsl(25, 45%, 16%);
  --ink-soft: hsl(25, 28%, 36%);

  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background: radial-gradient(ellipse at 50% 45%, rgba(60, 35, 15, 0.55) 0%, rgba(10, 6, 3, 0.9) 75%);
  backdrop-filter: blur(5px);
}

.hero-sheet {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 280px) minmax(0, 1fr);
  gap: 1.5rem;
  width: min(760px, 100%);
  max-height: calc(100vh - 3rem);
  overflow-y: auto;
  padding: 1.6rem;
  color: var(--ink);
  font-family: var(--font-guild-body, sans-serif);
  border: 4px solid var(--guild-wood-mid, #5c3a1e);
  border-radius: 10px;
  background: radial-gradient(
    ellipse at 50% 40%,
    var(--guild-parchment-base, hsl(38, 65%, 88%)) 0%,
    var(--guild-parchment-dark, hsl(35, 45%, 78%)) 100%
  );
  box-shadow:
    inset 0 0 18px rgba(110, 75, 40, 0.4),
    0 22px 40px rgba(0, 0, 0, 0.7);
}

.hero-sheet.is-simple {
  grid-template-columns: minmax(0, 1fr);
  width: min(520px, 100%);
}

.settings-btn {
  position: absolute;
  top: 0.95rem;
  right: 3.4rem;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  font-size: 1.1rem;
  line-height: 1;
  background: hsla(35, 50%, 70%, 0.45);
  border: 1px dashed rgba(92, 58, 30, 0.55);
  border-radius: 50%;
  cursor: pointer;
}

.settings-btn:hover {
  background: hsla(35, 60%, 65%, 0.7);
}

.settings-btn:focus-visible {
  outline: 2px solid var(--guild-wax-gold, hsl(42, 85%, 45%));
  outline-offset: 2px;
}

.close-seal-btn {
  position: absolute;
  top: 0.8rem;
  right: 0.8rem;
  z-index: 2;
  padding: 0;
  background: none;
  border: none;
  cursor: pointer;
}

/* o herói num quadro de madeira, como um retrato pendurado */
.sheet-portrait {
  align-self: start;
  border: 5px solid var(--guild-wood-dark, hsl(20, 45%, 15%));
  border-radius: 6px;
  box-shadow:
    0 0 0 1px hsl(38, 55%, 55%),
    0 8px 18px rgba(0, 0, 0, 0.5);
  overflow: hidden;
}

.sheet-body {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  min-width: 0;
}

.sheet-kicker {
  margin: 0;
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--ink-soft);
}

.sheet-title {
  margin: 0.1rem 0 0;
  font-family: var(--font-guild-title, serif);
  font-size: 1.9rem;
  line-height: 1.1;
}

.sheet-level {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0.3rem 0 0;
}

.sheet-mood {
  padding: 0.1rem 0.55rem;
  border-radius: 999px;
  font-size: 0.75rem;
  border: 1px solid currentColor;
}
.sheet-mood.mood-produtivo {
  color: hsl(38, 80%, 32%);
}
.sheet-mood.mood-neutro {
  color: var(--ink-soft);
}
.sheet-mood.mood-distracao {
  color: hsl(220, 25%, 40%);
}
.sheet-mood.sheet-wound {
  color: hsl(5, 65%, 34%);
}

.xp-bar {
  height: 0.75rem;
  border-radius: 999px;
  overflow: hidden;
  background: hsla(25, 40%, 25%, 0.25);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.35);
}

.xp-fill {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, hsl(38, 85%, 42%), var(--guild-gold-glow, hsl(45, 100%, 55%)));
  transition: width 0.6s ease;
}

.xp-caption {
  margin: 0.35rem 0 0;
  font-size: 0.8rem;
  color: var(--ink-soft);
}

/* também vale para as seções do jogo (HeroGameSections) */
.section-title,
:deep(.section-title) {
  margin: 0 0 0.5rem;
  font-family: var(--font-guild-title, serif);
  font-size: 1.05rem;
  border-bottom: 1px solid rgba(92, 58, 30, 0.35);
  padding-bottom: 0.2rem;
}

.sheet-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.1rem;
  border-bottom: 1px solid rgba(92, 58, 30, 0.35);
}

.sheet-tab {
  margin-bottom: -1px;
  flex: 1 1 auto;
  min-width: 0;
  padding: 0.3rem 0.35rem;
  font: inherit;
  font-size: 0.8rem;
  text-align: center;
  color: var(--ink-soft);
  background: none;
  border: 1px solid transparent;
  border-radius: 6px 6px 0 0;
  cursor: pointer;
}

.tab-count {
  display: inline-block;
  min-width: 1.1rem;
  padding: 0 0.25rem;
  border-radius: 999px;
  background: #8e1408;
  color: #fff6da;
  font-size: 0.7rem;
  font-weight: 700;
  line-height: 1.1rem;
}

.sheet-tab:hover {
  background: hsla(35, 60%, 65%, 0.4);
}

.sheet-tab:focus-visible {
  outline: 2px solid var(--guild-wax-gold, hsl(42, 85%, 45%));
  outline-offset: 1px;
}

.sheet-tab.is-active {
  color: var(--ink);
  font-weight: 700;
  background: hsla(35, 55%, 80%, 0.7);
  border-color: rgba(92, 58, 30, 0.35);
  border-bottom-color: transparent;
}

/* altura fixa: trocar de aba não faz a ficha pular */
.sheet-panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-height: 19rem;
}

.slot-item {
  padding: 0.3rem 0.7rem;
  border-radius: 6px;
  font: inherit;
  font-size: 0.85rem;
  color: var(--ink);
  background: hsla(35, 50%, 70%, 0.45);
  border: 1px dashed rgba(92, 58, 30, 0.55);
  cursor: pointer;
  transition: background 0.15s ease;
}

.slot-item:hover {
  background: hsla(35, 60%, 65%, 0.7);
}

.slot-item:focus-visible {
  outline: 2px solid var(--guild-wax-gold, hsl(42, 85%, 45%));
  outline-offset: 2px;
}

.row-label {
  margin: 0.55rem 0 0.25rem;
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ink-soft);
}

.checkin {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 0.4rem;
}

.checkin-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.25rem 0.75rem 0.25rem 0.3rem;
  border-radius: 999px;
  font: inherit;
  font-size: 0.85rem;
  color: var(--ink);
  background: hsla(35, 50%, 70%, 0.35);
  border: 1px dashed rgba(92, 58, 30, 0.5);
  cursor: pointer;
  transition: background 0.15s ease;
}

.checkin-btn:hover:not(:disabled) {
  background: hsla(35, 60%, 65%, 0.65);
}

.checkin-btn:focus-visible {
  outline: 2px solid var(--guild-wax-gold, hsl(42, 85%, 45%));
  outline-offset: 2px;
}

.checkin-btn:disabled {
  cursor: progress;
  opacity: 0.7;
}

.checkin-btn.is-current {
  border-style: solid;
  border-color: hsl(38, 70%, 35%);
  background: linear-gradient(180deg, hsl(45, 85%, 72%), hsl(40, 75%, 58%));
}

.gains {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.85rem;
}

.gains li {
  display: flex;
  gap: 0.6rem;
}

.gains strong {
  min-width: 4.2rem;
  color: hsl(38, 80%, 30%);
}

.body-summary {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.15rem 0.9rem;
  margin: 0 0 0.6rem;
  font-size: 0.85rem;
}

.body-summary dt {
  color: var(--ink-soft);
}

.body-summary dd {
  margin: 0;
}

.body-toggle {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.85rem;
  cursor: pointer;
}

.body-toggle input {
  accent-color: hsl(38, 70%, 35%);
}

.body-actions {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  margin: 0.6rem 0 0.4rem;
}

.link-btn {
  padding: 0;
  font: inherit;
  font-size: 0.8rem;
  color: var(--ink-soft);
  text-decoration: underline;
  background: none;
  border: none;
  cursor: pointer;
}

.empty {
  margin: 0;
  font-size: 0.85rem;
  font-style: italic;
  color: var(--ink-soft);
}

.hero-sheet-enter-active,
.hero-sheet-leave-active {
  transition: opacity 0.22s ease;
}
.hero-sheet-enter-active .hero-sheet,
.hero-sheet-leave-active .hero-sheet {
  transition: transform 0.22s ease;
}
.hero-sheet-enter-from,
.hero-sheet-leave-to {
  opacity: 0;
}
.hero-sheet-enter-from .hero-sheet,
.hero-sheet-leave-to .hero-sheet {
  transform: translateY(24px);
}

/* celular: a tela inteira; o retrato pequeno ao lado do nome e as abas numa fita que desliza, presa no alto */
html.is-phone .hero-sheet-overlay {
  padding: 0;
  background: hsl(38, 65%, 88%);
}

html.is-phone .hero-sheet {
  grid-template-columns: 84px minmax(0, 1fr);
  grid-template-rows: repeat(3, max-content) minmax(max-content, 1fr);
  gap: 12px 14px;
  width: 100%;
  height: 100%;
  max-height: none;
  box-sizing: border-box;
  padding: calc(14px + env(safe-area-inset-top, 0px)) 16px calc(20px + env(safe-area-inset-bottom, 0px));
  border: 0;
  border-radius: 0;
  box-shadow: none;
  overscroll-behavior: contain;
}

html.is-phone .sheet-body {
  display: contents;
}

html.is-phone .sheet-portrait {
  border-width: 3px;
}

html.is-phone .sheet-body > header {
  align-self: center;
}

html.is-phone .sheet-kicker {
  display: none;
}

html.is-phone .sheet-title {
  margin-right: 92px;
  font-size: 1.5rem;
}

html.is-phone .sheet-level {
  flex-wrap: wrap;
}

html.is-phone .sheet-mood {
  font-size: 0.82rem;
}

html.is-phone .xp,
html.is-phone .sheet-tabs,
html.is-phone .sheet-panel {
  grid-column: 1 / -1;
}

html.is-phone .settings-btn {
  top: calc(12px + env(safe-area-inset-top, 0px));
  right: 64px;
  width: 44px;
  height: 44px;
}

html.is-phone .close-seal-btn {
  top: calc(12px + env(safe-area-inset-top, 0px));
  right: 12px;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin: 0;
  padding: 0;
}

html.is-phone .sheet-tabs {
  position: sticky;
  top: calc(-14px - env(safe-area-inset-top, 0px));
  z-index: 3;
  flex-wrap: nowrap;
  gap: 0;
  margin: 0 -16px;
  padding: calc(4px + env(safe-area-inset-top, 0px)) 8px 0;
  overflow-x: auto;
  background: hsl(38, 60%, 86%);
  scrollbar-width: none;
}

html.is-phone .sheet-tab {
  flex: none;
  padding: 0 12px;
  font-size: 0.94rem;
}

@media (prefers-reduced-motion: reduce) {
  .hero-sheet-enter-active,
  .hero-sheet-leave-active,
  .hero-sheet-enter-active .hero-sheet,
  .hero-sheet-leave-active .hero-sheet,
  .xp-fill {
    transition: none;
  }
}
</style>
