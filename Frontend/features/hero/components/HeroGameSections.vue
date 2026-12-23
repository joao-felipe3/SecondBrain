<template>
  <!--
    O jogo da Fase 6 dentro da ficha do herói (decisão de 05/12/2026: uma ficha só). Tudo vem do snapshot do personagem
    (`useCharacter`): vida, moedas, streak, missões, conquistas, vitórias pequenas, sorte e ruído. O nível, o XP e o
    check-in ficam no topo da ficha, com o retrato.
  -->
  <div v-if="character" class="game-sections">
    <section v-if="show('today')" aria-labelledby="hero-vitals-title">
      <h3 id="hero-vitals-title" class="section-title">Vida e moedas</h3>
      <div class="vitals">
        <div class="vital">
          <div
            class="bar is-hp"
            role="progressbar"
            aria-label="Vida"
            aria-valuemin="0"
            :aria-valuemax="character.maxHp"
            :aria-valuenow="character.hp"
          >
            <span :style="{ width: `${hpPercent(character)}%` }"></span>
          </div>
          <p class="caption">
            Vida {{ character.hp }}/{{ character.maxHp }}
            <span v-if="character.modifiers?.includes('gentle')"> · modo Gentil (sem perdas)</span>
          </p>
        </div>
        <div class="coins">
          <span class="coins-value" :aria-label="`${character.coins} moedas`"
            >💰 {{ character.coins }}</span
          >
          <NuxtLink to="/shop" class="shop-link" @click="emit('navigate')">Loja</NuxtLink>
        </div>
      </div>
      <p v-if="character.streak" class="caption">
        {{ character.streak.current }} {{ character.streak.current === 1 ? 'dia' : 'dias' }} seguidos de
        ação · melhor {{ character.streak.best }} · {{ freezesText }}
      </p>

      <HeroClassSelector />

      <DurabilityPanel
        v-if="durabilityState?.enabled"
        :state="durabilityState"
        :busy="durabilityBusy"
        compact
        :hide-debt="help !== null"
        @sleep="recordSleep"
        @bypass="bypassDurability"
      />

      <!-- transparência da sorte (item 18): sempre visível quando o sorteio está ligado -->
      <p v-if="character.variableRewards" class="note">
        Recompensas aleatórias ligadas (faixa {{ character.variableRewards.label }}): cerca de
        {{ Math.round(character.variableRewards.chance * 100) }}% das conclusões rendem um bônus.
      </p>

      <!-- aviso de ruído (item 24, opt-in): muitas triviais hoje; sugere uma missão profunda -->
      <div v-if="character.noise?.warning" class="callout is-noise" role="status">
        <p>
          Isso está virando ruído: {{ character.noise.trivialsToday }} tarefas triviais hoje, cada uma
          rendendo menos.
        </p>
        <p v-if="character.noise.suggestion">
          Que tal uma missão profunda? <strong>{{ character.noise.suggestion.name }}</strong>
          <button type="button" class="mini-btn" @click="startSuggestion">Encarar agora</button>
        </p>
        <WhyLink id="noise" />
      </div>

      <!-- modo vitórias pequenas (item 20): oferta opt-in depois de dias difíceis -->
      <div v-if="character.smallWins?.active" class="callout is-wins" role="status">
        <p>
          Modo vitórias pequenas ligado {{ untilLabel(character.smallWins.until) }}: missões fáceis e
          tarefas fáceis valendo o dobro.
        </p>
        <button type="button" class="mini-btn" @click="stopSmallWins()">Encerrar agora</button>
      </div>
      <div
        v-else-if="character.smallWins?.offered && help === 'small-wins'"
        class="callout is-wins"
        role="status"
      >
        <p>
          Os últimos dias foram difíceis. Quer ligar o modo vitórias pequenas? Missões bem fáceis e
          tarefas fáceis valendo o dobro, por um tempo.
        </p>
        <div class="actions">
          <button
            v-for="hours in character.smallWins.durations"
            :key="hours"
            type="button"
            class="mini-btn"
            @click="startSmallWins(hours)"
          >
            {{ hours }} h
          </button>
          <button type="button" class="mini-btn is-quiet" @click="stopSmallWins()">Agora não</button>
          <WhyLink id="small-wins" />
        </div>
      </div>
    </section>

    <!-- missões do dia e da semana (item 10): sugestões, nunca obrigatórias -->
    <section v-if="character.missions && show('missions')" aria-labelledby="hero-missions-title">
      <h3 id="hero-missions-title" class="section-title">Missões</h3>
      <div v-for="group in missionGroups" :key="group.title" class="mission-group">
        <p class="group-title">{{ group.title }}</p>
        <ul class="missions">
          <li
            v-for="mission in group.items"
            :key="mission.id"
            class="mission"
            :class="{ 'is-done': mission.done }"
          >
            <span class="mission-name">{{ mission.title }}</span>
            <span class="mission-progress">
              {{ mission.done ? '✓' : `${mission.current}/${mission.target}` }}
            </span>
            <small>+{{ mission.xp }} XP · +{{ mission.coins }} moedas</small>
          </li>
        </ul>
      </div>
    </section>

    <!-- conquistas por evidência (item 8) -->
    <section
      v-if="character.achievements?.length && show('achievements')"
      aria-labelledby="hero-achievements-title"
    >
      <details class="achievements" :open="part === 'achievements' || undefined">
        <summary id="hero-achievements-title" class="section-title">
          Conquistas ({{ unlockedCount }}/{{ character.achievements.length }})
        </summary>
        <ul>
          <li
            v-for="achievement in character.achievements"
            :key="achievement.id"
            class="achievement"
            :class="{ 'is-locked': !achievement.unlocked }"
          >
            <UiRibbonMedal
              :color="achievement.unlocked ? 'gold' : 'blue'"
              size="sm"
              :icon="achievement.unlocked ? '★' : '·'"
            />
            <span>
              <strong>{{ achievement.name }}</strong>
              <small>
                {{ achievement.description }}
                <template v-if="!achievement.unlocked">
                  ({{ achievement.current }}/{{ achievement.target }})
                </template>
              </small>
            </span>
          </li>
        </ul>
      </details>
    </section>

    <!-- tudo o que mexeu no personagem, perdas de vida incluídas (os "Últimos ganhos" só mostram XP) -->
    <section v-if="show('history')" aria-label="Histórico do jogo">
      <details class="history" @toggle="onHistoryToggle">
        <summary class="section-title">Histórico (ganhos e perdas)</summary>
        <p v-if="!history.length" class="caption">Nada registrado ainda.</p>
        <ul v-else>
          <li v-for="(entry, index) in history" :key="entry._id ?? index">
            <strong>{{ deltaLabel(entry.deltas) || '—' }}</strong>
            <span>{{ entry.explanation.join(' · ') }}</span>
          </li>
        </ul>
      </details>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useHelpOffer } from '~/composables/useHelpOffer';
import UiRibbonMedal from '~/components/ui/diegetic/UiRibbonMedal.vue';
import DurabilityPanel from '~/features/durability/components/DurabilityPanel.vue';
import HeroClassSelector from '~/features/hero/components/HeroClassSelector.vue';
import { currentCharacter, useCharacter } from '~/composables/useCharacter';
import { useDurability } from '~/composables/useDurability';
import { playTask } from '~/composables/usePlayTask';
import { notify } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';
import { deltaLabel, hpPercent, untilLabel, type LedgerEntryView } from '~/composables/utils/character';

/** Num dia ruim, uma oferta por vez: as outras esperam a da vez ser resolvida. */
const { help } = useHelpOffer();

/**
 * `part`: mostra só um pedaço (a ficha usa uma aba por pedaço, para não precisar rolar). Sem `part`, mostra tudo.
 */
const props = defineProps<{ part?: 'today' | 'missions' | 'achievements' | 'history' }>();
const show = (part: string) => !props.part || props.part === part;

/** `navigate`: o usuário saiu da ficha (Loja, foco na missão sugerida); quem monta fecha a ficha. */
const emit = defineEmits<{ navigate: [] }>();

// leitura sem rede; as ações pegam a API na hora (a ficha também monta onde ela não existe, como nos testes)
const character = currentCharacter;
const startSmallWins = (hours: number) => useCharacter().startSmallWins(hours);
const stopSmallWins = () => useCharacter().stopSmallWins();
const {
  state: durabilityState,
  busy: durabilityBusy,
  recordSleep,
  bypass: bypassDurability,
} = useDurability();
const taskStore = useTaskStore();

const freezesText = computed(() => {
  const streak = character.value?.streak;
  if (!streak?.freezesPerMonth) return 'sem congelamentos';
  return streak.freezesLeft === 1
    ? '1 congelamento no mês'
    : `${streak.freezesLeft} congelamentos no mês`;
});

const missionGroups = computed(() => [
  {
    title: character.value?.smallWins?.active ? 'Do dia (fáceis)' : 'Do dia',
    items: character.value?.missions?.daily ?? [],
  },
  { title: 'Da semana', items: character.value?.missions?.weekly ?? [] },
]);

const unlockedCount = computed(
  () => (character.value?.achievements ?? []).filter((a) => a.unlocked).length,
);

/** "Encarar agora": começa um foco na missão profunda sugerida. */
function startSuggestion() {
  const suggestion = character.value?.noise?.suggestion;
  if (!suggestion) return;
  const task = taskStore.tasks.find((t) => (t._id ?? t.id) === suggestion.id) ?? {
    _id: suggestion.id,
    name: suggestion.name,
  };
  if (playTask(task) === 'busy') notify('Já há um foco em andamento: termine ou pare antes.', 'info');
  else emit('navigate');
}

const history = ref<LedgerEntryView[]>([]);
async function onHistoryToggle(event: Event) {
  if ((event.target as HTMLDetailsElement | null)?.open) {
    history.value = await useCharacter().fetchLedger(10);
  }
}
</script>

<style scoped>
.game-sections {
  display: contents;
}

.vitals {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1rem;
}

.vital {
  flex: 1 1 12rem;
}

.bar {
  height: 0.6rem;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(92, 58, 30, 0.18);
  box-shadow: inset 0 1px 2px rgba(40, 14, 4, 0.35);
}

.bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  transition: width 0.6s ease;
}

.bar.is-hp span {
  background: linear-gradient(90deg, hsl(355, 60%, 36%), hsl(5, 70%, 50%));
}

.caption,
.note {
  margin: 0.25rem 0 0;
  font-size: 0.85rem;
  opacity: 0.85;
}

.note {
  font-style: italic;
}

.coins {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.coins-value {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.15rem;
  font-weight: 800;
}

.shop-link {
  padding: 0.2rem 0.65rem;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 5px;
  color: #fff3d6;
  background: linear-gradient(180deg, hsl(40, 60%, 36%), hsl(36, 62%, 26%));
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.82rem;
  font-weight: 700;
  text-decoration: none;
}

.shop-link:hover,
.shop-link:focus-visible {
  filter: brightness(1.1);
}

.callout {
  margin-top: 0.5rem;
  padding: 0.5rem 0.7rem;
  font-size: 0.88rem;
}

.callout p {
  margin: 0 0 0.35rem;
}

.callout.is-noise {
  border-left: 3px solid hsl(36, 75%, 42%);
  background: rgba(180, 120, 30, 0.12);
}

.callout.is-wins {
  border-left: 3px solid hsl(145, 45%, 32%);
  background: rgba(40, 120, 70, 0.1);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.mini-btn {
  min-height: 2rem;
  padding: 0.15rem 0.7rem;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 5px;
  background: rgba(255, 248, 230, 0.7);
  color: inherit;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.mini-btn.is-quiet {
  font-weight: 400;
  background: transparent;
}

.group-title {
  margin: 0.3rem 0 0.15rem;
  font-weight: 700;
  font-size: 0.85rem;
}

.missions,
.achievements ul,
.history ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.mission {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0 0.5rem;
  padding: 0.25rem 0;
  border-bottom: 1px dotted rgba(92, 58, 30, 0.35);
  font-size: 0.88rem;
}

.mission small {
  grid-column: 1 / -1;
  opacity: 0.8;
}

.mission-progress {
  font-weight: 700;
}

.mission.is-done .mission-name {
  text-decoration: line-through;
  opacity: 0.75;
}

.achievements summary,
.history summary {
  cursor: pointer;
}

/* aberta numa aba só dela: duas colunas, sem rolar */
.achievements[open] ul {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 1rem;
}

.achievement {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.3rem 0;
  border-bottom: 1px dotted rgba(92, 58, 30, 0.35);
  font-size: 0.88rem;
}

.achievement span {
  display: flex;
  flex-direction: column;
}

.achievement small {
  opacity: 0.8;
}

.achievement.is-locked {
  opacity: 0.6;
}

.history li {
  display: flex;
  flex-direction: column;
  padding: 0.25rem 0;
  border-bottom: 1px dotted rgba(92, 58, 30, 0.35);
  font-size: 0.85rem;
}

.history li span {
  opacity: 0.8;
}
</style>
