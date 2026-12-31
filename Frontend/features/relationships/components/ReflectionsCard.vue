<template>
  <article class="profile-card">
    <div class="cycle-impact-head">
      <h3>🪞 Reflexões &amp; Visão de fora (Itens 14, 29–31)</h3>
      <div class="training-days-pills">
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': mode === 'weekly' }"
          data-mode="weekly"
          @click="mode = 'weekly'"
        >
          🌱 Semanal (3 min)
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': mode === 'my_side' }"
          data-mode="my_side"
          @click="mode = 'my_side'"
        >
          💭 Meu lado
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': mode === 'after_fight' }"
          data-mode="after_fight"
          @click="mode = 'after_fight'"
        >
          🕊️ Visão de fora (7 min)
        </button>
      </div>
    </div>

    <!-- Reflexão semanal opcional (3 min) + Revisão de Gratidão específica (Itens 14 e 29) -->
    <form v-if="mode === 'weekly'" class="review-form" @submit.prevent="submitWeekly">
      <p class="kitchen-muted">
        Opcional e sem cobrança — 3 minutos para notar o que foi bom, revisar gratidões e clarear o que
        você quer dizer com suas próprias palavras.
      </p>

      <div v-if="gratitudeItems.length > 0" class="cycle-sync-block" data-weekly-gratitude="true">
        <h4>💛 Gratidão específica da semana (Item 14 — sem frases prontas)</h4>
        <ul class="peri-workout-list">
          <li v-for="g in gratitudeItems" :key="g.id" class="peri-workout-item">
            <div>
              <strong>{{ g.title }}</strong>
              <span class="kitchen-muted">
                · {{ g.thanked ? '✅ Já agradeci' : 'Ainda não agradeci' }}
              </span>
            </div>
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-weekly-thank="g.id"
              @click="emit('toggle-gratitude-thanked', g.id, !g.thanked)"
            >
              {{ g.thanked ? 'Desmarcar' : 'Já agradeci' }}
            </button>
          </li>
        </ul>
      </div>

      <label>
        <span>1. O que foi bom nesta semana?</span>
        <textarea v-model="weekly.whatWasGood" rows="2" class="kitchen-input" data-input="weekly-good" />
      </label>
      <label>
        <span>2. O que ela comentou que merece atenção?</span>
        <textarea
          v-model="weekly.whatSheMentioned"
          rows="2"
          class="kitchen-input"
          data-input="weekly-mentioned"
        />
      </label>
      <label>
        <span>3. O que eu quero dizer a ela?</span>
        <textarea
          v-model="weekly.whatToSayToHer"
          rows="2"
          class="kitchen-input"
          data-input="weekly-say"
        />
      </label>

      <button
        type="submit"
        class="kitchen-btn is-primary is-sm"
        :disabled="busy"
        data-action="save-weekly"
      >
        Guardar reflexão semanal
      </button>
    </form>

    <!-- Meu lado (Item 30 — nunca lista de defeitos dela) -->
    <form v-else-if="mode === 'my_side'" class="review-form" @submit.prevent="submitMySide">
      <p class="kitchen-muted">
        Espaço para organizar <strong>seu lado</strong> — o que você sente, do que precisa e o que quer
        conversar. Critério do diário: <em>eu ficaria tranquilo se ela lesse?</em> (nunca lista de
        defeitos).
      </p>
      <label>
        <span>O que eu sinto</span>
        <textarea v-model="mySide.whatIFeel" rows="2" class="kitchen-input" data-input="myside-feel" />
      </label>
      <label>
        <span>Do que eu preciso</span>
        <textarea v-model="mySide.whatINeed" rows="2" class="kitchen-input" data-input="myside-need" />
      </label>
      <label>
        <span>O que eu quero conversar</span>
        <textarea
          v-model="mySide.whatIWantToTalk"
          rows="2"
          class="kitchen-input"
          data-input="myside-talk"
        />
      </label>
      <button
        type="submit"
        class="kitchen-btn is-primary is-sm"
        :disabled="busy"
        data-action="save-myside"
      >
        Guardar "Meu lado"
      </button>
    </form>

    <!-- Depois de uma briga: visão de fora (7 min) — só após esfriar (Item 31) -->
    <form v-else class="review-form" @submit.prevent="submitAfterFight">
      <p class="kitchen-muted">
        Exercício de ~7 minutos sem placar nem veredito. Só faça depois que o calor do momento passar.
      </p>

      <label class="kitchen-checkbox">
        <input v-model="afterFight.cooledDown" type="checkbox" data-toggle="cooled-down" />
        <span><strong>Já esfriou um pouco</strong> — consigo olhar a situação com mais calma agora</span>
      </label>

      <template v-if="afterFight.cooledDown">
        <label>
          <span>1. Os fatos (o que aconteceu, sem interpretações)</span>
          <textarea v-model="afterFight.facts" rows="2" class="kitchen-input" data-input="fight-facts" />
        </label>
        <label>
          <span>2. Como alguém que quer o bem dos dois contaria esta história?</span>
          <textarea
            v-model="afterFight.neutralObserverView"
            rows="2"
            class="kitchen-input"
            data-input="fight-observer"
          />
        </label>
        <label>
          <span>3. O que pode atrapalhar pensar assim na próxima vez?</span>
          <textarea
            v-model="afterFight.obstaclesNextTime"
            rows="2"
            class="kitchen-input"
            data-input="fight-obstacles"
          />
        </label>
        <label>
          <span>4. O que eu quero perguntar a ela?</span>
          <textarea
            v-model="afterFight.whatToAskHer"
            rows="2"
            class="kitchen-input"
            data-input="fight-ask"
          />
        </label>
        <button
          type="submit"
          class="kitchen-btn is-primary is-sm"
          :disabled="busy"
          data-action="save-after-fight"
        >
          Guardar visão de fora
        </button>
      </template>
      <p v-else class="slot-routine-hint" data-cooldown-hint="true">
        ⏸️ Se ainda estiver no calor do momento, vale respirar, beber água e voltar depois. Marque acima
        quando sentir que esfriou.
      </p>
    </form>

    <div v-if="reflections.length > 0" class="review-history" data-reflections-list="true">
      <h4>📜 Registros recentes ({{ reflections.length }})</h4>
      <ul class="peri-workout-list">
        <li v-for="r in reflections" :key="r.id" class="peri-workout-item">
          <div>
            <strong>{{ REFLECTION_KIND_LABELS[r.kind] }}</strong>
            <span class="kitchen-muted"> · {{ formatShortDate(r.date) }}</span>
            <p v-for="[label, text] in answersOf(r)" :key="label" class="kitchen-muted">
              <strong>{{ label }}:</strong> {{ text }}
            </p>
          </div>
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            @click="emit('delete-reflection', r.id)"
          >
            Remover
          </button>
        </li>
      </ul>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import type { CareItemView } from '../care-gifts.types';
import { REFLECTION_KIND_LABELS, type ReflectionKind, type ReflectionView } from '../journal.types';
import { useAfterSave } from '../composables/useAfterSave';

const props = defineProps<{
  personId: string;
  reflections: ReflectionView[];
  careItems: CareItemView[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-reflection': [payload: Record<string, unknown>];
  'delete-reflection': [id: string];
  'toggle-gratitude-thanked': [careId: string, thanked: boolean];
}>();

const afterSave = useAfterSave();
const mode = ref<ReflectionKind>('weekly');
const weekly = reactive({ whatWasGood: '', whatSheMentioned: '', whatToSayToHer: '' });
const mySide = reactive({ whatIFeel: '', whatINeed: '', whatIWantToTalk: '' });
const afterFight = reactive({
  cooledDown: false,
  facts: '',
  neutralObserverView: '',
  obstaclesNextTime: '',
  whatToAskHer: '',
});

/** As gratidões dos últimos sete dias. */
const gratitudeItems = computed(() => {
  const weekAgo = Date.now() - 7 * 86_400_000;
  return props.careItems.filter(
    (c) => c.kind === 'gratitude' && new Date(c.createdAt).getTime() >= weekAgo,
  );
});

const QUESTIONS: Record<ReflectionKind, Array<[string, keyof ReflectionView]>> = {
  weekly: [
    ['O que foi bom', 'whatWasGood'],
    ['O que ela comentou', 'whatSheMentioned'],
    ['O que quero dizer', 'whatToSayToHer'],
  ],
  my_side: [
    ['O que sinto', 'whatIFeel'],
    ['Do que preciso', 'whatINeed'],
    ['O que quero conversar', 'whatIWantToTalk'],
  ],
  after_fight: [
    ['Os fatos', 'facts'],
    ['Visão de fora', 'neutralObserverView'],
    ['O que pode atrapalhar', 'obstaclesNextTime'],
    ['O que quero perguntar', 'whatToAskHer'],
  ],
};

/** Tudo o que foi respondido, e não só o primeiro campo. */
const answersOf = (r: ReflectionView): Array<[string, string]> =>
  QUESTIONS[r.kind]
    .map(([label, field]): [string, string] => [label, String(r[field] ?? '')])
    .filter(([, text]) => text.trim() !== '');

function submitWeekly() {
  emit('create-reflection', {
    personId: props.personId,
    kind: 'weekly',
    ...weekly,
    reviewedGratitudeIds: gratitudeItems.value.map((g) => g.id),
  });
  afterSave(() => {
    weekly.whatWasGood = '';
    weekly.whatSheMentioned = '';
    weekly.whatToSayToHer = '';
  });
}

function submitMySide() {
  emit('create-reflection', { personId: props.personId, kind: 'my_side', ...mySide });
  afterSave(() => {
    mySide.whatIFeel = '';
    mySide.whatINeed = '';
    mySide.whatIWantToTalk = '';
  });
}

function submitAfterFight() {
  if (!afterFight.cooledDown) return;
  emit('create-reflection', { personId: props.personId, kind: 'after_fight', ...afterFight });
  afterSave(() => {
    afterFight.cooledDown = false;
    afterFight.facts = '';
    afterFight.neutralObserverView = '';
    afterFight.obstaclesNextTime = '';
    afterFight.whatToAskHer = '';
  });
}
</script>
