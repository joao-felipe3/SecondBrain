<template>
  <div v-if="anchor" class="ap-backdrop" @click.self="panel.dismiss()">
    <section class="ap" role="dialog" aria-modal="true" :aria-label="`Âncora ${anchor.name}`">
      <button type="button" class="x" aria-label="Fechar" @click="panel.dismiss()">✕</button>
      <h2 class="title">{{ anchor.name }}</h2>
      <p class="quote">
        {{ clock(anchor.start) }} · {{ STATUS[anchor.status]
        }}{{ anchor.late && anchor.stack.length ? ', marcada fora do horário: sem Combo' : '' }}
      </p>

      <p v-if="isAnsweredAnchor(anchor)" class="undo">
        <button type="button" class="link" @click="emit('undo', anchor.blockId)">
          {{ anchor.status === 'done' ? 'Desfazer: ainda não aconteceu' : 'Desfazer: não pulei' }}
        </button>
      </p>
      <div v-else-if="!future" class="answers">
        <button type="button" class="btn main" @click="emit('happened', anchor.blockId)">
          Aconteceu
        </button>
        <button
          v-if="canSkipAnchor(anchor)"
          type="button"
          class="btn"
          @click="emit('skipped', anchor.blockId)"
        >
          Pulei
        </button>
      </div>

      <!-- a primeira Quest depois da âncora: uma só, para não ter de escolher na hora -->
      <div v-if="!locked && suggestion" class="block first">
        <h3>Primeira Quest</h3>
        <p class="first-name">{{ suggestion.name }}</p>
        <div class="row-actions">
          <button type="button" class="btn main" @click="$emit('start', suggestion.id)">
            Começar agora
          </button>
          <button v-if="candidates.length > 1" type="button" class="btn" @click="skip += 1">
            Trocar
          </button>
        </div>
      </div>

      <div class="block">
        <h3>
          Presas a esta âncora <small>{{ anchor.stack.length }} de {{ ANCHOR_STACK_MAX }}</small>
        </h3>
        <p v-if="!anchor.stack.length" class="empty">Nada preso ainda.</p>
        <ul v-else class="stack">
          <li v-for="task in anchor.stack" :key="task.id" class="item">
            <span class="icon" aria-hidden="true">{{ task.concluded ? '✓' : locked ? '🔒' : '◆' }}</span>
            <span class="name">
              {{ task.name }}
              <small>
                {{ task.concluded ? 'concluída' : locked ? `Disponível após ${anchor.name}` : 'pronta' }}
              </small>
            </span>
            <button
              type="button"
              class="link"
              :disabled="panel.busy.value"
              @click="panel.detach(task.id)"
            >
              Soltar
            </button>
          </li>
        </ul>

        <button
          v-if="anchor.substitute && isOn('anchor-substitute') && anchor.stack.some((t) => !t.concluded)"
          type="button"
          class="btn"
          :disabled="panel.busy.value"
          @click="panel.moveToSubstitute(anchor, day)"
        >
          Passar para “{{ anchor.substitute.name }}” ({{ clock(anchor.substitute.start) }})
        </button>
      </div>

      <div v-if="anchor.stack.length < ANCHOR_STACK_MAX" class="block">
        <h3>Prender uma tarefa</h3>
        <input
          v-model="query"
          class="search"
          type="search"
          placeholder="Buscar pelo nome"
          aria-label="Buscar tarefa"
        />
        <ul class="options">
          <li v-for="task in options" :key="task.id">
            <button
              type="button"
              class="option"
              :disabled="panel.busy.value"
              @click="panel.attach(task.id, anchor.blockId, day)"
            >
              {{ task.name }}
            </button>
          </li>
        </ul>
        <p v-if="!options.length" class="empty">Nenhuma tarefa aberta com esse nome.</p>
      </div>

      <p v-if="panel.message.value" class="error" role="alert">{{ panel.message.value }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useSuggestions } from '~/composables/useSuggestions';
import { clock, type DayChip, type DayWindow } from '~/composables/utils/dayAllocation';
import {
  ANCHOR_STACK_MAX,
  canSkipAnchor,
  firstQuestCandidates,
  isAnsweredAnchor,
  isLockedAnchor,
} from '~/composables/utils/anchorStack';
import type { AnchorDayItem } from '~/features/day/composables/useDay';
import { useAnchorPanel } from '~/features/day/composables/useAnchorPanel';

const { isOn } = useSuggestions();

const props = defineProps<{
  day: string;
  /** O dia ainda não chegou: dá para prender tarefas, mas não para marcar. */
  future: boolean;
  anchors: AnchorDayItem[];
  chips: DayChip[];
  windows: DayWindow[];
  /** Tarefas abertas que se podem prender. */
  tasks: Array<{ id: string; name: string }>;
}>();
const emit = defineEmits<{
  (e: 'happened' | 'skipped' | 'undo', blockId: string): void;
  (e: 'start', taskId: string): void;
}>();

const STATUS: Record<AnchorDayItem['status'], string> = {
  upcoming: 'em breve',
  due: 'na hora',
  done: 'aconteceu',
  skipped: 'pulada',
  unregistered: 'não registrada',
};
const MAX_OPTIONS = 6;

const panel = useAnchorPanel();
const query = ref('');
const skip = ref(0);

const anchor = computed(() => props.anchors.find((a) => a.blockId === panel.blockId.value) ?? null);
const locked = computed(() => (anchor.value ? isLockedAnchor(anchor.value) : true));
const candidates = computed(() =>
  anchor.value ? firstQuestCandidates(anchor.value, props.chips, props.windows) : [],
);
const suggestion = computed(() =>
  candidates.value.length ? candidates.value[skip.value % candidates.value.length] : null,
);
const options = computed(() => {
  const taken = new Set(anchor.value?.stack.map((t) => t.id) ?? []);
  const text = query.value.trim().toLowerCase();
  return props.tasks
    .filter((t) => !taken.has(t.id) && (!text || t.name.toLowerCase().includes(text)))
    .slice(0, MAX_OPTIONS);
});

watch(
  () => panel.blockId.value,
  () => {
    query.value = '';
    skip.value = 0;
  },
);
</script>

<style scoped>
.ap-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2400;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(10, 4, 0, 0.72);
}
.ap {
  position: relative;
  width: min(560px, 100%);
  max-height: min(92dvh, 820px);
  overflow-y: auto;
  box-sizing: border-box;
  padding: 22px 24px;
  border: 3px solid #6a4520;
  border-radius: 14px;
  background: radial-gradient(ellipse at center, #f7dfae 0%, #ecc98a 100%);
  box-shadow: 0 18px 50px rgba(10, 4, 0, 0.75);
  color: #35190a;
  scrollbar-width: thin;
  scrollbar-color: rgba(106, 69, 32, 0.55) transparent;
}
.x {
  position: absolute;
  top: 8px;
  right: 12px;
  border: 0;
  background: none;
  color: #6a4520;
  font-size: 1.1rem;
  cursor: pointer;
}
.title {
  margin: 0 0 2px;
  text-align: center;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.5rem;
}
.quote {
  margin: 0 0 12px;
  text-align: center;
  font-style: italic;
  color: #5a3414;
}
.undo {
  margin: 0;
  text-align: center;
}
.block {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid rgba(90, 55, 20, 0.3);
}
.block h3 {
  margin: 0 0 6px;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.05rem;
}
.block h3 small {
  font-family: inherit;
  font-size: 0.8em;
  font-weight: 400;
  color: #6a4520;
}
.first-name {
  margin: 0 0 8px;
  font-weight: 700;
}
.row-actions {
  display: flex;
  gap: 8px;
}
.stack,
.options {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
}
.item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-left: 4px solid #a9672a;
  border-radius: 0 6px 6px 0;
  background: rgba(106, 69, 32, 0.08);
}
.name {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  font-weight: 600;
}
.name small {
  font-weight: 400;
  color: #6a4520;
}
.search {
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 8px;
  padding: 5px 8px;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 6px;
  background: rgba(255, 250, 232, 0.85);
  color: inherit;
  font: inherit;
}
.option {
  width: 100%;
  overflow: hidden;
  padding: 4px 10px;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 999px;
  background: rgba(255, 244, 214, 0.6);
  color: inherit;
  font: inherit;
  font-size: 0.9rem;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.option:hover:not(:disabled) {
  background: rgba(253, 224, 71, 0.45);
}
.btn {
  padding: 6px 14px;
  border: 1px solid #6a4520;
  border-radius: 8px;
  background: #e8c27a;
  color: #35190a;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.btn.main {
  background: #d9a959;
}
.answers {
  display: flex;
  justify-content: center;
  gap: 8px;
}
.link {
  border: 0;
  background: none;
  color: #6a3a10;
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}
.empty {
  margin: 0 0 8px;
  font-size: 0.9rem;
  font-style: italic;
  color: #6a4520;
}
.error {
  margin: 10px 0 0;
  color: #8a1c10;
  font-weight: 600;
}
</style>
