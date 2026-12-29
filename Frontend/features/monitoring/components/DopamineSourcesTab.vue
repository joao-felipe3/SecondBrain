<!-- O que o Guardião trata como distração: uma linha por categoria, que se abre para mudar, e as exceções no fim. -->
<template>
  <div class="sources-panel">
    <p v-if="active" class="callout">
      Com o contrato de foco valendo, o que você mudar aqui só vale quando ele acabar.
    </p>
    <p v-if="error" class="problem" role="alert">{{ error }}</p>
    <template v-if="isPhone && guardian">
      <dl class="tower-totals">
        <div v-for="total in totals" :key="total.label">
          <dt>{{ total.label }}</dt>
          <dd>{{ total.value }}</dd>
        </div>
      </dl>
      <p class="tower-plate">Conta como distração</p>
    </template>
    <ul v-if="guardian" class="rows">
      <SourceRow
        v-for="category in guardian.categories"
        :key="category.id"
        :title="LABELS[category.id]"
        :summary="category.sources.map((source) => source.pattern).join(', ') || 'Nada na lista'"
        :open="opened === category.id"
        :off="!category.enabled"
        :icon="isPhone ? category.id : undefined"
        :tags="isPhone ? category.sources.map(shortName) : undefined"
        @toggle="toggle(category.id)"
      >
        <template #check>
          <input
            :key="failures"
            class="use"
            type="checkbox"
            :aria-label="`Contar ${LABELS[category.id]} como distração`"
            :checked="category.enabled"
            @change="save({ id: category.id, enabled: !category.enabled })"
          />
        </template>
        <template #aside>
          <span class="usage" :class="{ 'is-none': !usageOf(category) }">
            {{ category.enabled ? usageOf(category) : 'Desligada' }}
            <progress
              v-if="category.enabled && category.dailyQuotaMinutes && guardianUsage"
              :max="category.dailyQuotaMinutes * 60"
              :value="usedSeconds(category.id)"
              :aria-label="`Cota de ${LABELS[category.id]}`"
            ></progress>
          </span>
        </template>

        <PatternList
          :items="itemsOf(category)"
          :kinds="KINDS"
          :label="`Nova fonte de ${LABELS[category.id]}`"
          :busy="busy"
          :add="(pattern, matchType) => add(category, { matchType, pattern })"
          @remove="(id) => remove(category, id)"
        />
        <label class="line quota">
          Cota por dia
          <input
            :key="failures"
            class="field"
            type="number"
            min="5"
            max="720"
            placeholder="sem"
            :value="category.dailyQuotaMinutes ?? ''"
            :disabled="!category.enabled"
            @change="saveQuota(category.id, $event)"
          />
          minutos
          <span class="note">O Guardião avisa quando ela está no fim. Em branco, sem cota.</span>
        </label>
      </SourceRow>
      <li v-if="isPhone" class="tower-plate" role="presentation">Sempre livre</li>
      <AllowedSources :open="opened === 'allowed'" @toggle="toggle('allowed')" />
    </ul>
    <section v-if="guardian" class="block study-channels" aria-labelledby="study-channels-title">
      <h3 id="study-channels-title" class="sub-title">Canais de estudo do YouTube</h3>
      <p class="note">
        Esses canais ficam sempre livres durante a trava. Só os handles e IDs cadastrados são
        sincronizados.
      </p>
      <ul class="rows">
        <li v-for="channel in guardian.studyChannels" :key="channel" class="line">
          <span>{{ channel }}</span>
          <button
            class="btn"
            type="button"
            :aria-label="`Remover ${channel}`"
            @click="removeStudyChannel(channel)"
          >
            Remover
          </button>
        </li>
      </ul>
      <form class="line dopamine-study-add" @submit.prevent="addStudyChannel">
        <input
          v-model="studyChannelDraft"
          class="field grow"
          type="text"
          maxlength="200"
          placeholder="youtube.com/@canal ou ID UC…"
          aria-label="Canal de estudo do YouTube"
        />
        <button class="btn" type="submit" :disabled="busy || !studyChannelDraft.trim()">
          Adicionar
        </button>
      </form>
    </section>
    <p v-else class="note" role="status">Carregando as listas…</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import {
  DOPAMINE_CATEGORY_LABELS as LABELS,
  useMonitoring,
  type DopamineCategoryId,
  type DopamineCategoryView,
  type DopamineMatchType,
  type DopamineSourceView,
  type GuardianConfigPatch,
} from '~/composables/useMonitoring';
import AllowedSources from '~/features/monitoring/components/AllowedSources.vue';
import PatternList from '~/features/monitoring/components/PatternList.vue';
import SourceRow from '~/features/monitoring/components/SourceRow.vue';
import { useAttempt } from '~/features/monitoring/composables/useAttempt';
import { useFocusContracts } from '~/features/monitoring/composables/useFocusContracts';
import { parseSources } from '~/composables/utils/lockSources';

const KINDS: ReadonlyArray<{ id: DopamineMatchType; label: string; example: string }> = [
  { id: 'domain', label: 'Site', example: 'youtube.com' },
  { id: 'app', label: 'Programa', example: 'steam.exe' },
  { id: 'title', label: 'Título da janela', example: 'parte do título' },
];

const { guardian, guardianUsage, updateGuardian } = useMonitoring();
const { active } = useFocusContracts();
const { busy, error, failures, attempt } = useAttempt();
const studyChannelDraft = ref('');
const { isPhone } = usePhoneLayout();

/** O resumo do alto, no celular: só as listas ligadas contam, como no estado do assunto. */
const totals = computed(() => {
  const all = guardian.value?.categories ?? [];
  const on = all.filter((category) => category.enabled);
  const seconds = Object.values(guardianUsage.value ?? {}).reduce((total, n) => total + n, 0);
  return [
    { label: 'listas ligadas', value: `${on.length} de ${all.length}` },
    {
      label: 'fontes vigiadas',
      value: on.reduce((total, category) => total + category.sources.length, 0),
    },
    { label: 'hoje', value: guardianUsage.value ? `${Math.floor(seconds / 60)} min` : '—' },
  ];
});

/** "g1.globo.com" vira "g1"; o endereço inteiro aparece ao abrir a lista. */
const shortName = ({ pattern, matchType }: DopamineSourceView) =>
  matchType === 'title' ? pattern : pattern.replace(/(\.globo)?\.(com\.br|com|tv|exe)$/, '');

/** Uma linha aberta por vez. */
const opened = ref<DopamineCategoryId | 'allowed' | null>(null);
function toggle(id: DopamineCategoryId | 'allowed') {
  opened.value = opened.value === id ? null : id;
}

const usedSeconds = (id: DopamineCategoryId) => guardianUsage.value?.[id] ?? 0;

/** Vazio quando não há nada a dizer: sem cota e sem tempo hoje, ou contador ainda não lido. */
function usageOf(category: DopamineCategoryView): string {
  if (!guardianUsage.value) return '';
  const seconds = usedSeconds(category.id);
  const minutes = Math.floor(seconds / 60);
  if (category.dailyQuotaMinutes) return `${minutes} de ${category.dailyQuotaMinutes} min hoje`;
  if (!seconds) return '';
  return seconds < 60 ? 'menos de 1 min hoje' : `${minutes} min hoje`;
}

const save = (category: NonNullable<GuardianConfigPatch['categories']>[number]) =>
  attempt(() => updateGuardian({ categories: [category] }));

function saveQuota(id: DopamineCategoryId, event: Event) {
  const { value } = event.target as HTMLInputElement;
  const minutes = value === '' ? null : Math.round(Number(value));
  if (minutes !== null && (minutes < 5 || minutes > 720)) {
    error.value = 'A cota vai de 5 a 720 minutos. Deixe em branco para não ter cota.';
    return;
  }
  void save({ id, dailyQuotaMinutes: minutes });
}

const idOf = (source: DopamineSourceView) => `${source.matchType}:${source.pattern}`;
const itemsOf = (category: DopamineCategoryView) =>
  category.sources.map((source) => ({
    id: idOf(source),
    text: source.pattern,
    note: source.matchType === 'title' ? '(no título)' : undefined,
  }));

const add = ({ id, sources }: DopamineCategoryView, source: DopamineSourceView) =>
  save({ id, sources: [...sources, source] });
const remove = ({ id, sources }: DopamineCategoryView, removed: string) =>
  save({ id, sources: sources.filter((source) => idOf(source) !== removed) });

async function addStudyChannel() {
  error.value = '';
  const [source] = parseSources(studyChannelDraft.value);
  if (!source || source.matchType !== 'youtube-channel') {
    error.value = 'Informe um canal do YouTube por handle (@canal) ou ID (UC…).';
    return;
  }
  const channels = guardian.value?.studyChannels ?? [];
  if (channels.includes(source.pattern)) {
    error.value = 'Esse canal já está cadastrado.';
    return;
  }
  if (await attempt(() => updateGuardian({ studyChannels: [...channels, source.pattern] }))) {
    studyChannelDraft.value = '';
  }
}

function removeStudyChannel(channel: string) {
  void attempt(() =>
    updateGuardian({
      studyChannels: (guardian.value?.studyChannels ?? []).filter((item) => item !== channel),
    }),
  );
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.use {
  flex: none;
  width: 1.05rem;
  height: 1.05rem;
  margin: 0;
  accent-color: #8e1408;
}

.usage {
  flex: none;
  font-size: 0.82rem;
  text-align: right;
  color: var(--ink-soft);
}

.usage progress {
  display: block;
  width: 7rem;
  height: 5px;
  margin: 0.25rem 0 0 auto;
  overflow: hidden;
  appearance: none;
  background: rgba(92, 58, 30, 0.2);
  border: 0;
  border-radius: 3px;
}

.usage progress::-webkit-progress-bar {
  background: transparent;
}

.usage progress::-webkit-progress-value {
  background: #8e1408;
}

.usage progress::-moz-progress-bar {
  background: #8e1408;
}

.quota {
  font-size: 0.9rem;
}

.quota .field {
  width: 4.5rem;
}

html.is-phone .use {
  width: 1.4rem;
  height: 1.4rem;
}

html.is-phone .usage progress {
  width: 5rem;
}
</style>
