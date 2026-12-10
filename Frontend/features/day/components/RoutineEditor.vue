<template>
  <div v-if="routine.open.value" class="rt-backdrop" @click.self="routine.dismiss()">
    <section class="rt" role="dialog" aria-modal="true" aria-label="Rotina invisível">
      <button type="button" class="x" aria-label="Fechar" @click="routine.dismiss()">✕</button>
      <h2 class="title">Rotina invisível</h2>
      <p class="quote">O que o dia já traz comprometido antes de qualquer missão.</p>

      <p v-if="routine.loading.value && !routine.blocks.value.length" class="empty">Lendo a rotina…</p>
      <p v-else-if="routine.failed.value" class="empty">
        Não foi possível carregar a rotina agora. Tente de novo mais tarde.
      </p>

      <template v-else>
        <!-- sem rotina: começa por um modelo ou do zero -->
        <div v-if="!routine.blocks.value.length && !editing" class="block">
          <h3>Comece por um modelo</h3>
          <ul class="templates">
            <li v-for="tpl in routine.templates.value" :key="tpl.id">
              <button
                type="button"
                class="tpl"
                :disabled="routine.busy.value"
                @click="routine.applyTemplate(tpl.id)"
              >
                <strong>{{ tpl.name }}</strong>
                <span>{{ tpl.description }}</span>
              </button>
            </li>
          </ul>
        </div>

        <ul v-if="routine.blocks.value.length" class="blocks" aria-label="Blocos da rotina">
          <li
            v-for="block in routine.blocks.value"
            :key="block.id"
            class="row"
            :class="{ 'is-open': editing === block.id }"
          >
            <template v-if="editing !== block.id">
              <span class="when">
                {{ toClock(block.startMinute) }}
                <small>{{ formatDuration(block.durationMinutes) }}</small>
              </span>
              <span class="what">
                <strong>{{ block.name }}</strong>
                <small>
                  {{ kindLabel(block.kind) }} · {{ formatDays(block.daysOfWeek) }}
                  <template v-if="block.isAnchor"> · <em class="anchor">âncora</em></template>
                  <template v-if="block.exceptions.includes(day)">
                    · <em>pulado em {{ dayLabel }}</em></template
                  >
                </small>
              </span>
              <span class="acts">
                <button
                  v-if="occursOn(block)"
                  type="button"
                  class="link"
                  :disabled="routine.busy.value"
                  @click="routine.setSkipped(block.id, day, !block.exceptions.includes(day))"
                >
                  {{ block.exceptions.includes(day) ? 'Voltar a valer' : `Pular ${dayLabel}` }}
                </button>
                <button type="button" class="link" @click="edit(block.id)">Editar</button>
                <button
                  v-if="confirmRemove !== block.id"
                  type="button"
                  class="link danger"
                  @click="confirmRemove = block.id"
                >
                  Apagar
                </button>
                <button
                  v-else
                  type="button"
                  class="link danger"
                  :disabled="routine.busy.value"
                  @click="removeBlock(block.id)"
                >
                  Confirmar
                </button>
              </span>
            </template>
            <RoutineForm
              v-else
              v-model:form="form"
              :busy="routine.busy.value"
              @save="save"
              @cancel="cancel"
            />
          </li>
        </ul>

        <RoutineForm
          v-if="editing === 'new'"
          v-model:form="form"
          class="new-form"
          :busy="routine.busy.value"
          @save="save"
          @cancel="cancel"
        />

        <p v-if="routine.message.value" class="error" role="alert">{{ routine.message.value }}</p>

        <div class="actions">
          <button type="button" class="btn" :disabled="editing === 'new'" @click="startNew">
            + Novo bloco
          </button>
          <button
            v-if="routine.blocks.value.length"
            type="button"
            class="link"
            @click="showTemplates = !showTemplates"
          >
            {{ showTemplates ? 'Esconder modelos' : 'Trocar por um modelo' }}
          </button>
          <button type="button" class="btn main" @click="routine.dismiss()">Fechar</button>
        </div>

        <div v-if="showTemplates && routine.blocks.value.length" class="block replace">
          <p class="hint">Trocar apaga os blocos de agora e põe os do modelo no lugar.</p>
          <ul class="templates">
            <li v-for="tpl in routine.templates.value" :key="tpl.id">
              <button
                type="button"
                class="tpl"
                :disabled="routine.busy.value"
                @click="replaceWith(tpl.id)"
              >
                <strong>{{
                  confirmTemplate === tpl.id ? 'Toque de novo para trocar' : tpl.name
                }}</strong>
                <span>{{ tpl.description }}</span>
              </button>
            </li>
          </ul>
        </div>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  emptyForm,
  formFrom,
  formatDays,
  formatDuration,
  kindLabel,
  toClock,
  type RoutineBlockView,
  type RoutineForm as RoutineFormData,
} from '~/composables/utils/routineEditor';
import { useRoutineEditor } from '~/features/day/composables/useRoutineEditor';
import RoutineForm from '~/features/day/components/RoutineForm.vue';

const props = defineProps<{ day: string }>();

const routine = useRoutineEditor();
/** 'new', o id do bloco em edição ou null */
const editing = ref<string | null>(null);
const form = ref<RoutineFormData>(emptyForm());
const confirmRemove = ref<string | null>(null);
const showTemplates = ref(false);
const confirmTemplate = ref<string | null>(null);

const WEEKDAY_LONG = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const weekday = computed(() => new Date(`${props.day}T12:00:00`).getDay());
const dayLabel = computed(
  () => `${WEEKDAY_LONG[weekday.value]} ${props.day.slice(8)}/${props.day.slice(5, 7)}`,
);
const occursOn = (block: RoutineBlockView) => block.daysOfWeek.includes(weekday.value);

watch(routine.open, (isOpen) => {
  if (isOpen) return;
  editing.value = null;
  confirmRemove.value = null;
  showTemplates.value = false;
  confirmTemplate.value = null;
});

function startNew() {
  form.value = emptyForm();
  editing.value = 'new';
}

function edit(id: string) {
  const block = routine.blocks.value.find((b) => b.id === id);
  if (!block) return;
  form.value = formFrom(block);
  editing.value = id;
}

function cancel() {
  editing.value = null;
}

async function save() {
  const id = editing.value && editing.value !== 'new' ? editing.value : undefined;
  if (await routine.save(form.value, id)) editing.value = null;
}

async function removeBlock(id: string) {
  confirmRemove.value = null;
  await routine.remove(id);
}

async function replaceWith(templateId: string) {
  // trocar apaga a rotina de agora: pede um segundo toque
  if (confirmTemplate.value !== templateId) {
    confirmTemplate.value = templateId;
    return;
  }
  confirmTemplate.value = null;
  if (await routine.applyTemplate(templateId, true)) showTemplates.value = false;
}
</script>

<style scoped>
.rt-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2500;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(10, 4, 0, 0.72);
}
.rt {
  position: relative;
  width: min(760px, 100%);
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
.block h3 {
  margin: 0 0 6px;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.05rem;
}
.hint,
.empty {
  margin: 0 0 8px;
  font-size: 0.9rem;
  font-style: italic;
  color: #6a4520;
}
.error {
  margin: 8px 0 0;
  color: #8a1c10;
  font-weight: 600;
}
.templates {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 8px;
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
}
.tpl {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  height: 100%;
  padding: 8px 10px;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 8px;
  background: rgba(255, 244, 214, 0.6);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.tpl span {
  font-size: 0.85rem;
  color: #6a4520;
}
.tpl:hover:not(:disabled) {
  background: rgba(253, 224, 71, 0.45);
}
.blocks {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  padding: 6px 8px;
  border-left: 4px solid #a9672a;
  border-radius: 0 6px 6px 0;
  background: rgba(106, 69, 32, 0.08);
}
.row.is-open {
  display: block;
}
.when {
  display: flex;
  flex-direction: column;
  min-width: 52px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.when small,
.what small {
  font-size: 0.8rem;
  font-weight: 400;
  color: #6a4520;
}
.what {
  display: flex;
  flex: 1 1 200px;
  flex-direction: column;
  min-width: 0;
}
.anchor {
  font-style: normal;
  font-weight: 700;
  color: #8a4a10;
}
.acts {
  display: flex;
  gap: 10px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.actions .main {
  margin-left: auto;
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
.btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.link {
  padding: 2px 0;
  border: 0;
  background: none;
  color: #6a3a10;
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}
.link.danger {
  color: #8a1c10;
}
.replace {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid rgba(90, 55, 20, 0.3);
}
.new-form {
  margin-bottom: 12px;
}
</style>
