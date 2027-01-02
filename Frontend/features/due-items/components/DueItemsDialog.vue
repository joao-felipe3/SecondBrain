<template>
  <!-- Vencimentos: abre pelo calendário, pela revisão da semana e pelo aviso -->
  <v-dialog
    :model-value="isOpen"
    max-width="760"
    content-class="due-items-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="isOpen = $event"
  >
    <div v-if="isOpen" ref="root" class="due-scroll">
      <ScrollPanel
        title="Vencimentos"
        subtitle="Documentos, contas, assinaturas, casa e carro: só o dia, sem valores"
        @close="isOpen = false"
      >
        <DueItemForm
          v-if="editing"
          :key="editing.item?.id ?? 'new'"
          :item="editing.item"
          :save="save"
          @close="editing = null"
        />
        <button v-else type="button" class="due-new" @click="editing = { item: null }">
          + Novo vencimento
        </button>

        <p v-if="failed && !items.length" class="due-empty" role="alert">
          Não foi possível abrir os vencimentos agora.
          <button type="button" class="due-link" @click="ensure()">Tentar de novo</button>
        </p>
        <p v-else-if="!items.length && !editing" class="due-empty">
          {{
            known
              ? 'Nada cadastrado. O app avisa antes do dia, com a antecedência que você escolher.'
              : 'Procurando…'
          }}
        </p>

        <component
          :is="group.id === 'closed' ? 'details' : 'section'"
          v-for="group in groups"
          :key="group.id"
          class="due-group"
          :class="`is-${group.id}`"
          :aria-label="group.title"
          :open="
            group.id === 'closed' && group.items.some(({ id }) => id === focusId) ? true : undefined
          "
        >
          <summary v-if="group.id === 'closed'">{{ group.title }} ({{ group.items.length }})</summary>
          <h3 v-else>{{ group.title }}</h3>
          <ul class="due-list">
            <li
              v-for="item in group.items"
              :key="item.id"
              class="due-item"
              :class="{ 'is-focus': item.id === focusId }"
              :data-due="item.id"
            >
              <span class="due-icon" aria-hidden="true">{{ DUE_KINDS[item.kind].icon }}</span>
              <span class="due-name">
                {{ item.name }}
                <small>{{ details(item) }}</small>
                <small v-if="item.note" class="due-note">{{ item.note }}</small>
              </span>
              <span class="due-buttons">
                <button
                  v-if="!item.closed"
                  type="button"
                  class="due-btn"
                  :aria-label="`${DUE_KINDS[item.kind].done}: ${item.name}`"
                  :disabled="busy"
                  @click="done(item)"
                >
                  {{ DUE_KINDS[item.kind].done }}
                </button>
                <button
                  type="button"
                  class="due-link"
                  :aria-label="`${item.closed ? 'Nova data para' : 'Mudar'} ${item.name}`"
                  @click="edit(item)"
                >
                  {{ item.closed ? 'Nova data' : 'Mudar' }}
                </button>
                <button
                  type="button"
                  class="due-link"
                  :aria-label="`Apagar ${item.name}`"
                  @click="remove(item)"
                >
                  Apagar
                </button>
              </span>
            </li>
          </ul>
        </component>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import { useDueItems } from '~/composables/useDueItems';
import { todayKey } from '~/composables/utils/dayKeys';
import {
  DUE_KINDS,
  dueText,
  fullDay,
  groupDue,
  repeatText,
  type DueItem,
} from '~/composables/utils/dueItems';
import DueItemForm from '~/features/due-items/components/DueItemForm.vue';

const { items, known, failed, busy, isOpen, focusId, ensure, save, done, remove } = useDueItems();

const root = ref<HTMLElement | null>(null);
const editing = ref<{ item: DueItem | null } | null>(null);
const today = ref(todayKey());
const groups = computed(() => groupDue(items.value, today.value));

function details(item: DueItem): string {
  if (item.closed) return `resolvido em ${fullDay(item.doneOn!)}`;
  return [
    dueText(item.dueOn, today.value),
    fullDay(item.dueOn),
    item.everyMonths ? repeatText(item.everyMonths).toLowerCase() : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

const showAt = async (selector: string) => {
  await nextTick();
  root.value?.querySelector(selector)?.scrollIntoView?.({ block: 'center' });
};

function edit(item: DueItem) {
  editing.value = { item };
  void showAt('.due-form');
}

watch(
  isOpen,
  async (open) => {
    if (!open) return;
    today.value = todayKey();
    editing.value = null;
    await ensure();
    if (focusId.value) await showAt(`[data-due="${focusId.value}"]`);
  },
  { immediate: true },
);
</script>

<style>
/* o diálogo é teleportado: o tamanho da folha vem de uma regra sem escopo */
.due-items-dialog-content {
  height: min(86vh, 760px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}
</style>

<style scoped>
.due-scroll {
  height: 100%;
  --ink: #241002;
  --ink-soft: #3f220a;
  font-family: 'IM Fell English', Georgia, serif;
  color: var(--ink);
}

.due-group {
  margin-top: 1.2rem;
}

.due-group :is(h3, summary) {
  margin: 0 0 0.5rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.45rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.due-group summary {
  min-height: 44px;
  font-size: 1.2rem;
  line-height: 44px;
  cursor: pointer;
}

.due-group.is-late h3 {
  color: #8e1408;
}

.due-empty {
  margin: 1rem 0 0;
  font-size: 1.2rem;
  font-style: italic;
  color: var(--ink-soft);
}

.due-list {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.due-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.7rem;
  padding: 0.6rem 0.75rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
}

.due-item.is-focus {
  border-color: #8e1408;
}

.due-icon {
  width: 1.8rem;
  text-align: center;
  font-size: 1.4rem;
}

.due-name {
  flex: 1 1 12rem;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 1.3rem;
  line-height: 1.2;
}

.due-name small {
  display: block;
  font-size: 1.05rem;
  color: var(--ink-soft);
}

.due-name .due-note {
  font-style: italic;
  white-space: pre-line;
}

.due-buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem 0.9rem;
}

/* a mesma faixa vermelha da Revisão da Semana */
.due-btn {
  padding: 0.3rem 1.2rem;
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.2rem;
  color: #f8e3b4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  cursor: pointer;
}

.due-btn:hover:not(:disabled) {
  filter: brightness(1.15);
}

.due-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

/* o recorte da faixa esconderia o contorno do foco */
.due-btn:focus-visible {
  text-decoration: underline;
  text-underline-offset: 4px;
  filter: brightness(1.25);
}

.due-new,
.due-link {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 1.1rem;
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.due-new {
  font-size: 1.3rem;
}

.due-new:focus-visible,
.due-link:focus-visible,
.due-group summary:focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}

@media (max-width: 600px) {
  .due-new,
  .due-btn,
  .due-link {
    min-height: 44px;
  }
}
</style>
