<!-- O que o Guardião viu e o que a pessoa anotou, para corrigir o que foi lido errado. -->
<template>
  <div class="seen">
    <p v-if="!signals.length" class="lead">
      Nada ainda. Aqui aparece cada visita que o Guardião viu e o que você anotou na Vigília.
    </p>
    <template v-else>
      <div class="line toolbar">
        <label class="check">
          <input v-model="createLocalRule" type="checkbox" />
          A correção vale também para as próximas vezes
        </label>
        <button type="button" class="link" @click="loadSignals()">Atualizar</button>
      </div>

      <ul class="rows">
        <li v-for="sig in visible" :key="sig._id" class="signal">
          <div class="signal-text">
            <p class="what">
              {{ titleOf(sig) }}
              <b v-if="sig.appOrSite || sig.extractedHost">· {{ sig.appOrSite || sig.extractedHost }}</b>
            </p>
            <p class="note">{{ metaOf(sig) }}</p>
            <!-- a visita da lista não precisa de explicação: o motivo é sempre o mesmo -->
            <p v-if="sig.rationale && !sig.dopamineCategory" class="note">“{{ sig.rationale }}”</p>
          </div>
          <div class="fix" role="group" aria-label="Corrigir classificação">
            <button
              v-for="cat in CATEGORIES"
              :key="cat.value"
              type="button"
              class="vigil-fix-btn"
              :class="{ 'is-current': sig.classification === cat.value }"
              :aria-pressed="sig.classification === cat.value"
              :disabled="savingId === sig._id"
              @click="correctSignal(sig, cat.value)"
            >
              {{ cat.label }}
            </button>
          </div>
        </li>
      </ul>
      <button v-if="older" type="button" class="btn" @click="showAll = true">
        Ver os {{ older }} mais antigos
      </button>
    </template>

    <div v-if="guardian" class="block">
      <label class="check share">
        <input
          :key="failures"
          type="checkbox"
          :checked="guardian.shareDetails"
          @change="attempt(() => updateGuardian({ shareDetails: !guardian!.shareDetails }))"
        />
        <span>
          Guardar também o site ou o programa de cada visita. Desligado, só ficam a categoria, a duração
          e o horário. O endereço completo e o título da janela nunca são guardados.
        </span>
      </label>
    </div>
    <p v-if="error" class="problem" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import {
  DOPAMINE_CATEGORY_LABELS,
  useMonitoring,
  type ContextSignalView,
  type SignalClassification,
} from '~/composables/useMonitoring';
import { whenText } from '~/composables/utils/taskReminder';
import { useAttempt } from '~/features/monitoring/composables/useAttempt';

const CATEGORIES: Array<{ value: SignalClassification; label: string }> = [
  { value: 'productive', label: 'Produtivo' },
  { value: 'neutral', label: 'Neutro' },
  { value: 'distracted', label: 'Distração' },
];
const SOURCES: Record<ContextSignalView['classificationSource'], string> = {
  ai: 'lido pela IA',
  'user-corrected': 'corrigido por você',
  'privacy-rule': 'pela sua regra',
  guardian: 'visto pelo Guardião',
  heuristic: 'palpite do app',
};

const { signals, guardian, loadSignals, submitFeedback, updateGuardian } = useMonitoring();
const { error, failures, attempt } = useAttempt();

/** No celular a lista rola: começa pelos mais recentes. No computador ela já vira páginas. */
const PHONE_RECENT = 10;
const { isPhone } = usePhoneLayout();
const showAll = ref(false);
const visible = computed(() =>
  isPhone.value && !showAll.value ? signals.value.slice(0, PHONE_RECENT) : signals.value,
);
const older = computed(() => signals.value.length - visible.value.length);

const createLocalRule = ref(true);
const savingId = ref<string | null>(null);

/** A visita do Guardião é a categoria e o site; o que a pessoa anotou é o que ela escreveu. */
const titleOf = ({ dopamineCategory, sanitizedText }: ContextSignalView) =>
  dopamineCategory ? DOPAMINE_CATEGORY_LABELS[dopamineCategory] : sanitizedText;

/** "hoje às 14:32 · 6 min · visto pelo Guardião". A confiança só diz algo quando foi um palpite. */
function metaOf(sig: ContextSignalView): string {
  const { occurredAt, durationSeconds, classificationSource, confidence } = sig;
  const guessed = classificationSource === 'ai' || classificationSource === 'heuristic';
  return [
    whenText(occurredAt),
    durationSeconds &&
      (durationSeconds < 60 ? 'menos de 1 min' : `${Math.round(durationSeconds / 60)} min`),
    SOURCES[classificationSource],
    guessed && `Confiança: ${Math.round((confidence ?? 0) * 100)}%`,
  ]
    .filter(Boolean)
    .join(' · ');
}

async function correctSignal(sig: ContextSignalView, target: SignalClassification) {
  savingId.value = sig._id;
  await attempt(() =>
    submitFeedback(sig._id, {
      classification: target,
      createRule: createLocalRule.value,
      allowAi: createLocalRule.value ? false : undefined,
      rulePattern: sig.extractedHost || sig.appOrSite || undefined,
      matchType: sig.extractedHost ? 'domain' : sig.appOrSite ? 'app' : 'keyword',
    }),
  );
  savingId.value = null;
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.seen > * + * {
  margin-top: 0.7rem;
}

.toolbar {
  justify-content: space-between;
}

.signal {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.45rem 0;
  break-inside: avoid;
}

.signal-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.what {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.35;
}

.fix {
  display: flex;
  flex: none;
}

/* as três leituras num controle só */
.vigil-fix-btn {
  min-height: 2rem;
  padding: 0.15rem 0.6rem;
  font: inherit;
  font-size: 0.8rem;
  color: var(--ink-soft);
  background: none;
  border: 1px solid var(--line);
  cursor: pointer;
}

.vigil-fix-btn + .vigil-fix-btn {
  border-left: 0;
}

.vigil-fix-btn:first-child {
  border-radius: 8px 0 0 8px;
}

.vigil-fix-btn:last-child {
  border-radius: 0 8px 8px 0;
}

.vigil-fix-btn.is-current {
  font-weight: 600;
  color: var(--ink);
  background: linear-gradient(180deg, hsl(45, 85%, 74%), hsl(41, 78%, 62%));
}

.vigil-fix-btn:focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: 2px;
}

.share {
  width: auto;
  font-size: 0.85rem;
  color: var(--ink-soft);
}

html.is-phone .signal {
  flex-direction: column;
  align-items: stretch;
  gap: 0.35rem;
  padding: 0.7rem 0;
}

html.is-phone .vigil-fix-btn {
  flex: 1;
  min-height: 44px;
  font-size: 0.9rem;
}
</style>
