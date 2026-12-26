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
  --head-h: calc(150px + env(safe-area-inset-top, 0px));
  /* o que sobra da faixa depois de encolher: a linha do título + área segura superior */
  --head-min: calc(56px + env(safe-area-inset-top, 0px));
  position: fixed;
  inset: 0 0 var(--phone-bar);
  display: flex;
  flex-direction: column;
  background: radial-gradient(ellipse at 50% 0%, #331f13 0%, #22140c 65%, #190e08 100%);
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
  border-bottom: 2px solid rgba(196, 148, 80, 0.36);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.48);
}

.phone-head::before {
  content: '';
  position: absolute;
  inset: 30% 0 0;
  background: linear-gradient(transparent, #22140cd9 62%, #22140c);
}

.phone-head::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 75% 25%, rgba(255, 198, 108, 0.18), transparent 60%);
  pointer-events: none;
}

.phone-head-row {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  min-height: var(--head-min);
  margin: 0 auto;
  padding: calc(6px + env(safe-area-inset-top, 0px)) 16px 6px;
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
  padding: 9px 14px 11px;
  border-top: 1px solid rgba(196, 148, 80, 0.3);
  background: linear-gradient(180deg, rgba(40, 24, 15, 0.96), #1f120b);
  box-shadow: 0 -6px 16px rgba(0, 0, 0, 0.4);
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
