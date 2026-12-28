<template>
  <!-- A ficha de uma recompensa, para cadastrar ou editar. Só grava em "Cadastrar" ou "Salvar". -->
  <ScrollPanel
    :title="reward ? 'Editar recompensa' : 'Nova recompensa'"
    :subtitle="reward?.name"
    @close="emit('close')"
  >
    <form id="reward-form" ref="root" class="rm-form" novalidate tabindex="-1" @submit.prevent="submit">
      <p v-if="waiting" class="rm-hint">
        Aqui estão os valores que passam a valer em {{ shortDay(waiting.fromDay) }}.
      </p>
      <label class="rm-field">
        <span>Nome</span>
        <input
          v-model="draft.name"
          name="name"
          type="text"
          maxlength="60"
          placeholder="Ex.: um episódio da série"
        />
      </label>

      <fieldset class="rm-choices">
        <legend>Onde você aproveita?</legend>
        <label v-for="option in PLACES" :key="option.value" class="rm-choice">
          <input v-model="draft.place" type="radio" name="place" :value="option.value" />
          <span>
            <b>{{ option.label }}</b>
            <small>{{ option.example }}</small>
          </span>
        </label>
      </fieldset>

      <div v-if="onScreen" class="rm-screen">
        <div class="rm-row">
          <label class="rm-field rm-grow">
            <span>O que ela abre</span>
            <input
              v-model="draft.sources"
              name="sources"
              type="text"
              maxlength="400"
              placeholder="Ex.: mangadex.org, leitor.exe"
            />
          </label>
          <label class="rm-field rm-short">
            <span>Por quantos minutos</span>
            <input
              v-model.number="draft.minutes"
              name="minutes"
              type="number"
              min="5"
              max="240"
              step="5"
            />
          </label>
        </div>
        <p class="rm-hint">
          Com a trava das fontes ligada, isso fica fechado durante o dia e só abre com a recompensa.
        </p>
        <p v-if="opensYouTube(sources)" class="rm-hint" role="status">
          youtube.com fecha o site inteiro. Para uma recompensa de canal, use youtube.com/@canal ou o ID UC do
          canal.
        </p>
        <fieldset class="rm-goal">
          <legend>Esse hábito, você quer…</legend>
          <label v-for="option in GOALS" :key="option.value" class="rm-toggle">
            <input v-model="goal" type="radio" name="habit-goal" :value="option.value" />
            <span>{{ option.label }}</span>
          </label>
          <p v-if="suggestion" class="rm-hint" role="status">
            Preço sugerido: {{ suggestion }} moedas.
            <button type="button" class="rm-link" @click="draft.price = suggestion">
              Usar este preço
            </button>
          </p>
        </fieldset>
      </div>

      <div class="rm-row">
        <label class="rm-field rm-grow">
          <span>Preço em moedas</span>
          <span class="rm-coin-input">
            <CoinPrice />
            <input v-model.number="draft.price" name="price" type="number" min="1" max="100000" />
          </span>
          <small v-if="validPrice(draft.price)">Vale {{ priceInWork(draft.price) }}.</small>
        </label>
        <label class="rm-field rm-grow">
          <span>Vezes por semana</span>
          <input
            v-model.number="draft.weeklyLimit"
            name="weeklyLimit"
            type="number"
            min="0"
            max="50"
            placeholder="sem limite"
          />
          <small>Vazio, não tem limite.</small>
        </label>
      </div>

      <div v-if="reward" class="rm-row rm-shelf">
        <label class="rm-toggle">
          <input v-model="draft.active" name="active" type="checkbox" />
          <span>À venda na loja</span>
        </label>
        <button type="button" class="rm-link rm-danger" @click="removeReward(reward)">
          Apagar recompensa
        </button>
      </div>
    </form>

    <template #footer>
      <p v-if="tried && problem" class="rm-problem" role="alert">{{ problem }}</p>
      <button type="button" class="rm-btn" @click="emit('done')">Voltar</button>
      <button type="submit" form="reward-form" class="rm-btn rm-btn--main" :disabled="saving">
        {{ reward ? 'Salvar' : 'Cadastrar' }}
      </button>
    </template>
  </ScrollPanel>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import CoinPrice from '~/features/shop/components/CoinPrice.vue';
import { useRewardDraft, validPrice } from '~/features/shop/composables/useRewardDraft';
import { useRewards, type Reward } from '~/composables/useRewards';
import { askConfirm } from '~/composables/ui/useConfirm';
import { opensYouTube, shortDay, type HabitGoal } from '~/composables/utils/lockSources';
import { priceInWork } from '~/composables/utils/priceInWork';

const props = defineProps<{ reward: Reward | null }>();
/** `done` volta para a lista; `close` fecha a janela. */
const emit = defineEmits<{ done: []; close: [] }>();

const { createReward, updateReward, deleteReward } = useRewards();

const PLACES = [
  { value: 'away', label: 'Fora da tela', example: 'um doce, um passeio, uma pausa' },
  { value: 'screen', label: 'No computador', example: 'um site ou programa, por um tempo' },
] as const;
const GOALS: { value: HabitGoal; label: string }[] = [
  { value: 'keep', label: 'manter' },
  { value: 'reduce', label: 'diminuir um pouco' },
];

const tried = ref(false);
const saving = ref(false);
const root = ref<HTMLFormElement | null>(null);

const { draft, goal, waiting, onScreen, sources, problem, suggestion, changes, created } =
  useRewardDraft(props.reward);

async function submit() {
  tried.value = true;
  if (problem.value || saving.value) return;
  saving.value = true;
  try {
    if (await store()) emit('done');
  } finally {
    saving.value = false;
  }
}

async function store() {
  if (!props.reward) return createReward(created());
  const change = changes();
  return !Object.keys(change).length || (await updateReward(props.reward.id, change));
}

async function removeReward(reward: Reward) {
  const ok = await askConfirm({
    title: 'Apagar recompensa',
    message: `Apagar "${reward.name}"? As compras já feitas continuam no histórico.`,
    confirmText: 'Apagar',
    danger: true,
  });
  if (!ok) return;
  await deleteReward(reward.id);
  emit('done');
}

onMounted(() => {
  // ao editar, o foco não vai para um campo: no celular abriria o teclado à toa
  const target = props.reward ? root.value : root.value?.querySelector('input');
  target?.focus();
});
</script>

<style scoped>
.rm-form {
  display: grid;
  gap: 1.1rem;
  outline: none;
}

.rm-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 1.1rem;
}

.rm-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
  font-size: 1.08rem;
}

.rm-grow {
  flex: 1 1 12rem;
}

.rm-short {
  width: 10rem;
}

.rm-field input {
  width: 100%;
  min-height: 2.6rem;
  padding: 0.35rem 0.7rem;
  border: 1px solid rgba(63, 34, 10, 0.55);
  border-radius: 4px;
  background: rgba(255, 249, 230, 0.72);
  box-shadow: inset 0 1px 3px rgba(63, 34, 10, 0.18);
  color: inherit;
  font: inherit;
  font-size: 1.15rem;
}

.rm-field input::placeholder {
  color: #6d4c2c;
  font-style: italic;
  opacity: 1;
}

.rm-field input:focus-visible,
.rm-choice:focus-within {
  outline: 2px solid var(--seal-red, #8e1408);
  outline-offset: 1px;
}

.rm-coin-input {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.rm-hint,
.rm-field small,
.rm-choice small {
  margin: 0;
  color: var(--ink-soft, #3f220a);
  font-size: 1rem;
  font-style: italic;
  line-height: 1.35;
}

.rm-choices,
.rm-goal {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.rm-choices {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: 0.7rem;
}

.rm-choices legend,
.rm-goal legend {
  padding: 0 0 0.25rem;
  font-size: 1.08rem;
}

.rm-choice {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  padding: 0.6rem 0.8rem;
  border: 1px solid rgba(63, 34, 10, 0.45);
  border-radius: 4px;
  cursor: pointer;
}

.rm-choice:has(:checked) {
  border-color: var(--seal-red, #8e1408);
  background: rgba(255, 249, 230, 0.6);
  box-shadow: inset 0 0 0 1px var(--seal-red, #8e1408);
}

.rm-choice input,
.rm-toggle input {
  flex: none;
  width: 1.1rem;
  height: 1.1rem;
  accent-color: var(--seal-red, #8e1408);
}

.rm-choice input {
  margin-top: 0.25rem;
}

.rm-choice b,
.rm-choice small {
  display: block;
}

.rm-choice b {
  font-size: 1.15rem;
}

.rm-screen {
  display: grid;
  gap: 0.6rem;
  padding-left: 1rem;
  border-left: 2px solid rgba(142, 20, 8, 0.5);
}

.rm-goal {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 1.4rem;
}

.rm-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 2.2rem;
  font-size: 1.08rem;
  cursor: pointer;
}

.rm-shelf {
  align-items: center;
  justify-content: space-between;
  padding-top: 0.7rem;
  border-top: 1px solid rgba(63, 34, 10, 0.28);
}

.rm-link {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.rm-danger,
.rm-problem {
  color: var(--seal-red, #8e1408);
}

.rm-danger {
  min-height: 2.2rem;
  font-size: 1.08rem;
}

.rm-problem {
  margin: 0 auto 0 0;
  font-size: 1.05rem;
  font-weight: 700;
}
</style>
