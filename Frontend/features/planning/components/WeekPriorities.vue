<!--
  As prioridades da semana à vista no plano do dia (Fase 17B, item 11). Sem nenhuma escolhida, não aparece: quem quer
  escolhe na Revisão da semana. A tarefa fica feita quando é concluída; o que foi escrito à mão, com um toque.
-->
<template>
  <section v-if="current.length" class="week-priorities" aria-label="Prioridades da semana">
    <h3 class="title">Prioridades da semana</h3>
    <ul class="items">
      <li v-for="item in current" :key="item.id" :title="item.name" :class="{ 'is-done': item.done }">
        <NuxtLink v-if="item.taskId && !item.done" class="entry" :to="`/tasks?taskId=${item.taskId}`">
          <span class="mark" aria-hidden="true" />
          <span class="text">{{ item.name }}</span>
        </NuxtLink>
        <span v-else-if="item.taskId" class="entry">
          <span class="mark" aria-hidden="true">✓</span>
          <span class="text">{{ item.name }}<span class="sr-only">, feita</span></span>
        </span>
        <button
          v-else
          type="button"
          class="entry"
          role="checkbox"
          :aria-checked="item.done"
          :disabled="saving"
          @click="setDone(item.id, !item.done)"
        >
          <span class="mark" aria-hidden="true">{{ item.done ? '✓' : '' }}</span>
          <span class="text">{{ item.name }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useWeekPriorities } from '~/composables/useWeekPriorities';

const { current, saving, ensure, setDone } = useWeekPriorities();
onMounted(() => void ensure());
</script>

<style scoped>
/* cor, letra e espaço vêm de quem mostra: o Gabinete, a Sala de Campanhas e o celular têm papéis diferentes */
.title {
  margin: 0;
  font: inherit;
  font-weight: 700;
}

.items {
  display: flex;
  flex-direction: column;
  gap: var(--wp-gap, 2px);
  margin: 0;
  padding: 0;
  list-style: none;
}

.items li {
  min-width: 0;
}

.entry {
  display: flex;
  align-items: center;
  gap: 0.5em;
  max-width: 100%;
  min-height: var(--wp-target, 0);
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  text-decoration: none;
}

a.entry,
button.entry {
  cursor: pointer;
}

a.entry:hover .text,
button.entry:hover .text {
  text-decoration: underline;
}

.mark {
  display: grid;
  flex: none;
  place-items: center;
  box-sizing: border-box;
  width: 1.15em;
  height: 1.15em;
  border: 1.5px solid currentColor;
  border-radius: 3px;
  font-size: 0.9em;
  line-height: 1;
}

/* a tarefa se conclui no mural: a marca redonda não promete um toque aqui */
a.entry .mark {
  border-radius: 50%;
}

.text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.is-done .text {
  text-decoration: line-through;
  opacity: 0.75;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
