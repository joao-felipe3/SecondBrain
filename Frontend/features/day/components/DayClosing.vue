<template>
  <!-- A versão rápida da manhã seguinte: um convite, nunca uma cobrança -->
  <div v-if="closing.lateOffer.value && !closing.open.value" class="late" role="status">
    <span>Ontem ficou aberto. Fechar leva um minuto.</span>
    <button type="button" class="btn small" @click="openLate">Fechar ontem</button>
    <button type="button" class="link" @click="closing.dismissLate()">Depois</button>
  </div>

  <!-- Ritual "Encerrar o dia": fecha os loops, deixa o amanhã preparado e guarda o que sobrou, sem punir -->
  <div v-if="closing.open.value" class="closing-backdrop" @click.self="closing.dismiss()">
    <section class="closing" role="dialog" aria-modal="true" aria-label="Encerrar o dia">
      <button type="button" class="x" aria-label="Fechar" @click="closing.dismiss()">✕</button>

      <!-- depois de fechar: um resumo curto -->
      <template v-if="closing.result.value">
        <h2 class="title">Dia encerrado</h2>
        <p class="quote">Armas guardadas. Bom descanso.</p>
        <ul class="summary">
          <li v-if="closing.result.value.prepared.length">
            {{ closing.result.value.prepared.length }}
            {{ closing.result.value.prepared.length === 1 ? 'item preparado' : 'itens preparados' }} para
            amanhã
          </li>
          <li v-if="shelvedCount">
            {{ shelvedCount }}
            {{ shelvedCount === 1 ? 'pendência guardada' : 'pendências guardadas' }} em “Um dia”, sem
            aviso
          </li>
          <li v-if="closing.result.value.notAnchored.length" class="warn">
            {{ closing.result.value.notAnchored.length }} não coube na âncora de amanhã e foi guardada.
          </li>
          <li v-if="closing.result.value.alreadyClosed">Este dia já estava encerrado.</li>
        </ul>
        <div class="actions">
          <button type="button" class="btn main" @click="closing.dismiss()">Fechar</button>
        </div>
      </template>

      <template v-else>
        <h2 class="title">{{ closing.late.value ? 'Ontem ficou aberto' : 'Encerrar o dia' }}</h2>
        <p class="quote">
          {{
            closing.late.value
              ? 'Sem pressa: feche ontem em um minuto e comece o dia leve.'
              : CLOSING_PROMPT
          }}
        </p>

        <p v-if="closing.loading.value && !closing.view.value" class="empty">Juntando o dia…</p>
        <p v-else-if="closing.failed.value || !closing.view.value" class="empty">
          Não foi possível carregar o dia agora. Tente de novo mais tarde.
        </p>

        <template v-else>
          <!-- 1. o que o app percebeu de trabalho feito (Fase 15A) -->
          <ProgressConfirmBlock :day="closing.day.value" @accepted="onProgress" />

          <!-- 2. o preparo para o "Eu de amanhã" -->
          <div class="block">
            <h3>Para o seu “Eu” de amanhã <small>até 3</small></h3>
            <p class="hint">
              <template v-if="closing.view.value.tomorrow.anchor">
                Ficam presos a “{{ closing.view.value.tomorrow.anchor.name }}” ({{
                  clock(closing.view.value.tomorrow.anchor.start)
                }}), a primeira âncora de amanhã.
              </template>
              <template v-else>Amanhã não tem âncora: os itens ficam só com prazo para amanhã.</template>
            </p>
            <WhyLink v-if="hasSuggestions" id="closing-prep" />
            <ul v-if="hasSuggestions" class="chips" aria-label="Sugestões">
              <li v-for="task in closing.view.value.suggestions" :key="task.id">
                <button
                  type="button"
                  class="chip"
                  :class="{ on: isPrepared(task.id) }"
                  :aria-pressed="isPrepared(task.id)"
                  @click="closing.togglePrepare({ taskId: task.id, name: task.name })"
                >
                  {{ task.name }}
                </button>
              </li>
            </ul>
            <form class="add" @submit.prevent="addFree">
              <input
                v-model="free"
                type="text"
                maxlength="120"
                placeholder="Outra coisa: material, primeira ação…"
                aria-label="Outra coisa para deixar preparada"
              />
              <button
                type="submit"
                class="btn small"
                :disabled="!free.trim() || closing.prepare.value.length >= 3"
              >
                Adicionar
              </button>
            </form>
            <ul v-if="freeEntries.length" class="chips" aria-label="Itens novos">
              <li v-for="entry in freeEntries" :key="entry.name">
                <button type="button" class="chip on" @click="closing.togglePrepare(entry)">
                  {{ entry.name }} ✕
                </button>
              </li>
            </ul>
          </div>

          <!-- 3. o que ficou aberto -->
          <div class="block">
            <h3>O que ficou aberto</h3>
            <p v-if="!closing.view.value.pending.length" class="empty">
              Nada pendente. O dia está fechado por dentro.
            </p>
            <template v-else>
              <p class="hint">Sem escolha, tudo vai para “Um dia”, sem aviso. Nada se perde.</p>
              <ul class="pending">
                <li v-for="task in closing.view.value.pending" :key="task.id" class="item">
                  <span class="name">{{ task.name }}</span>
                  <span class="seg" role="radiogroup" :aria-label="`Destino de ${task.name}`">
                    <button
                      v-for="d in DESTINATIONS"
                      :key="d.id"
                      type="button"
                      role="radio"
                      class="seg-btn"
                      :class="{ on: closing.destinationOf(task.id) === d.id }"
                      :aria-checked="closing.destinationOf(task.id) === d.id"
                      :title="d.hint"
                      :disabled="
                        d.id === 'anchor' &&
                        closing.destinationOf(task.id) !== 'anchor' &&
                        closing.slotsLeft.value <= 0
                      "
                      @click="closing.setDestination(task.id, d.id)"
                    >
                      {{ d.label }}
                    </button>
                  </span>
                  <div v-if="closing.destinationOf(task.id) === 'split'" class="split">
                    <textarea
                      v-model="closing.steps.value[task.id]"
                      class="steps"
                      rows="3"
                      :aria-label="`Micro-passos de ${task.name}`"
                      placeholder="Um passo por linha (o primeiro deve levar 2 minutos)"
                    />
                    <div class="ai-row">
                      <input
                        v-model="closing.hints.value[task.id]"
                        class="hint-input"
                        type="text"
                        maxlength="400"
                        :aria-label="`Contexto para a IA sobre ${task.name}`"
                        placeholder="Contexto para a IA (opcional): onde parou, o que falta"
                        @keydown.enter.prevent="closing.suggestSteps(task)"
                      />
                      <button
                        type="button"
                        class="btn small ai"
                        :disabled="closing.suggestingId.value !== null"
                        @click="closing.suggestSteps(task)"
                      >
                        {{
                          closing.suggestingId.value === task.id
                            ? 'Pensando…'
                            : closing.steps.value[task.id]?.trim()
                              ? 'Sugerir mais passos'
                              : 'Quebrar com IA'
                        }}
                      </button>
                    </div>
                    <p v-if="closing.suggestNotice.value[task.id]" class="notice" role="status">
                      {{ closing.suggestNotice.value[task.id] }}
                    </p>
                  </div>
                </li>
              </ul>
            </template>
          </div>

          <!-- 4. a conversa curta, só quando uma tarefa fugiu do plano (Fase 15B) -->
          <DebriefBlock :day="closing.day.value" :refresh="concludedHere" />

          <div class="actions">
            <button type="button" class="link" @click="closing.dismiss()">Agora não</button>
            <button type="button" class="btn main" :disabled="closing.saving.value" @click="finish">
              {{
                closing.saving.value
                  ? 'Guardando…'
                  : closing.late.value
                    ? 'Fechar ontem'
                    : 'Encerrar o dia'
              }}
            </button>
          </div>
        </template>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import { addDays, todayKey } from '~/composables/utils/dayKeys';
import { useDayClosing } from '~/features/day/composables/useDayClosing';
import { CLOSING_PROMPT, DESTINATIONS } from '~/composables/utils/dayClosing';
import { clock } from '~/composables/utils/dayAllocation';
import DebriefBlock from '~/features/mirror/components/DebriefBlock.vue';
import ProgressConfirmBlock from '~/features/progress/components/ProgressConfirmBlock.vue';

const { isOn } = useSuggestions();

const emit = defineEmits<{ (e: 'closed'): void; (e: 'progress'): void }>();

const closing = useDayClosing();
const hasSuggestions = computed(
  () => isOn('closing-prep') && Boolean(closing.view.value?.suggestions.length),
);
const free = ref('');
/** Quantas vezes algo foi concluído com o painel aberto: a conversa do dia pode ter mudado. */
const concludedHere = ref(0);

const isPrepared = (id: string) => closing.prepare.value.some((p) => p.taskId === id);
const freeEntries = computed(() => closing.prepare.value.filter((p) => !p.taskId));
const shelvedCount = computed(
  () => closing.result.value?.items.filter((i) => i.destination !== 'anchor').length ?? 0,
);

function addFree() {
  const name = free.value.trim();
  if (!name) return;
  if (closing.togglePrepare({ name })) free.value = '';
}

function openLate() {
  closing.dismissLate();
  void closing.show(addDays(todayKey(), -1), { late: true });
}

onMounted(() => void closing.checkLate());

function onProgress(concluded: string[]) {
  closing.dropTasks(concluded);
  if (concluded.length) concludedHere.value += 1;
  emit('progress');
}

async function finish() {
  if (await closing.close()) emit('closed');
}
</script>

<style scoped>
.late {
  position: fixed;
  left: 50%;
  bottom: 18px;
  z-index: 2400;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px 16px;
  border: 2px solid #6a4520;
  border-radius: 10px;
  background: #f3dca6;
  box-shadow: 0 6px 18px rgba(10, 4, 0, 0.5);
  color: #35190a;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100vw - 24px);
  box-sizing: border-box;
}
html.is-phone .late {
  bottom: calc(var(--phone-bar) + 72px);
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px 14px;
  font-size: 0.94rem;
  text-align: center;
}
.closing-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2500;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(10, 4, 0, 0.72);
}
.closing {
  position: relative;
  width: min(720px, 100%);
  max-height: min(92dvh, 860px);
  overflow-y: auto;
  box-sizing: border-box;
  padding: 22px 26px;
  border: 3px solid #6a4520;
  border-radius: 14px;
  background: radial-gradient(ellipse at center, #f7dfae 0%, #ecc98a 100%);
  box-shadow: 0 18px 50px rgba(10, 4, 0, 0.75);
  color: #35190a;
  font-size: 1rem;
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
  margin: 0 0 6px;
  text-align: center;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.6rem;
  letter-spacing: 0.04em;
}
.quote {
  margin: 0 0 14px;
  text-align: center;
  font-style: italic;
  color: #5a3414;
}
.block {
  margin-bottom: 14px;
  padding-top: 10px;
  border-top: 1px solid rgba(90, 55, 20, 0.3);
}
.block h3 {
  margin: 0 0 4px;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.05rem;
}
.block h3 small {
  font-family: inherit;
  font-size: 0.8em;
  font-weight: 400;
  color: #6a4520;
}
.hint,
.empty {
  margin: 0 0 8px;
  font-size: 0.9rem;
  font-style: italic;
  color: #6a4520;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
}
.chips > li {
  display: flex;
  min-width: 0;
  max-width: 100%;
}
.chip {
  min-width: 0;
  max-width: 100%;
  padding: 3px 10px;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 999px;
  background: rgba(255, 244, 214, 0.6);
  color: inherit;
  font: inherit;
  font-size: 0.9rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.chip:hover {
  background: rgba(253, 224, 71, 0.45);
}
.chip.on {
  border-color: #6b3a10;
  background: #d9a959;
  font-weight: 700;
}
.add {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}
.add input,
.steps {
  flex: 1;
  min-width: 0;
  padding: 5px 8px;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 6px;
  background: rgba(255, 250, 232, 0.8);
  color: inherit;
  font: inherit;
  font-size: 0.95rem;
}
.split {
  flex: 1 1 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ai-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.hint-input {
  flex: 1 1 240px;
  min-width: 0;
  padding: 5px 8px;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 6px;
  background: rgba(255, 250, 232, 0.8);
  color: inherit;
  font: inherit;
  font-size: 0.9rem;
}
.btn.ai:disabled {
  opacity: 0.6;
  cursor: default;
}
.notice {
  margin: 0;
  font-size: 0.85rem;
  font-style: italic;
  color: #8a1c10;
}
.steps {
  flex: 1 1 100%;
  width: 100%;
  resize: vertical;
}
.pending {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  padding: 6px 8px;
  border-left: 4px solid #a9672a;
  border-radius: 0 6px 6px 0;
  background: rgba(106, 69, 32, 0.08);
}
.name {
  flex: 1 1 200px;
  min-width: 0;
  font-weight: 600;
}
.seg {
  display: inline-flex;
  border: 1px solid rgba(74, 42, 12, 0.55);
  border-radius: 6px;
  overflow: hidden;
}
.seg-btn {
  padding: 3px 10px;
  border: 0;
  border-right: 1px solid rgba(74, 42, 12, 0.35);
  background: rgba(255, 244, 214, 0.6);
  color: inherit;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}
.seg-btn:last-child {
  border-right: 0;
}
.seg-btn.on {
  background: #b27a30;
  color: #fff6e0;
  font-weight: 700;
}
.seg-btn:disabled {
  opacity: 0.4;
  cursor: default;
}
.summary {
  margin: 0 0 14px;
  padding: 0 0 0 20px;
}
.summary .warn {
  color: #8a2a1c;
}
.actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 18px;
  margin-top: 6px;
}
.btn {
  padding: 8px 20px;
  border: 1px solid #4a2a0c;
  border-radius: 8px;
  background: linear-gradient(180deg, #d9a959, #b27a30);
  color: #2a1204;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.btn.small {
  padding: 4px 12px;
  font-size: 0.9rem;
}
.btn:disabled {
  opacity: 0.55;
  cursor: default;
}
.btn:hover:not(:disabled) {
  filter: brightness(1.08);
}
.link {
  border: 0;
  background: none;
  color: #6a4520;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
@media (max-width: 640px) {
  .closing {
    padding: 20px 18px;
  }
  .seg {
    width: 100%;
  }
  .seg-btn {
    flex: 1 1 auto;
    padding: 5px 2px;
  }
}
</style>
