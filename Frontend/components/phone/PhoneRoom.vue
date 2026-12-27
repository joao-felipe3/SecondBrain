<!--
  Sala da guilda no celular: a arte da sala numa faixa que encolhe quando a página rola, o título e a situação por cima
  dela e o conteúdo embaixo, numa coluna só. Fica acima da barra de baixo (PhoneBar).
-->
<template>
  <div
    class="phone-room"
    :class="[
      { 'is-planks': planks, 'is-tall': tall, 'has-dock': $slots.dock },
      timeMood ? `is-${timeMood}` : '',
    ]"
  >
    <div class="phone-scroll">
      <header
        class="phone-head"
        :style="{
          backgroundImage: `url(/imagens/phone/${art}.webp)`,
          backgroundPosition: artPos,
        }"
      >
        <slot name="ambient" />
        <div class="phone-head-row">
          <div class="phone-head-titles">
            <span v-if="eyebrow" class="phone-eyebrow">{{ eyebrow }}</span>
            <h1 class="phone-title">{{ title }}</h1>
          </div>
          <div class="phone-status"><slot name="status" /></div>
        </div>
        <span class="phone-beam" aria-hidden="true" />
      </header>
      <main class="phone-body"><slot /></main>
    </div>
    <div v-if="$slots.dock" class="phone-dock"><slot name="dock" /></div>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string;
    /** linha discreta acima do título (ex.: saudação do Saguão) */
    eyebrow?: string;
    /** nome do recorte em `public/imagens/phone` (ver scripts/phone-art.py) */
    art: string;
    /** enquadramento CSS da arte no cabeçalho */
    artPos?: string;
    /** iluminação sutil da faixa do topo conforme o horário */
    timeMood?: 'morning' | 'afternoon' | 'night';
    /** o conteúdo fica sobre a madeira do mural, e não sobre o fundo liso */
    planks?: boolean;
    /** a cena ocupa a faixa de destaque do topo (só o saguão) */
    tall?: boolean;
  }>(),
  { eyebrow: undefined, artPos: 'center', timeMood: undefined },
);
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
  --head-h: calc(min(27dvh, 215px) + env(safe-area-inset-top, 0px));
}

.phone-room.is-tall .phone-head::before {
  inset: 26% 0 10px;
  background: linear-gradient(transparent, rgba(24, 14, 8, 0.72) 70%, rgba(20, 11, 6, 0.92));
}

.phone-room.is-tall .phone-body {
  padding-top: 10px;
}

.phone-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  /* textura contínua de madeira escura com brilho de tocha no topo e vinheta nas bordas */
  background:
    radial-gradient(ellipse 92% 38% at 50% 0%, rgba(255, 178, 72, 0.14), transparent 72%) local,
    radial-gradient(ellipse at 50% 50%, transparent 42%, rgba(8, 4, 1, 0.62) 100%) fixed,
    linear-gradient(rgba(22, 12, 7, 0.85), rgba(16, 9, 5, 0.91)) local,
    url(/imagens/phone/plank.webp) local 0 0 / 320px;
}

.phone-room.is-planks .phone-scroll {
  background:
    radial-gradient(ellipse 90% 34% at 50% 0%, rgba(255, 178, 72, 0.1), transparent 70%) local,
    radial-gradient(ellipse at 50% 50%, transparent 44%, rgba(8, 4, 1, 0.56) 100%) fixed,
    linear-gradient(rgba(28, 16, 9, 0.78), rgba(22, 12, 7, 0.86)) local,
    url(/imagens/phone/plank.webp) local 0 0 / 340px;
}

/* a faixa inteira gruda deixando de fora só a linha do título: encolher sai do próprio rolar da página */
.phone-head {
  position: sticky;
  top: calc(var(--head-min) - var(--head-h));
  z-index: 5;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  height: var(--head-h);
  background-color: #24160e;
  background-position: center;
  background-size: cover;
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.6);
}

.phone-head::before {
  content: '';
  position: absolute;
  inset: 28% 0 10px;
  background: linear-gradient(transparent, rgba(24, 14, 8, 0.72) 66%, rgba(18, 10, 5, 0.9));
}

.phone-head::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 75% 25%, rgba(255, 198, 108, 0.18), transparent 60%);
  pointer-events: none;
}

.phone-room.is-morning .phone-head::after {
  background: radial-gradient(ellipse at 24% 18%, rgba(255, 224, 146, 0.28), transparent 64%);
}

.phone-room.is-afternoon .phone-head::after {
  background: radial-gradient(ellipse at 74% 22%, rgba(255, 186, 94, 0.22), transparent 62%);
}

.phone-room.is-night .phone-head::after {
  background:
    linear-gradient(180deg, rgba(22, 32, 68, 0.34), transparent 68%),
    radial-gradient(ellipse at 82% 72%, rgba(255, 152, 54, 0.24), transparent 56%);
}

/* viga entalhada com rebites de bronze separando a cena do objeto que a pessoa segura */
.phone-beam {
  position: relative;
  z-index: 2;
  flex: none;
  display: block;
  width: 100%;
  height: 11px;
  border-top: 1.5px solid #c99748;
  border-bottom: 2px solid #120804;
  background:
    linear-gradient(180deg, rgba(255, 224, 166, 0.22) 0%, transparent 45%),
    linear-gradient(180deg, #5c371d 0%, #3a2010 58%, #221108 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 232, 185, 0.28),
    0 3px 8px rgba(0, 0, 0, 0.58);
}

.phone-beam::before,
.phone-beam::after {
  content: '';
  position: absolute;
  top: 50%;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  transform: translateY(-50%);
  background: radial-gradient(circle at 35% 32%, #f5dfb0 0%, #8f642c 64%, #261406 100%);
  box-shadow: 0 1px 1px rgba(0, 0, 0, 0.72);
}

.phone-beam::before {
  left: 12px;
}

.phone-beam::after {
  right: 12px;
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

.phone-head-titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.phone-eyebrow {
  color: #f4d69c;
  font: 600 0.76rem/1.15 var(--font-guild-body);
  letter-spacing: 0.04em;
  text-shadow: 0 2px 5px #000;
}

.phone-title {
  min-width: 0;
  color: #ffe9bd;
  font: 400 1.65rem/1.1 var(--font-guild-title);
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
