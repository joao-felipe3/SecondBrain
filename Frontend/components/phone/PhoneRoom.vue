<!--
  Sala da guilda no celular: a arte da sala numa faixa que encolhe quando a página rola, o título e a situação por cima
  dela e o conteúdo embaixo, numa coluna só. Fica acima da barra de baixo (PhoneBar).
-->
<template>
  <div class="phone-room" :class="{ 'is-planks': planks, 'is-tall': tall, 'has-dock': $slots.dock }">
    <div class="phone-scroll">
      <header class="phone-head" :style="{ backgroundImage: `url(/imagens/phone/${art}.webp)` }">
        <div class="phone-head-row">
          <h1 class="phone-title">{{ title }}</h1>
          <div class="phone-status"><slot name="status" /></div>
        </div>
      </header>
      <main class="phone-body"><slot /></main>
    </div>
    <div v-if="$slots.dock" class="phone-dock"><slot name="dock" /></div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title: string;
  /** nome do recorte em `public/imagens/phone` (ver scripts/phone-art.py) */
  art: string;
  /** o conteúdo fica sobre a madeira do mural, e não sobre o fundo liso */
  planks?: boolean;
  /** a cena ocupa a metade de cima (só o saguão) */
  tall?: boolean;
}>();
</script>

<style scoped>
.phone-room {
  --head-h: 150px;
  /* o que sobra da faixa depois de encolher: a linha do título */
  --head-min: 56px;
  position: fixed;
  inset: 0 0 var(--phone-bar);
  display: flex;
  flex-direction: column;
  background: #24160e;
  color: #f3e6cc;
  font-family: var(--font-guild-body);
}

.phone-room.is-tall {
  --head-h: min(44dvh, 330px);
}

.phone-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.phone-room.is-planks .phone-scroll {
  background:
    linear-gradient(#24160ed9, #24160ed9) local,
    url(/imagens/phone/plank.webp) local;
  background-size: auto, 360px;
}

/* a faixa inteira gruda deixando de fora só a linha do título: encolher sai do próprio rolar da página */
.phone-head {
  position: sticky;
  top: calc(var(--head-min) - var(--head-h));
  z-index: 5;
  display: flex;
  align-items: flex-end;
  height: var(--head-h);
  background-color: #24160e;
  background-position: center;
  background-size: cover;
}

.phone-head::before {
  content: '';
  position: absolute;
  inset: 35% 0 0;
  background: linear-gradient(transparent, #24160ecc 60%, #24160e);
}

.phone-head-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  min-height: var(--head-min);
  margin: 0 auto;
  padding: 6px 16px;
}

.phone-title {
  min-width: 0;
  color: #ffe9bd;
  font: 400 1.7rem/1.1 var(--font-guild-title);
  overflow-wrap: anywhere;
  text-shadow: 0 2px 5px #000;
}

.phone-status {
  flex: none;
  max-width: 60%;
  color: #f1dcb4;
  font-size: 0.82rem;
  text-align: right;
  text-shadow: 0 2px 5px #000;
}

.phone-status:empty {
  display: none;
}

.phone-body {
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 6px 14px 24px;
}

.phone-dock {
  flex: none;
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 8px 14px 10px;
}

/* celular deitado: quase não há altura */
@media (max-height: 500px) {
  .phone-room,
  .phone-room.is-tall {
    --head-h: 84px;
    --head-min: 46px;
  }
}
</style>
