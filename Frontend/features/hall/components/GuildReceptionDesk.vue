<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="isOpen" class="guild-reception-overlay" @click.self="close">
        <!-- a folha do balcão, ampliada: o contêiner leva a sombra, o papel leva o recorte rasgado -->
        <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
          <div class="sheet-paper">
            <span class="sheet-roll" aria-hidden="true"></span>

            <button
              ref="closeBtn"
              type="button"
              class="close-seal-btn"
              title="Fechar a folha"
              aria-label="Fechar a folha"
              @click="close"
            >
              <UiWaxSeal color="red" size="sm" icon="✕" interactive />
            </button>

            <header class="sheet-header">
              <p class="sheet-kicker">Balcão da Guilda</p>
              <h2 id="sheet-title" class="sheet-title">Registro do Aventureiro</h2>
              <svg class="flourish" viewBox="0 0 200 16" aria-hidden="true">
                <path d="M4 8h70M126 8h70M74 8c6 0 9-6 15-3M126 8c-6 0-9 6-15 3" />
                <path class="flourish-gem" d="M100 2l6 6-6 6-6-6z" />
              </svg>
            </header>

            <div v-if="gameOn" class="streak">
              <span class="streak-ring">
                <svg class="streak-flame" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M12 2.5c1.2 3.4 4.8 5.4 4.8 10a4.8 4.8 0 0 1-9.6 0c0-2.3 1.1-3.6 2.3-4.6.1 2.2 1 3.4 2.3 3.6-.3-3.4-.9-5.7.2-9z"
                  />
                </svg>
                <span class="streak-value">{{ streakDays }}</span>
              </span>
              <span class="streak-caption">
                <strong>{{ streakDays === 1 ? 'Dia de ação' : 'Dias seguidos de ação' }}</strong>
                <span v-if="character?.streak">
                  {{ character.streak.today ? 'Hoje já conta' : 'Uma ação hoje mantém a sequência' }} ·
                  {{ freezesText }}
                </span>
                <span v-else>Consistência do Aventureiro</span>
              </span>
            </div>

            <ul class="ledger">
              <li v-for="row in ledgerRows" :key="row.label" class="ledger-row">
                <span class="ledger-icon" :class="`tone-${row.tone}`">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="row.icon" /></svg>
                </span>
                <span class="ledger-text">
                  <span class="ledger-label">{{ row.label }}</span>
                  <span class="ledger-sub">{{ row.sub }}</span>
                </span>
                <span class="ledger-leader" aria-hidden="true"></span>
                <span class="ledger-value">{{ row.value }}</span>
              </li>
            </ul>

            <!-- XP e nível vêm do snapshot do personagem (Fase 6), não de uma conta local -->
            <div v-if="gameOn" class="xp-ribbon">
              <span class="xp-label">
                {{ player.synced ? `Nível ${player.level}` : 'Experiência acumulada' }}
                <small v-if="character && character.status !== 'active'" class="xp-status">
                  · {{ STATUS_LABELS[character.status] }}
                </small>
              </span>
              <span class="xp-value">{{ player.synced ? totalXp : '—' }} <small>XP</small></span>
            </div>

            <nav class="sheet-actions" aria-label="Atalhos do registro">
              <NuxtLink to="/tasks" class="sheet-btn btn-primary" @click="close">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.scroll" /></svg>
                <span>Consultar Mural de Contratos</span>
              </NuxtLink>
              <NuxtLink to="/projects" class="sheet-btn btn-secondary" @click="close">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.books" /></svg>
                <span>Explorar Arquivos de Projetos</span>
              </NuxtLink>
            </nav>

            <blockquote class="motto">
              “Cada contrato selado fortalece as pedras deste salão.”
              <cite>— Mestre da Guilda</cite>
            </blockquote>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useUiGuildStore } from '~/stores/uiGuild';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { usePlayerStore } from '~/stores/player';
import UiWaxSeal from '~/components/ui/diegetic/UiWaxSeal.vue';
import { useGameOn } from '~/composables/useGameSwitch';
import { useCharacter } from '~/composables/useCharacter';
import { STATUS_LABELS } from '~/composables/utils/character';
import { isOutOfPlay } from '~/composables/utils/waiting';
import { isStatus } from '~/composables/utils/taskStatus';

/** ícones desenhados a pena (traço, viewBox 24) */
const ICONS = {
  scroll:
    'M7 4h10a2 2 0 0 1 2 2v12M7 4a2 2 0 0 0-2 2v1.5h2M7 4v14a2 2 0 0 0 2 2h9a2 2 0 0 0 1-3.7M10 9h6M10 12h6M10 15h4',
  swords:
    'M5 4l10.5 10.5M19 4L8.5 14.5M13.5 16.5l4-4M6.5 12.5l4 4M16 16l3 3M8 16l-3 3M5 4v3M5 4h3M19 4v3M19 4h-3',
  books: 'M4.5 4.5h3.5v15H4.5zM9 6.5h3.5v13H9zM13.6 6l3.3-.9 3.6 13.6-3.3.9zM3 19.5h18',
  hourglass:
    'M7 3.5h10M7 20.5h10M8 3.5c0 4 4 5 4 8.5s-4 4.5-4 8.5M16 3.5c0 4-4 5-4 8.5s4 4.5 4 8.5M10 18h4',
} as const;

const uiGuildStore = useUiGuildStore();
const taskStore = useTaskStore();
const projectStore = useProjectStore();

const isOpen = computed(() => uiGuildStore.isReceptionOpen);
// o Registro do balcão: os números das tarefas, o streak e o XP do herói. A ficha completa (vida, moedas, missões,
// conquistas) é a do herói, aberta pelo medalhão do estandarte (uma ficha só, 05/12/2026).
const { snapshot: character, refreshCharacter } = useCharacter();
const gameOn = useGameOn();
const player = usePlayerStore();
const closeBtn = ref<HTMLButtonElement | null>(null);

function close() {
  uiGuildStore.closeReceptionModal();
}

// Esc fecha a folha (e o foco vai para o botão de fechar, para o teclado não ficar perdido na cena)
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') close();
}
watch(isOpen, async (open) => {
  if (typeof document === 'undefined') return;
  if (open) {
    // a folha sempre mostra o personagem atualizado (o XP entra pelo servidor, depois de cada conclusão)
    void refreshCharacter();
    void player.load();
    document.addEventListener('keydown', onKeydown);
    await nextTick();
    closeBtn.value?.focus();
  } else {
    document.removeEventListener('keydown', onKeydown);
  }
});

// Métricas Computadas
const completedTasksCount = computed(
  () => taskStore.tasks.filter((t) => isStatus(t, 'done', 'completed')).length,
);

const activeTasksCount = computed(
  () => taskStore.tasks.filter((t) => isStatus(t, 'doing', 'in_progress') && !isOutOfPlay(t)).length,
);

const todoTasksCount = computed(
  () => taskStore.tasks.filter((t) => isStatus(t, 'todo', 'pending') && !isOutOfPlay(t)).length,
);

const totalProjectsCount = computed(() => projectStore.goalProjects.length);

// o mesmo XP do herói (servidor: tarefas concluídas e pomodoros), não uma conta própria do balcão
const totalXp = computed(() => player.totalXp);

/** Streak do personagem (fonte única no servidor); sem ele, o dos hábitos, e nunca um número inventado. */
const streakDays = computed(
  () => character.value?.streak?.current ?? taskStore.habitsDashboard?.streaksOver7Days ?? 0,
);
const freezesText = computed(() => {
  const left = character.value?.streak?.freezesLeft ?? 0;
  if (!character.value?.streak?.freezesPerMonth) return 'sem congelamentos';
  return left === 1 ? '1 congelamento no mês' : `${left} congelamentos no mês`;
});

const ledgerRows = computed(() => [
  {
    label: 'Contratos Cumpridos',
    sub: 'Selados e arquivados',
    value: completedTasksCount.value,
    icon: ICONS.scroll,
    tone: 'green',
  },
  {
    label: 'Missões em Andamento',
    sub: 'Aventureiros em campo',
    value: activeTasksCount.value,
    icon: ICONS.swords,
    tone: 'red',
  },
  {
    label: 'No Mural de Espera',
    sub: 'Aguardando um herói',
    value: todoTasksCount.value,
    icon: ICONS.hourglass,
    tone: 'amber',
  },
  {
    label: 'Projetos Registrados',
    sub: 'Biblioteca de Arquivos',
    value: totalProjectsCount.value,
    icon: ICONS.books,
    tone: 'blue',
  },
]);
</script>

<style scoped>
.guild-reception-overlay {
  --ink: hsl(25, 45%, 16%);
  --ink-soft: hsl(25, 28%, 36%);
  --ink-faint: rgba(92, 58, 30, 0.35);
  --gilt-dark: hsl(38, 65%, 34%);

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

/* ===================== A FOLHA ===================== */
.sheet {
  position: relative;
  width: min(560px, 100%);
  max-height: 100%;
  filter: drop-shadow(0 22px 28px rgba(0, 0, 0, 0.7));
  transform: rotate(-0.8deg);
}

.sheet-paper {
  position: relative;
  max-height: calc(100vh - 3rem);
  overflow-y: auto;
  padding: 2.2rem 2rem 2.6rem;
  color: var(--ink);
  font-family: var(--font-guild-body, sans-serif);
  background:
    radial-gradient(circle at 16% 84%, rgba(150, 100, 45, 0.12) 0 40px, transparent 90px),
    radial-gradient(circle at 86% 10%, rgba(150, 100, 45, 0.09) 0 30px, transparent 80px),
    radial-gradient(ellipse at 50% 40%, hsl(40, 64%, 90%) 0%, hsl(36, 48%, 78%) 100%);
  /* borda de baixo rasgada, como a das notificações */
  clip-path: polygon(
    0 0,
    100% 0,
    100% 97%,
    94% 100%,
    86% 98%,
    78% 100%,
    69% 97.5%,
    60% 100%,
    51% 98%,
    42% 100%,
    33% 97.5%,
    24% 100%,
    15% 98%,
    7% 100%,
    0 97%
  );
}

/* o rolo de pergaminho no topo */
.sheet-roll {
  position: absolute;
  inset: 0 0 auto;
  height: 0.7rem;
  background: linear-gradient(180deg, hsl(34, 45%, 60%), hsl(38, 52%, 86%) 55%, hsl(33, 40%, 56%));
  box-shadow: 0 1px 0 rgba(90, 50, 15, 0.45);
}

.close-seal-btn {
  position: absolute;
  top: 1.2rem;
  right: 1rem;
  z-index: 2;
  padding: 0;
  background: none;
  border: none;
  cursor: pointer;
}

.close-seal-btn:focus-visible {
  outline: 2px solid var(--gilt-dark);
  outline-offset: 3px;
  border-radius: 50%;
}

/* ===================== CABEÇALHO ===================== */
.sheet-header {
  text-align: center;
  margin-bottom: 1.1rem;
}

.sheet-kicker {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.78rem;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--ink-soft);
}

.sheet-title {
  margin: 0.15rem 0 0.2rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.7rem;
  font-weight: 700;
  color: var(--ink);
}

.flourish {
  display: block;
  margin: 0 auto;
  width: 150px;
  height: 12px;
  fill: none;
  stroke: var(--gilt-dark);
  stroke-width: 1.2;
  stroke-linecap: round;
}

.flourish-gem {
  fill: var(--gilt-dark);
  stroke: none;
}

/* ===================== CONSISTÊNCIA ===================== */
.streak {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.6rem 0.2rem 1rem;
}

.streak-ring {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 3.6rem;
  height: 3.6rem;
  border-radius: 50%;
  border: 2px solid var(--gilt-dark);
  background: radial-gradient(circle at 35% 30%, hsl(42, 80%, 78%), hsl(36, 60%, 52%));
  box-shadow: inset 0 0 0 3px rgba(255, 245, 210, 0.45);
}

.streak-flame {
  position: absolute;
  top: 0.35rem;
  width: 1.1rem;
  height: 1.1rem;
  fill: hsl(10, 75%, 42%);
}

.streak-value {
  margin-top: 0.9rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.3rem;
  font-weight: 800;
  line-height: 1;
}

.streak-caption {
  display: flex;
  flex-direction: column;
  font-size: 0.85rem;
  color: var(--ink-soft);
}

.streak-caption strong {
  font-size: 1rem;
  color: var(--ink);
}

/* ===================== REGISTROS ===================== */
.ledger {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--ink-faint);
}

.ledger-row {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.6rem 0;
  border-bottom: 1px solid var(--ink-faint);
}

.ledger-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  background: var(--tone, hsl(38, 40%, 70%));
  box-shadow:
    0 1px 2px rgba(40, 14, 4, 0.5),
    inset 0 0 0 1px rgba(0, 0, 0, 0.2);
}

.ledger-icon svg {
  width: 1.15rem;
  height: 1.15rem;
  fill: none;
  stroke: rgba(255, 246, 225, 0.95);
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.tone-green {
  --tone: hsl(145, 55%, 32%);
}
.tone-red {
  --tone: hsl(350, 65%, 38%);
}
.tone-amber {
  --tone: hsl(36, 75%, 42%);
}
.tone-blue {
  --tone: hsl(210, 60%, 38%);
}

.ledger-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ledger-label {
  font-weight: 700;
  font-size: 0.98rem;
}

.ledger-sub {
  font-size: 0.78rem;
  color: var(--ink-soft);
}

/* linha pontilhada que liga o nome ao número, como num livro-razão */
.ledger-leader {
  flex: 1;
  align-self: flex-end;
  margin-bottom: 0.35rem;
  border-bottom: 2px dotted var(--ink-faint);
}

.ledger-value {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.35rem;
  font-weight: 800;
}

.xp-ribbon {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 1rem 0 0;
  padding: 0.55rem 0.9rem;
  border-radius: 4px;
  background: linear-gradient(90deg, rgba(180, 120, 30, 0.22), rgba(180, 120, 30, 0.08));
  border-left: 4px solid var(--gilt-dark);
}

.xp-label {
  font-size: 0.85rem;
  letter-spacing: 0.04em;
  color: var(--ink-soft);
}

.xp-value {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.4rem;
  font-weight: 800;
}

.xp-status {
  font-size: 0.75rem;
  font-style: italic;
}

.xp-value small {
  font-size: 0.7rem;
  letter-spacing: 0.1em;
}

/* ===================== ATALHOS E LEMA ===================== */
.sheet-actions {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 1.2rem;
}

.sheet-btn {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.6rem 0.9rem;
  border-radius: 6px;
  border: 1px solid rgba(60, 30, 10, 0.55);
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.9rem;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
  transition:
    transform 0.15s ease,
    filter 0.15s ease;
}

.sheet-btn svg {
  width: 1.2rem;
  height: 1.2rem;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.sheet-btn:hover,
.sheet-btn:focus-visible {
  transform: translateY(-1px);
  filter: brightness(1.08);
}

.btn-primary {
  color: #fff3d6;
  background: linear-gradient(180deg, hsl(355, 50%, 32%), hsl(355, 55%, 20%));
}

.btn-secondary {
  color: var(--ink);
  background: linear-gradient(180deg, hsl(40, 55%, 84%), hsl(36, 45%, 72%));
}

.motto {
  margin: 1.3rem 0 0;
  text-align: center;
  font-style: italic;
  font-size: 0.9rem;
  color: var(--ink-soft);
}

.motto cite {
  display: block;
  margin-top: 0.2rem;
  font-size: 0.78rem;
  font-style: normal;
}

/* ===================== ENTRADA E SAÍDA ===================== */
/* a folha desce, balança e assenta; sai deslizando para baixo */
.sheet-enter-active {
  transition: opacity 0.25s ease;
}

.sheet-enter-active .sheet {
  animation: sheetDrop 0.6s cubic-bezier(0.25, 0.8, 0.35, 1) both;
}

.sheet-leave-active {
  transition: opacity 0.22s ease;
}

.sheet-leave-active .sheet {
  transition:
    transform 0.22s ease-in,
    opacity 0.22s ease-in;
}

.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}

.sheet-leave-to .sheet {
  transform: translateY(40px) rotate(2deg);
  opacity: 0;
}

@keyframes sheetDrop {
  0% {
    opacity: 0;
    transform: translateY(-60px) rotate(-6deg) scale(0.94);
  }
  50% {
    opacity: 1;
    transform: translateY(4px) rotate(1.2deg) scale(1);
  }
  75% {
    transform: translateY(-2px) rotate(-1.1deg);
  }
  100% {
    transform: translateY(0) rotate(-0.8deg);
  }
}

@media (max-width: 520px) {
  .guild-reception-overlay {
    padding: 0.75rem;
  }

  .sheet-paper {
    padding: 2rem 1.2rem 2.2rem;
  }
}
</style>
