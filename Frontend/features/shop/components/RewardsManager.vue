<template>
  <!-- Cadastro de recompensas (item 6): o que você mesmo quer ganhar com as moedas. A compra fica na loja. São duas
       páginas do mesmo pergaminho: o cardápio com o que já existe e a ficha de uma recompensa. -->
  <v-dialog
    :model-value="modelValue"
    max-width="720"
    content-class="rewards-manager-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    :persistent="page !== 'list'"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="modelValue" class="rm-scroll">
      <RewardForm
        v-if="page !== 'list'"
        :key="page"
        :reward="editing"
        @done="backToList"
        @close="close"
      />
      <ScrollPanel v-else title="Minhas recompensas" subtitle="o que as moedas compram" @close="close">
        <p v-if="loading && !rewards.length" class="rm-empty">Abrindo o cofre…</p>
        <p v-else-if="!rewards.length" class="rm-empty">
          Nenhuma recompensa ainda. Cadastre algo que valha o esforço: uma pausa longa, um doce, um
          episódio.
        </p>
        <ul v-else class="rm-list">
          <RewardEntry
            v-for="reward in rewards"
            :key="reward.id"
            :reward="reward"
            @edit="page = reward.id"
          />
        </ul>

        <template #footer>
          <button type="button" class="rm-btn rm-btn--main" data-reward="new" @click="page = 'new'">
            Nova recompensa
          </button>
        </template>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import RewardEntry from '~/features/shop/components/RewardEntry.vue';
import RewardForm from '~/features/shop/components/RewardForm.vue';
import { useRewards } from '~/composables/useRewards';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { rewards, loading, fetchRewards } = useRewards();
/** `list`, `new` ou o id da recompensa que está sendo editada. */
const page = ref('list');
const editing = computed(() => rewards.value.find((reward) => reward.id === page.value) ?? null);

const close = () => emit('update:modelValue', false);

/** Volta ao cardápio com o foco no botão de onde a pessoa saiu. */
async function backToList() {
  const from = page.value;
  page.value = 'list';
  await nextTick();
  const buttons = [
    ...document.querySelectorAll<HTMLElement>('.rewards-manager-dialog-content [data-reward]'),
  ];
  (buttons.find((button) => button.dataset.reward === from) ?? buttons.at(-1))?.focus();
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    page.value = 'list';
    void fetchRewards();
  },
  { immediate: true },
);
</script>

<style>
/* a folha cresce com o conteúdo; quando não cabe, só o meio rola */
.rewards-manager-dialog-content {
  display: flex !important;
  flex-direction: column;
  max-height: min(90vh, 860px) !important;
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}

.rewards-manager-dialog-content .rm-btn {
  flex: none;
  min-height: 2.4rem;
  padding: 0.35rem 1.1rem;
  border: 1px solid rgba(63, 34, 10, 0.6);
  border-radius: 6px;
  background: rgba(255, 249, 230, 0.5);
  color: inherit;
  font: inherit;
  font-size: 1.08rem;
  cursor: pointer;
}

.rewards-manager-dialog-content .rm-btn:hover {
  background: rgba(255, 249, 230, 0.9);
}

.rewards-manager-dialog-content .rm-btn:focus-visible,
.rewards-manager-dialog-content .rm-link:focus-visible {
  outline: 2px solid var(--seal-red, #8e1408);
  outline-offset: 2px;
}

.rewards-manager-dialog-content .rm-btn--main {
  min-height: 2.7rem;
  padding: 0.4rem 1.6rem;
  border-color: #4d0a06;
  background: linear-gradient(180deg, #a52a1b, #741510);
  box-shadow: 0 2px 4px rgba(40, 12, 4, 0.45);
  color: #fdeac4;
  font-size: 1.2rem;
}

.rewards-manager-dialog-content .rm-btn--main:hover {
  background: linear-gradient(180deg, #b93423, #861a14);
}
</style>

<style scoped>
.rm-scroll {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
}

.rm-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.rm-empty {
  max-width: 26rem;
  margin: 3rem auto;
  text-align: center;
  font-size: 1.15rem;
  font-style: italic;
}
</style>
