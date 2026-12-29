<!-- "Nunca é distração": o que o Guardião ignora mesmo estando nas listas. São as regras locais de privacidade. -->
<template>
  <SourceRow
    class="is-free"
    title="Nunca é distração"
    :icon="isPhone ? 'allowed' : undefined"
    :summary="allowed.map((rule) => rule.pattern).join(', ') || 'Nada aqui ainda'"
    :open="open"
    @toggle="emit('toggle')"
  >
    <p class="note">
      O Guardião ignora o que está aqui, mesmo que também esteja numa lista acima. Vale para sites,
      programas e palavras do título da janela.
    </p>
    <PatternList
      :items="items"
      :kinds="KINDS"
      label="O que nunca é distração"
      :busy="busy"
      :max-length="120"
      :add="add"
      @remove="(id) => attempt(() => removePrivacyRule(id))"
    />
    <p v-if="error" class="problem" role="alert">{{ error }}</p>
  </SourceRow>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useMonitoring, type PrivacyMatchType } from '~/composables/useMonitoring';
import PatternList from '~/features/monitoring/components/PatternList.vue';
import SourceRow from '~/features/monitoring/components/SourceRow.vue';
import { useAttempt } from '~/features/monitoring/composables/useAttempt';
import { siteOf } from '~/features/monitoring/utils/siteOf';

defineProps<{ open: boolean }>();
const emit = defineEmits<{ toggle: [] }>();

const KINDS: ReadonlyArray<{ id: PrivacyMatchType; label: string; example: string }> = [
  { id: 'domain', label: 'Site', example: 'classroom.google.com' },
  { id: 'app', label: 'Programa', example: 'figma.exe' },
  { id: 'keyword', label: 'Palavra', example: 'palavra do título' },
];

const { rules, savePrivacyRule, removePrivacyRule } = useMonitoring();
const { isPhone } = usePhoneLayout();
const { busy, error, attempt } = useAttempt();

const allowed = computed(() =>
  rules.value.filter((rule) => !rule.recordSignal || rule.forcedLabel === 'productive'),
);
const items = computed(() =>
  allowed.value.map(({ _id, pattern, matchType }) => ({
    id: _id,
    text: pattern,
    note: matchType === 'keyword' ? '(palavra)' : undefined,
  })),
);

async function add(text: string, matchType: PrivacyMatchType): Promise<boolean> {
  const pattern = matchType === 'domain' ? siteOf(text) : text.toLowerCase();
  if (!pattern) return false;
  return attempt(() =>
    savePrivacyRule({
      pattern,
      matchType,
      recordSignal: true,
      allowAi: true,
      forcedLabel: 'productive',
    }),
  );
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
