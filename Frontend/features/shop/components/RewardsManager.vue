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
          <button type="submit" class="rm-btn rm-btn--main" :disabled="!canAdd">Cadastrar</button>
          <p class="rm-hint">"Por semana" em 0 = sem limite.</p>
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
import { computed, reactive, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import { useRewards, type Reward, type RewardInput } from '~/composables/useRewards';
import { askConfirm } from '~/composables/ui/useConfirm';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { rewards, loading, fetchRewards, createReward, updateReward, deleteReward } = useRewards();
const draft = reactive({ name: '', price: 20, weeklyLimit: 0 });

const validPrice = (n: number) => Number.isInteger(n) && n >= 1 && n <= 100_000;
const validLimit = (n: number) => Number.isInteger(n) && n >= 0 && n <= 50;
const canAdd = computed(
  () => draft.name.trim().length > 0 && validPrice(draft.price) && validLimit(draft.weeklyLimit),
);

const close = () => emit('update:modelValue', false);

async function add() {
  if (!canAdd.value) return;
  const created = await createReward({
    name: draft.name.trim(),
    price: draft.price,
    weeklyLimit: draft.weeklyLimit,
  });
  if (created) Object.assign(draft, { name: '', price: 20, weeklyLimit: 0 });
}

/** Salva um campo editado; valores fora da faixa são ignorados (o campo volta ao valor salvo). */
async function save(reward: Reward, change: Partial<RewardInput>) {
  if (change.name !== undefined && !change.name.trim()) return;
  if (change.price !== undefined && !validPrice(change.price)) return;
  if (change.weeklyLimit !== undefined && !validLimit(change.weeklyLimit)) return;
  await updateReward(reward.id, change);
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

@media (max-width: 600px) {
  .rewards-manager-dialog-content {
    margin: 8px !important;
    max-width: calc(100vw - 16px) !important;
    height: calc(100dvh - 16px);
  }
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
