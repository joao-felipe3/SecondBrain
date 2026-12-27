<!-- O que o Guardião cobre enquanto o cronômetro do foco ou da pausa roda. -->
<template>
  <section class="soft-block" aria-labelledby="soft-block-title">
    <h4 id="soft-block-title" class="sub-title">Com o cronômetro rodando</h4>
    <p class="note">
      Uma tela cobre as distrações da lista. “Deixar passar” libera até o fim da sessão.
    </p>
    <label class="check">
      <input
        type="checkbox"
        :checked="softBlock.focus"
        @change="emit('change', { focus: !softBlock.focus })"
      />
      Cobrir durante o foco
    </label>
    <label class="check">
      <input
        type="checkbox"
        :checked="softBlock.breaks"
        @change="emit('change', { breaks: !softBlock.breaks })"
      />
      Cobrir também nas pausas
    </label>
    <div v-if="softBlock.breaks" class="breaks">
      <p class="note">Nas pausas, estes sites também ficam cobertos:</p>
      <PatternList
        :items="domains.map((domain) => ({ id: domain, text: domain }))"
        :kinds="[{ id: 'domain', label: 'Site', example: 'youtube.com' }]"
        label="Novo site da pausa"
        :busy="busy"
        :add="add"
        @remove="(domain) => save(domains.filter((d) => d !== domain))"
      />
      <p v-if="error" class="problem" role="alert">{{ error }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { GuardianSoftBlock } from '~/composables/useMonitoring';
import { useSettings } from '~/composables/useSettings';
import PatternList from '~/features/monitoring/components/PatternList.vue';
import { useAttempt } from '~/features/monitoring/composables/useAttempt';
import { siteOf } from '~/features/monitoring/utils/siteOf';

defineProps<{ softBlock: GuardianSoftBlock }>();
const emit = defineEmits<{ change: [patch: Partial<GuardianSoftBlock>] }>();

/** O servidor guarda até 30 e ignora o resto em silêncio. */
const MAX_DOMAINS = 30;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

const { effective, updateSettings } = useSettings();
const { busy, error, attempt } = useAttempt();
const domains = computed(() => effective.value.breakBlockedDomains ?? []);

const save = (next: string[]) => attempt(() => updateSettings(undefined, { breakBlockedDomains: next }));

async function add(text: string): Promise<boolean> {
  const domain = siteOf(text);
  if (!DOMAIN.test(domain)) {
    error.value = 'Escreva um site, como youtube.com.';
    return false;
  }
  if (domains.value.length >= MAX_DOMAINS) {
    error.value = `A lista da pausa aceita até ${MAX_DOMAINS} sites.`;
    return false;
  }
  return domains.value.includes(domain) || save([...domains.value, domain]);
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped src="./vigilTower.css"></style>
<style scoped>
.soft-block {
  padding-top: 0.9rem;
  border-top: 1px solid rgba(92, 58, 30, 0.18);
}

.soft-block > .check {
  margin-top: 0.55rem;
}

.breaks {
  margin: 0.5rem 0 0 1.65rem;
}

.breaks > * + * {
  margin-top: 0.5rem;
}

html.is-phone .breaks {
  margin-left: 0;
}
</style>
