<template>
  <TasksMural />
</template>

<script setup lang="ts">
import TasksMural from '~/features/tasks/components/page/TasksMural.vue';

// o Mural de Contratos é uma cena em tela cheia (como o saguão): sem o layout padrão com menu lateral.
// `/task` (e `/Task`) é o endereço antigo: continua abrindo o mural, com a consulta (`?taskId=...`) intacta,
// para links e favoritos que já existem.
definePageMeta({
  layout: false,
  alias: ['/task'],
});
</script>
