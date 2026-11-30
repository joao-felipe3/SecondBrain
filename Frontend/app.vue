<template>
  <div>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <ClientOnly>
      <NoticeHost />
      <ConfirmHost />
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import NoticeHost from '~/components/shared/NoticeHost.vue';
import ConfirmHost from '~/components/shared/ConfirmHost.vue';
</script>

<style>
body {
  background-image: url('/assets/img/background.jpg');
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  background-attachment: fixed;
}

html,
body,
#app {
  height: 100%;
  margin: 0;
}
</style>
