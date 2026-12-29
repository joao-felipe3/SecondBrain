<!--
  A Torre de Vigília: como a pessoa quer se proteger das distrações (ADR-038). À esquerda, como o Guardião está e os seis
  assuntos, cada um com o seu estado; à direita, um assunto por vez. No celular a lista é a primeira tela, e o assunto abre
  no lugar dela.
-->
<template>
  <div
    ref="sheet"
    class="paper-sheet vigil-tower"
    role="dialog"
    aria-modal="true"
    aria-label="Torre de Vigília"
  >
    <button
      ref="closeBtn"
      type="button"
      class="sheet-corner sheet-close"
      title="Fechar a Torre de Vigília"
      aria-label="Fechar a Torre de Vigília"
      @click="closeDrawer"
    >
      <UiWaxSeal color="red" size="sm" icon="✕" interactive />
    </button>

    <div v-if="!isPhone || !topic" class="tower-side">
      <div class="tower-head">
        <h2 class="tower-title">Torre de Vigília</h2>
      </div>
      <div class="watch">
        <VigilIcon v-if="isPhone" name="lantern" class="lamp" />
        <VigilStatus />
      </div>
      <p v-if="isPhone" class="tower-plate is-sign">A vigília</p>
      <nav aria-label="Assuntos da Torre">
        <ul class="topics">
          <li v-for="item in topics" :key="item.id">
            <button
              :id="`vigil-topic-${item.id}`"
              type="button"
              class="topic"
              :aria-current="topic === item.id || undefined"
              @click="open(item.id)"
            >
              <VigilIcon v-if="isPhone" :name="item.id" class="medal" />
              <strong>{{ item.label }}</strong>
              <small>{{ item.state }}</small>
            </button>
          </li>
        </ul>
      </nav>
      <p class="note tower-foot">
        <span class="foot-note">O que você muda chega ao computador em até 30 segundos.</span>
        <NuxtLink to="/evolution?tab=focus" class="link" @click="closeDrawer">
          Ver a semana do Guardião
        </NuxtLink>
      </p>
      <span v-if="isPhone" class="tower-desk" aria-hidden="true"></span>
    </div>

    <VigilTopicPane v-if="current" :key="current.id" :topic="current" @back="back" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import UiWaxSeal from '~/components/ui/diegetic/UiWaxSeal.vue';
import { useBackButton } from '~/composables/ui/useBackButton';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useMonitoring, type MonitoringTopic } from '~/composables/useMonitoring';
import VigilIcon from '~/features/monitoring/components/VigilIcon.vue';
import VigilStatus from '~/features/monitoring/components/VigilStatus.vue';
import VigilTopicPane from '~/features/monitoring/components/VigilTopicPane.vue';
import { useVigilTopics } from '~/features/monitoring/composables/useVigilTopics';

const { drawerTopic, closeDrawer } = useMonitoring();
const { isPhone } = usePhoneLayout();
const topics = useVigilTopics();

const topic = computed<MonitoringTopic | null>(
  () => drawerTopic.value ?? (isPhone.value ? null : 'sources'),
);
const current = computed(() => topics.value.find(({ id }) => id === topic.value));

const sheet = ref<HTMLElement | null>(null);
const closeBtn = ref<HTMLButtonElement | null>(null);

function open(id: MonitoringTopic) {
  drawerTopic.value = id;
  // no celular a folha inteira rola: o assunto começa do alto
  if (isPhone.value) sheet.value?.scrollTo?.({ top: 0, behavior: 'instant' });
}

/** Do assunto para a lista, no celular: o foco volta para a linha de onde a pessoa saiu. */
async function back() {
  const from = topic.value;
  drawerTopic.value = null;
  await nextTick();
  document.getElementById(`vigil-topic-${from}`)?.focus();
}

useBackButton(() => {
  if (isPhone.value && topic.value) void back();
  else closeDrawer();
});

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeDrawer();
};
onMounted(() => {
  document.addEventListener('keydown', onKeydown);
  closeBtn.value?.focus();
});
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<style scoped src="~/assets/css/sheet-frame.css"></style>
<style scoped src="~/assets/css/sheet-parts.css"></style>
<!-- o desenho do celular vale para a folha e para o que cada assunto põe dentro dela -->
<style src="./vigilPhone.css"></style>
<style scoped>
.tower-side {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
  min-height: 0;
}

.tower-title {
  margin: 0;
  font-family: var(--font-guild-title, serif);
  font-size: 1.8rem;
  font-weight: 400;
  line-height: 1.1;
}

.topics {
  margin: 0;
  padding: 0;
  list-style: none;
}

.topic {
  position: relative;
  display: block;
  width: 100%;
  min-height: 3.1rem;
  padding: 0.35rem 0.8rem;
  font: inherit;
  text-align: left;
  color: var(--ink);
  background: none;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}

.topic:hover {
  background: rgba(255, 249, 232, 0.45);
}

.topic:focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: -2px;
}

.topic[aria-current] {
  background: var(--slip);
  box-shadow: inset 3px 0 0 #8e1408;
}

.topic strong {
  display: block;
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.3;
}

.topic small {
  display: block;
  min-height: 1.15rem;
  overflow: hidden;
  font-size: 0.8rem;
  line-height: 1.15rem;
  color: var(--ink-soft);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tower-foot {
  margin-top: auto;
}

.tower-foot .link {
  display: block;
  width: fit-content;
  margin-top: 0.2rem;
}

/* janela baixa: a coluna aperta para caber inteira */
@media (max-height: 700px) {
  .tower-side {
    gap: 0.5rem;
  }

  .tower-title {
    font-size: 1.5rem;
  }

  .topic {
    min-height: 2.5rem;
    padding-block: 0.15rem;
  }

  .topic strong {
    font-size: 0.9rem;
    line-height: 1.2;
  }

  .topic small {
    min-height: 1rem;
    font-size: 0.75rem;
    line-height: 1rem;
  }

  html:not(.is-phone) .foot-note {
    display: none;
  }
}
</style>
