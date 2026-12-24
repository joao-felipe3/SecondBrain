<template>
  <!-- acima das configurações e da ficha do herói, de onde também abre -->
  <v-dialog
    :model-value="!!asked"
    max-width="640"
    :z-index="10110"
    content-class="why-dialog-content"
    @update:model-value="onToggle"
  >
    <div v-if="asked" ref="panel" class="why" role="dialog" aria-labelledby="why-title">
      <header class="head">
        <h2 id="why-title">Por que o app sugeriu isso?</h2>
        <button type="button" class="close" aria-label="Fechar" @click="close">✕</button>
      </header>
      <div class="body">
        <p class="note">
          São contas simples com os seus dados, sem IA. Desligue o que não ajuda: vale na hora e nada é
          apagado.
        </p>
        <p v-if="failed" class="note is-error" role="alert">Não foi possível guardar agora.</p>
        <AppChangesList />
        <section v-for="group in SUGGESTION_GROUPS" :key="group.title" :aria-label="group.title">
          <h3>{{ group.title }}</h3>
          <ul>
            <li
              v-for="id in group.ids"
              :key="id"
              :data-suggestion="id"
              class="item"
              :class="{ 'is-asked': id === asked.id }"
            >
              <label>
                <input
                  type="checkbox"
                  :checked="isOn(id)"
                  :aria-describedby="`why-${id}`"
                  @change="onChange(id, $event)"
                />
                <span>{{ SUGGESTIONS[id].name }}</span>
              </label>
              <div :id="`why-${id}`" class="reason">
                <p v-if="id === asked.id && asked.detail">
                  <strong>Desta vez:</strong> {{ asked.detail }}
                </p>
                <p>{{ SUGGESTIONS[id].why(effective) }}</p>
                <p v-if="isOn(id) && suggestionBlocked(effective, id)" class="blocked">
                  {{ suggestionBlocked(effective, id) }}
                </p>
              </div>
            </li>
          </ul>
        </section>
        <p class="note">
          As regras que você mesmo escreveu ficam na Torre de Vigília. A IA só sugere quando você pede.
        </p>
      </div>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import AppChangesList from '~/features/settings/components/AppChangesList.vue';
import { useSettings } from '~/composables/useSettings';
import { useSuggestions } from '~/composables/useSuggestions';
import {
  SUGGESTIONS,
  SUGGESTION_GROUPS,
  suggestionBlocked,
  type SuggestionId,
} from '~/composables/utils/suggestions';

const { asked, isOn, setOn } = useSuggestions();
const { effective, ensureSettings } = useSettings();
const panel = ref<HTMLElement | null>(null);
const failed = ref(false);

const close = () => (asked.value = null);
const onToggle = (open: boolean) => {
  if (!open) close();
};

async function onChange(id: SuggestionId, event: Event) {
  const box = event.target as HTMLInputElement;
  failed.value = false;
  try {
    await setOn(id, box.checked);
  } catch {
    failed.value = true;
    box.checked = isOn(id);
  }
}

watch(asked, async (now) => {
  if (!now) return;
  failed.value = false;
  void ensureSettings();
  await nextTick();
  if (now.id) {
    const item = panel.value?.querySelector<HTMLElement>(`[data-suggestion="${now.id}"]`);
    item?.scrollIntoView?.({ block: 'center' });
    item?.querySelector('input')?.focus({ preventScroll: true });
  }
});
</script>

<style>
.why-dialog-content {
  max-height: min(88vh, 720px) !important;
}
</style>

<style scoped>
.why {
  /* a barra de rolagem e as caixas vazias acompanham o painel escuro */
  color-scheme: dark;
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-height: min(88vh, 720px);
  color: #f0e2c4;
  font-family: var(--font-guild-body, system-ui, sans-serif);
  font-size: 0.95rem;
  background: linear-gradient(180deg, hsl(25, 32%, 14%), hsl(22, 36%, 9%));
  border: 3px solid hsl(28, 40%, 30%);
  border-radius: 10px;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.7rem 1.2rem;
  border-bottom: 1px solid rgba(212, 165, 55, 0.22);
}

h2,
h3 {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  color: #d4a537;
}

h2 {
  font-size: 1.15rem;
}

h3 {
  margin: 1.1rem 0 0.3rem;
  font-size: 1rem;
}

.close {
  flex: none;
  width: 2.5rem;
  height: 2.5rem;
  border: 0;
  border-radius: 6px;
  background: none;
  color: inherit;
  font-size: 1rem;
  cursor: pointer;
}

.body {
  min-height: 0;
  padding: 0.8rem 1.2rem 1.2rem;
  overflow-y: auto;
}

.note {
  margin: 0;
  font-size: 0.85rem;
  color: #cdb994;
}

section + .note {
  margin-top: 1.1rem;
}

.is-error {
  margin-top: 0.5rem;
  color: #ffb4a2;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
  padding: 0.35rem 0.6rem 0.6rem;
  border-left: 3px solid transparent;
  border-bottom: 1px solid rgba(212, 165, 55, 0.14);
}

.item.is-asked {
  border-left-color: #d4a537;
  background: rgba(212, 165, 55, 0.12);
}

label {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.5rem;
  font-weight: 600;
  cursor: pointer;
}

input {
  flex: none;
  width: 1.15rem;
  height: 1.15rem;
  accent-color: #d4a537;
}

.close:focus-visible,
input:focus-visible {
  outline: 2px solid #d4a537;
  outline-offset: 2px;
}

.reason {
  padding-left: 1.75rem;
  font-size: 0.85rem;
  line-height: 1.4;
  color: #cdb994;
}

.reason p {
  margin: 0 0 0.2rem;
}

.reason .blocked {
  font-style: italic;
}
</style>
