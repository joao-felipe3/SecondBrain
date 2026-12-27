<template>
  <!-- Tudo o que mexeu no personagem, ganhos e perdas numa lista só. Sem o razão, valem os últimos ganhos de XP. -->
  <section aria-labelledby="hero-ledger-title">
    <div class="section-head">
      <h3 id="hero-ledger-title" class="section-title">Ganhos e perdas</h3>
      <span v-if="player.totalXp" class="note">{{ player.totalXp }} XP no total</span>
    </div>
    <ul v-if="rows.length" class="ledger">
      <li v-for="row in rows" :key="row.key">
        <span>{{ row.text }}</span>
        <strong :class="{ 'is-loss': row.loss }">{{ row.delta }}</strong>
        <small class="day">{{ row.day }}</small>
        <small v-if="row.why" class="why">{{ row.why }}</small>
      </li>
    </ul>
    <p v-else-if="loaded" class="note">
      Conclua uma tarefa ou um pomodoro de foco para o herói ganhar experiência.
    </p>
    <p v-else class="note" role="status">Carregando…</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useCharacter } from '~/composables/useCharacter';
import { deltaLabel, type LedgerEntryView } from '~/composables/utils/character';
import { dayKey, todayKey } from '~/composables/utils/dayKeys';
import { dayName } from '~/composables/utils/waiting';
import { usePlayerStore } from '~/stores/player';
import { useTaskStore } from '~/stores/task';

/** Nomes para os ganhos sem texto: o tipo do lançamento do razão e os nomes antigos do herói. */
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
const taskStore = useTaskStore();
const entries = ref<LedgerEntryView[]>([]);
const loaded = ref(false);
onMounted(async () => {
  // oito linhas, mesmo com os motivos embaixo, cabem na página das conquistas
  entries.value = await useCharacter().fetchLedger(8);
  loaded.value = true;
});

const taskNames = computed(
  () => new Map(taskStore.tasks.map((task) => [String(task._id ?? task.id), task.name])),
);
/** "Tarefa concluída: Revisar as referências"; sem a tarefa na mão, ou com a frase já completa, só a frase. */
function whatOf({ explanation: [what = ''], source, meta }: LedgerEntryView) {
  const name = taskNames.value.get(meta?.taskId ?? source?.refId ?? '');
  return name && !what.includes(':') ? `${what}: ${name}` : what;
}

const rows = computed(() => {
  const today = todayKey();
  if (entries.value.length) {
    return entries.value.map((entry, index) => ({
      key: entry._id ?? String(index),
      delta: deltaLabel(entry.deltas) || 'sem mudança',
      loss: entry.deltas.hp < 0,
      text: whatOf(entry),
      why: entry.explanation.slice(1).join(' · '),
      day: entry.dayKey ? dayName(entry.dayKey, today) : '',
    }));
  }
  if (!loaded.value) return [];
  return player.recent.map((gain) => ({
    key: `${gain.source}:${gain.sourceId}`,
    delta: `+${gain.amount} XP`,
    loss: false,
    text: gain.label || SOURCE_LABEL[gain.source] || '',
    why: '',
    day: dayName(dayKey(new Date(gain.at)), today),
  }));
});
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.ledger {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* como num extrato: o que aconteceu à esquerda, quanto e quando à direita */
.ledger li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 2.9rem;
  gap: 0 0.75rem;
  padding: 0.2rem 0;
  font-size: 0.875rem;
  line-height: 1.35;
  break-inside: avoid;
}

.ledger li + li {
  border-top: 1px solid rgba(92, 58, 30, 0.14);
}

.ledger strong {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.ledger strong.is-loss {
  color: hsl(4, 70%, 32%);
}

.ledger small {
  font-size: 0.78rem;
  color: var(--ink-soft);
}

.ledger .day {
  text-align: right;
}

.ledger .why {
  grid-column: 1 / -1;
}

/* celular: o quanto e o quando em cima, e o que aconteceu com a linha inteira */
html.is-phone .ledger li {
  grid-template-columns: minmax(0, 1fr) auto;
  padding: 0.45rem 0;
}

html.is-phone .ledger li > span {
  grid-row: 2;
  grid-column: 1 / -1;
}
</style>
