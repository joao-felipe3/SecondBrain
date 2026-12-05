<template>
  <Teleport to="body">
    <Transition name="hero-sheet">
      <div v-if="player.isSheetOpen" class="hero-sheet-overlay" @click.self="player.closeSheet()">
        <div class="hero-sheet" role="dialog" aria-modal="true" aria-labelledby="hero-sheet-title">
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

          <div class="sheet-portrait">
            <HeroAvatar
              :level="player.level"
              :equipped="player.equipped"
              :mood="player.mood"
              :level-up="player.leveledUpTo !== null"
              :live="wellbeing.bodyParams"
              @level-up-done="player.clearLevelUp()"
            />
          </div>

          <div class="sheet-body">
            <header>
              <p class="sheet-kicker">Ficha do Aventureiro</p>
              <h2 id="hero-sheet-title" class="sheet-title">{{ tier.name }}</h2>
              <p class="sheet-level">
                Nível <strong>{{ player.level }}</strong>
                <span class="sheet-mood" :class="`mood-${player.mood}`">{{
                  MOOD_LABEL[player.mood]
                }}</span>
              </p>
            </header>

            <div class="xp">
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

            <section aria-labelledby="hero-checkin-title">
              <h3 id="hero-checkin-title" class="section-title">Como foi agora?</h3>
              <div class="checkin" role="group" aria-labelledby="hero-checkin-title">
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
                  >Sem check-in hoje. O herói muda de semblante com a sua resposta.</template
                >
              </p>
            </section>

            <!-- o jogo da Fase 6: vida, moedas e loja, streak, missões, conquistas (uma ficha só, 05/12/2026) -->
            <HeroGameSections @navigate="player.closeSheet()" />

            <section aria-labelledby="hero-gear-title">
              <h3 id="hero-gear-title" class="section-title">Equipamento</h3>
              <ul class="slots">
                <li v-for="slot in HERO_SLOTS" :key="slot" class="slot">
                  <span class="slot-name">{{ SLOT_LABEL[slot] }}</span>
                  <div class="slot-items">
                    <button
                      v-for="item in itemsBySlot[slot]"
                      :key="item.id"
                      type="button"
                      class="slot-item"
                      :class="{ 'is-equipped': player.equipped[slot] === item.id }"
                      :aria-pressed="player.equipped[slot] === item.id"
                      @click="toggle(slot, item.id)"
                    >
                      {{ item.name }}
                    </button>
                  </div>
                </li>
              </ul>
            </section>

            <section aria-labelledby="hero-body-title">
              <h3 id="hero-body-title" class="section-title">Corpo e energia</h3>
              <dl class="body-summary">
                <dt>Energia</dt>
                <dd>{{ energyLabel }}</dd>
                <dt>Exercício</dt>
                <dd>{{ wellbeing.exercise7d }} min nesta semana</dd>
                <dt>Peso</dt>
                <dd>{{ weightLabel }}</dd>
              </dl>
              <label class="body-toggle">
                <input
                  type="checkbox"
                  :checked="wellbeing.settings.bodyFollowsLogs"
                  @change="wellbeing.setBodyFollowsLogs(($event.target as HTMLInputElement).checked)"
                />
                Corpo segue meus registros
              </label>
              <div class="body-actions">
                <button type="button" class="slot-item" @click="openWellbeingLog()">
                  Registrar o dia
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
              <p class="empty">Os registros ficam só neste navegador; nada vai para o servidor.</p>
            </section>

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
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import UiWaxSeal from '~/components/ui/diegetic/UiWaxSeal.vue';
import HeroAvatar from '~/features/hero/components/HeroAvatar.vue';
import HeroGameSections from '~/features/hero/components/HeroGameSections.vue';
import { currentCharacter, scheduleCharacterRefresh } from '~/composables/useCharacter';
import {
  HERO_ITEMS,
  HERO_SLOTS,
  levelProgress,
  nextTier,
  tierForLevel,
  type HeroItem,
  type HeroMood,
  type HeroSlot,
} from '~/features/hero/composables/useHeroAvatar';
import { usePlayerStore } from '~/stores/player';
import { useWellbeingStore } from '~/stores/wellbeing';
import { openWellbeingLog } from '~/composables/ui/useWellbeingDialog';
import { askConfirm } from '~/composables/ui/useConfirm';

const SLOT_LABEL: Record<HeroSlot, string> = { arma: 'Arma', capa: 'Capa', familiar: 'Familiar' };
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
const wellbeing = useWellbeingStore();

const energyLabel = computed(() => {
  const e = wellbeing.energia;
  const word =
    e < 0.3 ? 'exausto' : e < 0.45 ? 'cansado' : e > 0.8 ? 'disposto' : e > 0.65 ? 'animado' : 'ok';
  return `${Math.round(e * 100)} de 100 (${word})`;
});
async function clearLogs() {
  const ok = await askConfirm({
    title: 'Apagar os registros?',
    message:
      'Peso, exercício e energia deste navegador serão apagados, e o corpo do herói volta ao desenho.',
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

// Por enquanto todo item do manifesto aparece; quando o inventário da fase 6 chegar, filtra pelo que o jogador tem
const itemsBySlot = computed(() => {
  const by = {} as Record<HeroSlot, HeroItem[]>;
  for (const slot of HERO_SLOTS) by[slot] = HERO_ITEMS.filter((i) => i.slot === slot);
  return by;
});

function toggle(slot: HeroSlot, itemId: string) {
  if (player.equipped[slot] === itemId) player.unequip(slot);
  else player.equip(itemId);
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') player.closeSheet();
}

watch(
  () => player.isSheetOpen,
  async (open) => {
    if (typeof document === 'undefined') return;
    if (open) {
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
  gap: 1.1rem;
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

.slots {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.slot {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.slot-name {
  width: 4.5rem;
  flex-shrink: 0;
  font-size: 0.8rem;
  color: var(--ink-soft);
}

.slot-items {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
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

.slot-item.is-equipped {
  border-style: solid;
  border-color: hsl(38, 70%, 35%);
  background: linear-gradient(180deg, hsl(45, 85%, 70%), hsl(40, 75%, 55%));
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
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

@media (max-width: 640px) {
  .hero-sheet-overlay {
    padding: 0.75rem;
  }
  .hero-sheet {
    grid-template-columns: 1fr;
    padding: 1.2rem;
  }
  .sheet-portrait {
    width: min(220px, 70%);
    justify-self: center;
  }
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
