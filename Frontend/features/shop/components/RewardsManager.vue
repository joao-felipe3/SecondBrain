<template>
  <!-- Cadastro de recompensas (item 6): o que você mesmo quer ganhar com as moedas. A compra fica na loja. -->
  <v-dialog
    :model-value="modelValue"
    max-width="760"
    content-class="rewards-manager-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="modelValue" class="rm-scroll" role="dialog" aria-label="Minhas recompensas">
      <ScrollPanel title="Minhas recompensas" subtitle="o que as moedas compram" @close="close">
        <form class="rm-new" @submit.prevent="add">
          <h3>Nova recompensa</h3>
          <label class="rm-field rm-grow">
            <span>Nome</span>
            <input
              v-model="draft.name"
              type="text"
              maxlength="60"
              placeholder="Ex.: um episódio da série"
            />
          </label>
          <label class="rm-field">
            <span>Preço (moedas)</span>
            <input v-model.number="draft.price" type="number" min="1" max="100000" />
          </label>
          <label class="rm-field">
            <span>Por semana</span>
            <input v-model.number="draft.weeklyLimit" type="number" min="0" max="50" />
          </label>
          <label class="rm-field rm-grow">
            <span>Abre no computador (opcional)</span>
            <input
              v-model="draft.sources"
              type="text"
              maxlength="400"
              placeholder="Ex.: mangadex.org, leitor.exe"
            />
          </label>
          <label v-if="draft.sources.trim()" class="rm-field">
            <span>Minutos</span>
            <input v-model.number="draft.minutes" type="number" min="5" max="240" step="5" />
          </label>
          <button type="submit" class="rm-btn rm-btn--main" :disabled="!canAdd">Cadastrar</button>
          <p class="rm-hint">
            "Por semana" em 0 = sem limite.
            <template v-if="draft.sources.trim()">
              Com a trava das fontes ligada, o que esta recompensa abre fica fechado durante o dia.
            </template>
          </p>
          <fieldset v-if="draft.sources.trim()" class="rm-goal">
            <legend>Esse hábito, você quer…</legend>
            <label v-for="option in GOALS" :key="option.value" class="rm-toggle">
              <input v-model="goal" type="radio" name="habit-goal" :value="option.value" />
              <span>{{ option.label }}</span>
            </label>
            <p v-if="suggestion" class="rm-hint" role="status">
              Preço sugerido: {{ suggestion }} moedas, {{ priceInWork(suggestion) }}.
              <button type="button" class="rm-link" @click="draft.price = suggestion">
                Usar este preço
              </button>
            </p>
          </fieldset>
          <p v-if="opensYouTube(parseSources(draft.sources))" class="rm-hint" role="status">
            O YouTube fecha inteiro, inclusive os canais de estudo. A escolha por canal ainda vai chegar.
          </p>
        </form>

        <p v-if="loading && !rewards.length" class="rm-empty">Abrindo o cofre…</p>
        <p v-else-if="!rewards.length" class="rm-empty">
          Nenhuma recompensa ainda. Cadastre algo que valha o esforço: uma pausa longa, um doce, um
          episódio.
        </p>
        <ul v-else class="rm-list">
          <li
            v-for="reward in rewards"
            :key="reward.id"
            class="rm-item"
            :class="{ 'is-off': !reward.active }"
          >
            <label class="rm-field rm-grow">
              <span>Nome</span>
              <input
                :value="reward.name"
                type="text"
                maxlength="60"
                :aria-label="`Nome de ${reward.name}`"
                @change="save(reward, { name: ($event.target as HTMLInputElement).value })"
              />
            </label>
            <label class="rm-field">
              <span>Preço</span>
              <input
                :value="reward.price"
                type="number"
                min="1"
                max="100000"
                :aria-label="`Preço de ${reward.name}`"
                @change="save(reward, { price: Number(($event.target as HTMLInputElement).value) })"
              />
            </label>
            <label class="rm-field">
              <span>Por semana</span>
              <input
                :value="reward.weeklyLimit"
                type="number"
                min="0"
                max="50"
                :aria-label="`Limite por semana de ${reward.name}`"
                @change="
                  save(reward, { weeklyLimit: Number(($event.target as HTMLInputElement).value) })
                "
              />
            </label>
            <label class="rm-field rm-grow">
              <span>Abre no computador</span>
              <input
                :value="sourcesText(reward.sources)"
                type="text"
                maxlength="400"
                placeholder="nada: é fora da tela"
                :aria-label="`Sites e apps que ${reward.name} abre`"
                @change="saveSources(reward, ($event.target as HTMLInputElement).value)"
              />
            </label>
            <label v-if="reward.sources?.length" class="rm-field">
              <span>Minutos</span>
              <input
                :value="reward.minutes"
                type="number"
                min="5"
                max="240"
                step="5"
                :aria-label="`Minutos de ${reward.name}`"
                @change="save(reward, { minutes: Number(($event.target as HTMLInputElement).value) })"
              />
            </label>
            <label class="rm-toggle">
              <input
                type="checkbox"
                :checked="reward.active"
                @change="save(reward, { active: ($event.target as HTMLInputElement).checked })"
              />
              <span>Na loja</span>
            </label>
            <button type="button" class="rm-btn rm-btn--danger" @click="removeReward(reward)">
              Apagar
            </button>
            <p v-if="reward.pending" class="rm-hint" role="status">
              {{ pendingText(reward) }}
            </p>
          </li>
        </ul>

        <template #footer>
          <button type="button" class="rm-btn" @click="close">Fechar</button>
        </template>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import { useRewards, type Reward, type RewardInput } from '~/composables/useRewards';
import { askConfirm } from '~/composables/ui/useConfirm';
import {
  opensYouTube,
  parseSources,
  shortDay,
  sourcesText,
  suggestedPrice,
  type HabitGoal,
} from '~/composables/utils/lockSources';
import { priceInWork } from '~/composables/utils/priceInWork';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { rewards, loading, fetchRewards, createReward, updateReward, deleteReward } = useRewards();
const EMPTY = { name: '', price: 20, weeklyLimit: 0, sources: '', minutes: 30 };
const draft = reactive({ ...EMPTY });

const GOALS: { value: HabitGoal; label: string }[] = [
  { value: 'keep', label: 'manter' },
  { value: 'reduce', label: 'diminuir um pouco' },
];
/** Só serve para sugerir o preço: não é salvo na recompensa. */
const goal = ref<HabitGoal | null>(null);

const validPrice = (n: number) => Number.isInteger(n) && n >= 1 && n <= 100_000;
const validLimit = (n: number) => Number.isInteger(n) && n >= 0 && n <= 50;
const validMinutes = (n: number) => Number.isInteger(n) && n >= 5 && n <= 240;
const canAdd = computed(
  () =>
    draft.name.trim().length > 0 &&
    validPrice(draft.price) &&
    validLimit(draft.weeklyLimit) &&
    (!draft.sources.trim() || validMinutes(draft.minutes)),
);

const suggestion = computed(() =>
  goal.value && validMinutes(draft.minutes) ? suggestedPrice(draft.minutes, goal.value) : null,
);

const close = () => emit('update:modelValue', false);

async function add() {
  if (!canAdd.value) return;
  const sources = parseSources(draft.sources);
  const created = await createReward({
    name: draft.name.trim(),
    price: draft.price,
    weeklyLimit: draft.weeklyLimit,
    ...(sources.length ? { sources, minutes: draft.minutes } : {}),
  });
  if (!created) return;
  Object.assign(draft, EMPTY);
  goal.value = null;
}

/** Salva um campo editado; valores fora da faixa são ignorados (o campo volta ao valor salvo). */
async function save(reward: Reward, change: Partial<RewardInput>) {
  if (change.name !== undefined && !change.name.trim()) return;
  if (change.price !== undefined && !validPrice(change.price)) return;
  if (change.weeklyLimit !== undefined && !validLimit(change.weeklyLimit)) return;
  if (change.minutes !== undefined && !validMinutes(change.minutes)) return;
  await updateReward(reward.id, change);
}

const saveSources = (reward: Reward, text: string) => {
  const sources = parseSources(text);
  // ao ganhar a primeira fonte, o passe precisa de uma duração
  return save(reward, { sources, ...(sources.length && !reward.minutes ? { minutes: 30 } : {}) });
};

/** Com a trava ligada, o que afrouxa espera o dia seguinte. */
function pendingText({ pending }: Reward): string {
  if (!pending) return '';
  const day = shortDay(pending.fromDay);
  if (pending.remove) return `Sai da loja em ${day}, porque tranca uma fonte.`;
  const opens = pending.sources?.length
    ? `abre ${sourcesText(pending.sources)} por ${pending.minutes} min`
    : 'não abre mais nada';
  const shelf = pending.active === false ? ', fora da loja' : '';
  return `Muda em ${day}: ${pending.price} moedas, ${opens}${shelf}.`;
}

async function removeReward(reward: Reward) {
  const ok = await askConfirm({
    title: 'Apagar recompensa',
    message: `Apagar "${reward.name}"? As compras já feitas continuam no histórico.`,
    confirmText: 'Apagar',
    danger: true,
  });
  if (ok) await deleteReward(reward.id);
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) void fetchRewards();
  },
  { immediate: true },
);
</script>

<style>
.rewards-manager-dialog-content {
  height: min(90vh, 860px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}
</style>

<style scoped>
.rm-scroll {
  height: 100%;
}

.rm-new,
.rm-item {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.6rem;
}

.rm-new {
  margin-bottom: 1.2rem;
  padding-bottom: 1rem;
  border-bottom: 2px solid rgba(36, 16, 2, 0.2);
}

.rm-new h3 {
  flex-basis: 100%;
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.05rem;
}

.rm-field {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  width: 7rem;
  font-size: 0.85rem;
}

.rm-grow {
  flex: 1 1 12rem;
}

.rm-field input {
  min-height: 2.2rem;
  padding: 0.3rem 0.5rem;
  border: 1px solid rgba(60, 30, 10, 0.45);
  border-radius: 5px;
  background: rgba(255, 250, 235, 0.8);
  font: inherit;
  font-size: 1rem;
  color: inherit;
}

.rm-hint {
  flex-basis: 100%;
  margin: 0;
  font-size: 0.8rem;
  font-style: italic;
  opacity: 0.8;
}

.rm-goal {
  display: flex;
  flex-basis: 100%;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 1.2rem;
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 0.95rem;
}

.rm-goal legend {
  padding: 0;
  font-size: 0.85rem;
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

.rm-empty {
  margin: 1rem 0;
  font-style: italic;
}

.rm-list {
  display: grid;
  gap: 0.8rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rm-item {
  padding: 0.6rem 0.7rem;
  border-left: 3px solid rgba(120, 70, 20, 0.45);
  background: rgba(120, 70, 20, 0.06);
}

.rm-item.is-off {
  opacity: 0.65;
}

.rm-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 2.2rem;
}

.rm-btn {
  min-height: 2.2rem;
  padding: 0.35rem 0.9rem;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
  cursor: pointer;
}

.rm-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.rm-btn--main {
  color: #fff3d6;
  background: linear-gradient(180deg, hsl(355, 50%, 32%), hsl(355, 55%, 20%));
}

.rm-btn--danger {
  color: hsl(355, 60%, 30%);
}
</style>
