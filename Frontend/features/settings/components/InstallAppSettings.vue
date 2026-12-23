<template>
  <!-- só aparece quando o navegador deixa instalar e o app ainda não está instalado -->
  <div v-if="way" class="install-app mt-3">
    <strong>Instalar no aparelho</strong>
    <p class="install-text">
      Abre pelo ícone, em tela cheia, e funciona sem internet para check-in, descarga de ideias e foco.
    </p>
    <button v-if="way === 'button'" type="button" class="install-button" @click="install">
      Instalar
    </button>
    <p v-else class="install-text">
      No Safari, toque em Compartilhar e depois em <strong>Adicionar à Tela de Início</strong>.
    </p>
  </div>
</template>

<script setup lang="ts">
import { useInstallApp } from '~/composables/ui/useInstallApp';

const { way, install } = useInstallApp();
</script>

<style scoped>
.install-text {
  margin: 2px 0 8px;
  font-size: 0.85rem;
  opacity: 0.8;
}
.install-button {
  min-height: 40px;
  padding: 6px 18px;
  border: 1px solid currentColor;
  border-radius: 8px;
  font-weight: 600;
}
</style>
