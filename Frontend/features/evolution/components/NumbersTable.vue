<!-- Os números de um gráfico, para quem prefere ler ou não usa o mouse. -->
<template>
  <details>
    <summary>Ver os números</summary>
    <table>
      <thead>
        <tr>
          <th v-for="name in head" :key="name" scope="col">{{ name }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="[name, ...values] in rows" :key="name">
          <th scope="row">{{ name }}</th>
          <td v-for="(value, i) in values" :key="i">{{ value }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="note" class="note">{{ note }}</p>
  </details>
</template>

<script setup lang="ts">
defineProps<{
  head: readonly string[];
  /** a primeira coluna dá nome à linha */
  rows: ReadonlyArray<readonly string[]>;
  note?: string;
}>();
</script>

<style scoped>
details {
  margin-top: 10px;
  font-size: 0.875rem;
}

summary {
  display: flex;
  align-items: center;
  min-height: 44px;
  color: var(--evo-muted, #c9bfb6);
  cursor: pointer;
  text-decoration: underline;
}

summary:focus-visible {
  outline: 3px solid var(--evo-accent, #ffe19a);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

td,
th {
  padding: 5px 6px;
  border-bottom: 1px solid var(--evo-line, #443b41);
  font-weight: 400;
  text-align: right;
}

th:first-child {
  text-align: left;
}

/* no celular, "Ver os números" é um botão de verdade */
html.is-phone details {
  text-align: center;
}

html.is-phone summary {
  display: inline-flex;
  gap: 8px;
  padding: 0 22px;
  border: 1px solid #a98248;
  border-radius: 99px;
  background: #fff6dc;
  box-shadow:
    inset 0 0 0 3px #f3e3c0,
    0 2px 5px rgba(0, 0, 0, 0.2);
  color: #4a3520;
  font-weight: 600;
  list-style: none;
  text-decoration: none;
}

html.is-phone table {
  text-align: left;
}

.note {
  margin-top: 8px;
  color: var(--evo-muted, #c9bfb6);
}
</style>
