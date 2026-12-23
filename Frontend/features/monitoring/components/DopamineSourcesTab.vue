<template>
  <div class="dopamine-tab">
    <p class="dopamine-note">
      Vale para o Guardião instalado no seu computador. As mudanças chegam a ele em até 30 segundos.
    </p>

    <p v-if="error" class="dopamine-error" role="alert">{{ error }}</p>

    <SourceLockCard />

    <GuardianControls
      v-if="guardian"
      :schedule="guardian.schedule"
      @change="run({ schedule: $event })"
    />

    <GuardianSoftBlockCard
      v-if="guardian"
      :soft-block="guardian.softBlock"
      @change="run({ softBlock: $event })"
    />

    <section
      v-for="category in guardian?.categories ?? []"
      :key="`${category.id}-${revision}`"
      class="dopamine-card"
      :class="{ 'is-off': !category.enabled }"
      :aria-label="LABELS[category.id]"
    >
      <header class="dopamine-head">
        <label class="dopamine-toggle">
          <input
            type="checkbox"
            :checked="category.enabled"
            @change="save({ id: category.id, enabled: !category.enabled })"
          />
          <strong>{{ LABELS[category.id] }}</strong>
        </label>
        <label class="dopamine-quota">
          <span>Cota por dia (min)</span>
          <input
            type="number"
            min="5"
            max="720"
            placeholder="sem"
            :value="category.dailyQuotaMinutes ?? ''"
            :disabled="!category.enabled"
            @change="saveQuota(category.id, $event)"
          />
        </label>
      </header>

      <p v-if="usageOf(category)" class="dopamine-usage">
        <progress
          v-if="category.dailyQuotaMinutes"
          :max="category.dailyQuotaMinutes * 60"
          :value="usedSeconds(category.id)"
          :aria-label="`Cota de ${LABELS[category.id]}`"
        />
        <span>{{ usageOf(category) }}</span>
      </p>

      <ul class="dopamine-sources">
        <li v-for="source in category.sources" :key="`${source.matchType}:${source.pattern}`">
          <span :title="TYPE_LABELS[source.matchType]">{{ source.pattern }}</span>
          <button
            type="button"
            :aria-label="`Remover ${source.pattern}`"
            @click="removeSource(category, source)"
          >
            ✕
          </button>
        </li>
      </ul>

      <form class="dopamine-add" @submit.prevent="addSource(category)">
        <select v-model="drafts[category.id].matchType" aria-label="Tipo da fonte">
          <option v-for="(label, type) in TYPE_LABELS" :key="type" :value="type">{{ label }}</option>
        </select>
        <input
          v-model="drafts[category.id].pattern"
          type="text"
          maxlength="80"
          :placeholder="PLACEHOLDERS[drafts[category.id].matchType]"
          :aria-label="`Nova fonte de ${LABELS[category.id]}`"
        />
        <button type="submit" :disabled="!drafts[category.id].pattern.trim()">Adicionar</button>
      </form>
    </section>

    <label v-if="guardian" class="dopamine-toggle dopamine-share">
      <input
        type="checkbox"
        :checked="guardian.shareDetails"
        @change="run({ shareDetails: !guardian.shareDetails })"
      />
      <span>
        Guardar também o site ou o app de cada registro. Desligado, só ficam a categoria, a duração e o
        horário. O endereço completo e o título da janela nunca são guardados.
      </span>
    </label>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { toApiError } from '~/composables/api/http';
import GuardianControls from '~/features/monitoring/components/GuardianControls.vue';
import SourceLockCard from '~/features/monitoring/components/SourceLockCard.vue';
import GuardianSoftBlockCard from '~/features/monitoring/components/GuardianSoftBlockCard.vue';
import {
  DOPAMINE_CATEGORY_LABELS as LABELS,
  useMonitoring,
  type DopamineCategoryId,
  type DopamineCategoryView,
  type DopamineMatchType,
  type DopamineSourceView,
  type GuardianConfigPatch,
} from '~/composables/useMonitoring';

const TYPE_LABELS: Record<DopamineMatchType, string> = {
  domain: 'Site',
  app: 'Aplicativo',
  title: 'Título da janela',
};
const PLACEHOLDERS: Record<DopamineMatchType, string> = {
  domain: 'youtube.com',
  app: 'steam.exe',
  title: 'parte do título',
};

const { guardian, guardianUsage, loadGuardian, loadGuardianUsage, updateGuardian } = useMonitoring();
const error = ref('');
/** muda quando uma gravação falha, para os campos voltarem ao que está salvo */
const revision = ref(0);

const drafts = reactive(
  Object.fromEntries(
    Object.keys(LABELS).map((id) => [id, { matchType: 'domain', pattern: '' }]),
  ) as Record<DopamineCategoryId, DopamineSourceView>,
);

onMounted(() => {
  void loadGuardian();
  void loadGuardianUsage();
});

const usedSeconds = (id: DopamineCategoryId) => guardianUsage.value?.[id] ?? 0;

/** Vazio quando não há nada a dizer: sem cota e sem tempo hoje, ou contador ainda não lido. */
function usageOf(category: DopamineCategoryView): string {
  if (!guardianUsage.value || !category.enabled) return '';
  const seconds = usedSeconds(category.id);
  const minutes = Math.floor(seconds / 60);
  if (category.dailyQuotaMinutes) return `${minutes} de ${category.dailyQuotaMinutes} min hoje`;
  if (!seconds) return '';
  return seconds < 60 ? 'menos de 1 min hoje' : `${minutes} min hoje`;
}

async function run(patch: GuardianConfigPatch): Promise<boolean> {
  error.value = '';
  try {
    await updateGuardian(patch);
    return true;
  } catch (err: unknown) {
    error.value = toApiError(err).serverMessage || 'Não foi possível salvar agora. Tente de novo.';
    revision.value += 1;
    return false;
  }
}

const save = (category: NonNullable<GuardianConfigPatch['categories']>[number]) =>
  run({ categories: [category] });

function saveQuota(id: DopamineCategoryId, event: Event) {
  const input = event.target as HTMLInputElement;
  const minutes = input.value === '' ? null : Math.round(Number(input.value));
  if (minutes !== null && (minutes < 5 || minutes > 720)) {
    error.value = 'A cota vai de 5 a 720 minutos. Deixe em branco para não ter cota.';
    return;
  }
  void save({ id, dailyQuotaMinutes: minutes });
}

async function addSource(category: DopamineCategoryView) {
  const draft = drafts[category.id];
  const saved = await save({ id: category.id, sources: [...category.sources, { ...draft }] });
  if (saved) draft.pattern = '';
}

function removeSource(category: DopamineCategoryView, source: DopamineSourceView) {
  void save({
    id: category.id,
    sources: category.sources.filter(
      (s) => s.matchType !== source.matchType || s.pattern !== source.pattern,
    ),
  });
}
</script>

<style scoped>
.dopamine-tab {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: #35190a;
  font-size: 12px;
}
.dopamine-note,
.dopamine-error {
  margin: 0;
  line-height: 1.45;
}
.dopamine-error {
  color: #7d1b15;
  font-weight: 700;
}
.dopamine-card {
  padding: 10px;
  background: rgba(255, 246, 224, 0.45);
  border: 1.5px solid rgba(106, 69, 32, 0.35);
  border-radius: 10px;
}
.dopamine-card.is-off .dopamine-sources {
  opacity: 0.55;
}
.dopamine-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
}
.dopamine-usage {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0 0;
}
.dopamine-usage progress {
  flex: 1;
  min-width: 0;
  height: 8px;
  appearance: none;
  border: 0;
  border-radius: 4px;
  overflow: hidden;
  background: rgba(106, 69, 32, 0.25);
}
.dopamine-usage progress::-webkit-progress-bar {
  background: transparent;
}
.dopamine-usage progress::-webkit-progress-value {
  background: #9a6424;
}
.dopamine-usage progress::-moz-progress-bar {
  background: #9a6424;
}
.dopamine-toggle,
.dopamine-quota {
  display: flex;
  align-items: center;
  gap: 6px;
}
.dopamine-toggle {
  cursor: pointer;
}
.dopamine-quota input {
  width: 64px;
}
.dopamine-sources {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 10px 0;
  padding: 0;
  list-style: none;
}
.dopamine-sources li {
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 2px 4px 2px 8px;
  background: rgba(255, 252, 242, 0.85);
  border: 1px solid rgba(106, 69, 32, 0.45);
  border-radius: 999px;
  overflow-wrap: anywhere;
}
.dopamine-sources button {
  min-width: 24px;
  min-height: 24px;
  background: none;
  border: none;
  color: #5a3414;
  cursor: pointer;
}
.dopamine-add {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dopamine-add input {
  flex: 1;
  min-width: 120px;
}
.dopamine-add select,
.dopamine-add input,
.dopamine-quota input {
  padding: 5px 8px;
  background: rgba(255, 252, 242, 0.85);
  border: 1px solid rgba(106, 69, 32, 0.45);
  border-radius: 6px;
  color: #35190a;
  font-size: 12px;
}
.dopamine-add button {
  padding: 4px 9px;
  background: linear-gradient(180deg, #f3d79b 0%, #dfba72 100%);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  color: #35190a;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}
.dopamine-add button:disabled {
  opacity: 0.55;
  cursor: default;
}
.dopamine-share {
  align-items: flex-start;
  line-height: 1.45;
}
</style>
