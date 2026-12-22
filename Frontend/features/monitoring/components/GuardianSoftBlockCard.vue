<template>
  <section class="soft-block" aria-label="Bloqueio suave">
    <strong>Enquanto o cronômetro roda</strong>
    <p class="soft-hint">
      A tela da intenção cobre as fontes das listas. "Deixar passar" libera até o fim da sessão.
    </p>
    <label>
      <input
        type="checkbox"
        :checked="softBlock.focus"
        @change="emit('change', { focus: !softBlock.focus })"
      />
      Cobrir durante o foco
    </label>
    <label>
      <input
        type="checkbox"
        :checked="softBlock.breaks"
        @change="emit('change', { breaks: !softBlock.breaks })"
      />
      Cobrir nas pausas, junto com estes sites:
    </label>
    <template v-if="softBlock.breaks">
      <ul v-if="domains.length" class="soft-domains">
        <li v-for="domain in domains" :key="domain">
          <span>{{ domain }}</span>
          <button type="button" :aria-label="`Tirar ${domain}`" :disabled="busy" @click="drop(domain)">
            ✕
          </button>
        </li>
      </ul>
      <form class="soft-add" @submit.prevent="add">
        <input
          v-model="draft"
          type="text"
          maxlength="80"
          placeholder="ex.: youtube.com"
          aria-label="Novo site da pausa"
        />
        <button type="submit" :disabled="busy || !draft.trim()">Adicionar</button>
      </form>
    </template>
    <p v-if="error" class="soft-error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { toApiError } from '~/composables/api/http';
import type { GuardianSoftBlock } from '~/composables/useMonitoring';
import { useSettings } from '~/composables/useSettings';

defineProps<{ softBlock: GuardianSoftBlock }>();
const emit = defineEmits<{ change: [patch: Partial<GuardianSoftBlock>] }>();

/** O servidor guarda até 30 e ignora o resto em silêncio. */
const MAX_DOMAINS = 30;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

const { effective, updateSettings } = useSettings();
const domains = computed(() => effective.value.breakBlockedDomains ?? []);
const draft = ref('');
const busy = ref(false);
const error = ref('');

async function save(next: string[]): Promise<boolean> {
  busy.value = true;
  error.value = '';
  try {
    await updateSettings(undefined, { breakBlockedDomains: next });
    return true;
  } catch (err: unknown) {
    error.value = toApiError(err).serverMessage || 'Não foi possível salvar agora. Tente de novo.';
    return false;
  } finally {
    busy.value = false;
  }
}

const drop = (domain: string) => save(domains.value.filter((d) => d !== domain));

async function add() {
  const domain =
    draft.value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split(/[/?#:]/)[0] ?? '';
  if (!DOMAIN.test(domain)) {
    error.value = 'Escreva um site, como youtube.com.';
    return;
  }
  if (domains.value.length >= MAX_DOMAINS) {
    error.value = `A lista da pausa aceita até ${MAX_DOMAINS} sites.`;
    return;
  }
  if (domains.value.includes(domain) || (await save([...domains.value, domain]))) draft.value = '';
}
</script>

<style scoped>
.soft-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  background: rgba(255, 246, 224, 0.45);
  border: 1.5px solid rgba(106, 69, 32, 0.35);
  border-radius: 10px;
}
.soft-block label {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}
.soft-hint,
.soft-error {
  margin: 0;
  line-height: 1.45;
}
.soft-error {
  color: #7d1b15;
  font-weight: 700;
}
.soft-domains {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.soft-domains li {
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
.soft-domains button {
  min-width: 24px;
  min-height: 24px;
  background: none;
  border: none;
  color: #5a3414;
  cursor: pointer;
}
.soft-add {
  display: flex;
  gap: 6px;
}
.soft-add input {
  flex: 1;
  min-width: 0;
  padding: 5px 8px;
  background: rgba(255, 252, 242, 0.85);
  border: 1px solid rgba(106, 69, 32, 0.45);
  border-radius: 6px;
  color: #35190a;
  font-size: 12px;
}
.soft-add button {
  padding: 4px 9px;
  background: linear-gradient(180deg, #f3d79b 0%, #dfba72 100%);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  color: #35190a;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}
.soft-add button:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
