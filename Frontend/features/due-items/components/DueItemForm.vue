<!-- Criar ou mudar um registro com vencimento. O tipo sugere a repetição e a antecedência de costume. -->
<template>
  <form
    class="due-form"
    novalidate
    :aria-label="item ? `Mudar “${item.name}”` : 'Novo vencimento'"
    @submit.prevent="submit"
  >
    <div class="kinds" role="group" aria-label="Tipo">
      <button
        v-for="(info, id) in DUE_KINDS"
        :key="id"
        type="button"
        class="kind"
        :aria-pressed="kind === id"
        @click="chooseKind(id)"
      >
        <span aria-hidden="true">{{ info.icon }}</span> {{ info.title }}
      </button>
    </div>
    <label class="field is-wide">
      <span>Nome</span>
      <input
        ref="nameEl"
        v-model="name"
        type="text"
        maxlength="80"
        :placeholder="DUE_KINDS[kind].example"
      />
    </label>
    <label class="field">
      <span>Vence em</span>
      <input v-model="dueOn" type="date" required />
    </label>
    <label class="field">
      <span>Repete</span>
      <select v-model="everyMonths" @change="touched = true">
        <option v-for="option in repeats" :key="option.title" :value="option.value">
          {{ option.title }}
        </option>
      </select>
    </label>
    <label class="field">
      <span>Avisar</span>
      <select v-model="noticeDays" @change="touched = true">
        <option v-for="option in notices" :key="option.title" :value="option.value">
          {{ option.title }}
        </option>
      </select>
    </label>
    <label class="field is-wide">
      <span>Anotação (opcional)</span>
      <textarea v-model="note" rows="2" maxlength="500" placeholder="Onde está o boleto, o que levar…" />
    </label>
    <p v-if="noticeDays" class="hint is-wide">
      No dia do vencimento, avisa de novo se ainda estiver aberto.
    </p>
    <p v-if="error" class="error is-wide" role="alert">{{ error }}</p>
    <div class="actions is-wide">
      <button type="submit" class="ribbon" :disabled="saving">
        {{ item ? 'Guardar' : 'Criar' }}
      </button>
      <button type="button" class="plain" @click="emit('close')">Cancelar</button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  DUE_KINDS,
  noticeOptions,
  repeatOptions,
  type DueDraft,
  type DueItem,
  type DueKind,
} from '~/composables/utils/dueItems';

const props = defineProps<{
  /** O que se vai mudar; sem ele, é um novo. */
  item?: DueItem | null;
  save: (draft: DueDraft) => Promise<string | null>;
}>();
const emit = defineEmits<{ close: [] }>();

const first = props.item;
const nameEl = ref<HTMLInputElement | null>(null);
const kind = ref<DueKind>(first?.kind ?? 'bill');
const name = ref(first?.name ?? '');
// um registro resolvido volta com uma data nova
const dueOn = ref(first && !first.closed ? first.dueOn : '');
const everyMonths = ref(first ? first.everyMonths : DUE_KINDS.bill.everyMonths);
const noticeDays = ref(first?.noticeDays ?? DUE_KINDS.bill.noticeDays);
const note = ref(first?.note ?? '');
const error = ref('');
const saving = ref(false);
/** A pessoa já escolheu a repetição ou o aviso: trocar o tipo não mexe mais neles. */
const touched = ref(Boolean(first));

const repeats = repeatOptions(first?.everyMonths ?? null);
const notices = computed(() => noticeOptions(first?.noticeDays ?? 0));

function chooseKind(id: DueKind) {
  kind.value = id;
  if (touched.value) return;
  everyMonths.value = DUE_KINDS[id].everyMonths;
  noticeDays.value = DUE_KINDS[id].noticeDays;
}

async function submit() {
  if (!name.value.trim()) error.value = 'Dê um nome ao registro.';
  else if (!dueOn.value) error.value = 'Escolha o dia em que vence.';
  else {
    saving.value = true;
    error.value =
      (await props.save({
        id: first?.id,
        name: name.value.trim(),
        kind: kind.value,
        dueOn: dueOn.value,
        everyMonths: everyMonths.value,
        noticeDays: noticeDays.value,
        note: note.value.trim() || null,
      })) ?? '';
    saving.value = false;
    if (!error.value) emit('close');
  }
}

onMounted(() => nameEl.value?.focus());
</script>

<style scoped>
.due-form {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.7rem;
  margin-bottom: 1.2rem;
  padding: 0.8rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
}

.is-wide,
.kinds {
  grid-column: 1 / -1;
}

.kinds {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.kind {
  min-height: 2.2rem;
  padding: 0.1rem 0.8rem;
  border: 1.5px solid rgba(36, 16, 2, 0.5);
  border-radius: 999px;
  background: rgba(255, 250, 235, 0.7);
  color: var(--ink);
  font: inherit;
  font-size: 1.1rem;
  cursor: pointer;
}

.kind[aria-pressed='true'] {
  border-color: #5a130b;
  background: #7d2418;
  color: #f8e3b4;
}

.field {
  display: grid;
  gap: 0.15rem;
  font-size: 1.1rem;
  color: var(--ink-soft);
}

.field :is(input, select, textarea) {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 2.5rem;
  padding: 0.25rem 0.5rem;
  border: 1.5px solid rgba(36, 16, 2, 0.5);
  border-radius: 5px;
  background: rgba(255, 252, 242, 0.9);
  color: var(--ink);
  font: inherit;
  font-size: 1.15rem;
}

.field textarea {
  resize: vertical;
}

.field ::placeholder {
  color: #7d6343;
}

.hint,
.error {
  margin: 0;
  font-size: 1.1rem;
  font-style: italic;
  color: var(--ink-soft);
}

.error {
  font-weight: 700;
  color: #8e1408;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.8rem;
}

.ribbon {
  padding: 0.3rem 1.6rem;
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.25rem;
  color: #f8e3b4;
  cursor: pointer;
}

.ribbon:disabled {
  opacity: 0.6;
  cursor: default;
}

.ribbon:focus-visible {
  text-decoration: underline;
  text-underline-offset: 4px;
  filter: brightness(1.25);
}

.plain {
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 1.15rem;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.kind:focus-visible,
.plain:focus-visible,
.field :is(input, select, textarea):focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}

@media (max-width: 600px) {
  .due-form {
    grid-template-columns: minmax(0, 1fr);
  }

  .kind,
  .ribbon,
  .plain,
  .field :is(input, select) {
    min-height: 44px;
  }

  .field :is(input, select, textarea) {
    font-size: 1rem;
  }
}
</style>
