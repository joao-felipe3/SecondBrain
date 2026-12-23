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
  rows: ReadonlyArray<readonly [string, ...string[]]>;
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
  color: #c9bfb6;
  cursor: pointer;
  text-decoration: underline;
}

summary:focus-visible {
  outline: 3px solid #ffe19a;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

td,
th {
  padding: 5px 6px;
  border-bottom: 1px solid #443b41;
  font-weight: 400;
  text-align: right;
}

th:first-child {
  text-align: left;
}

.note {
  margin-top: 8px;
  color: #c9bfb6;
}
</style>
