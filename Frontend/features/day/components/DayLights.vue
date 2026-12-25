<template>
  <!-- A luz do entardecer que entra pela janela da direita: feixes que respiram, poeira e uma mancha no piso.
       Tudo em % do palco (= frações da arte), no mesmo estilo da luz da biblioteca. -->
  <div class="day-lights" aria-hidden="true">
    <div class="window-glass" />
    <div class="window-floor" />
    <div class="window-beams">
      <span class="beam beam--a"><span class="beam-ray" /></span>
      <span class="beam beam--b"><span class="beam-ray" /></span>
      <span class="beam beam--c"><span class="beam-ray" /></span>
      <div class="dust">
        <span v-for="m in DUST" :key="m.id" class="mote" :style="m.style" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// Poeira com posição e ritmo determinísticos (sem Math.random: igual no SSR e no cliente), ao longo dos feixes,
// da janela (~87% / 40%) para baixo e para a esquerda (~66% / 88%).
const DUST = Array.from({ length: 16 }, (_, i) => {
  const seed = (i * 47) % 100;
  const t = ((i * 0.618) % 1) * 0.9 + 0.05;
  const across = (((i * 29) % 11) - 5) * 0.9;
  return {
    id: i,
    style: {
      left: `${(87 - t * 21 + across * 0.7).toFixed(2)}%`,
      top: `${(40 + t * 48 + across * 0.6).toFixed(2)}%`,
      '--mote-size': `${2 + (seed % 3)}px`,
      '--mote-dur': `${9 + (seed % 9)}s`,
      '--mote-delay': `-${(i * 1.7) % 12}s`,
      '--mote-dx': `${-10 - (seed % 30)}px`,
      '--mote-dy': `${-20 - (seed % 40)}px`,
    } as Record<string, string>,
  };
});
</script>

<style scoped>
.day-lights {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

/* vidro da janela (arte: x 3340–3550, y 520–1360 de 3840×2161) */
.window-glass {
  position: absolute;
  left: 86.8%;
  top: 24%;
  width: 5.6%;
  height: 39%;
  border-radius: 50% 50% 0 0;
  background: radial-gradient(
    ellipse at 50% 45%,
    rgba(255, 214, 160, 0.5) 0%,
    rgba(255, 180, 120, 0.2) 50%,
    transparent 78%
  );
  mix-blend-mode: screen;
  animation: dayWindowBreath 7.3s ease-in-out infinite;
}

/* mancha de sol no piso, onde os feixes chegam */
.window-floor {
  position: absolute;
  left: 66%;
  top: 83%;
  width: 18%;
  height: 14%;
  transform: rotate(8deg);
  background: radial-gradient(
    ellipse at 50% 50%,
    rgba(255, 206, 150, 0.3) 0%,
    rgba(255, 180, 120, 0.1) 45%,
    transparent 72%
  );
  mix-blend-mode: screen;
  animation: dayWindowBreath 7.3s ease-in-out infinite;
}

.window-beams {
  position: absolute;
  inset: 0;
}

/* faixas que nascem na janela e descem na diagonal para a esquerda; as bordas são o próprio degradê */
.beam {
  position: absolute;
  width: 34%;
  transform-origin: 0 50%;
  mix-blend-mode: screen;
}

.beam-ray {
  position: absolute;
  inset: 0;
  /* o degradê já vem borrado: com `filter: blur()` o borrão era refeito a cada quadro, a parte mais cara da sala */
  background: linear-gradient(
    to bottom,
    rgba(255, 196, 140, 0.02) 0%,
    rgba(255, 196, 140, 0.045) 6%,
    rgba(255, 197, 141, 0.08) 12%,
    rgba(255, 199, 144, 0.121) 18%,
    rgba(255, 203, 150, 0.183) 25%,
    rgba(255, 208, 157, 0.261) 32%,
    rgba(255, 211, 161, 0.332) 38%,
    rgba(255, 213, 164, 0.391) 44%,
    rgba(255, 214, 165, 0.414) 50%,
    rgba(255, 213, 164, 0.391) 56%,
    rgba(255, 211, 161, 0.332) 62%,
    rgba(255, 208, 157, 0.261) 68%,
    rgba(255, 203, 150, 0.183) 75%,
    rgba(255, 199, 144, 0.121) 82%,
    rgba(255, 197, 141, 0.08) 88%,
    rgba(255, 196, 140, 0.045) 94%,
    rgba(255, 196, 140, 0.02) 100%
  );
  -webkit-mask-image: linear-gradient(
    to right,
    transparent 0%,
    rgba(0, 0, 0, 0.55) 9%,
    #000 24%,
    rgba(0, 0, 0, 0.65) 55%,
    transparent 100%
  );
  mask-image: linear-gradient(
    to right,
    transparent 0%,
    rgba(0, 0, 0, 0.55) 9%,
    #000 24%,
    rgba(0, 0, 0, 0.65) 55%,
    transparent 100%
  );
  will-change: opacity, transform;
}

.beam--a {
  left: 88%;
  top: 32%;
  height: 7%;
  transform: translateY(-50%) rotate(131deg);
}
.beam--a .beam-ray {
  animation: dayCloudPass 5.3s ease-in-out infinite;
}

.beam--b {
  left: 87.6%;
  top: 41%;
  height: 9%;
  transform: translateY(-50%) rotate(128deg);
}
.beam--b .beam-ray {
  animation: dayCloudPass 7.9s ease-in-out infinite;
  animation-delay: -3s;
}

.beam--c {
  left: 87.2%;
  top: 50%;
  height: 7%;
  transform: translateY(-50%) rotate(124deg);
}
.beam--c .beam-ray {
  animation: dayCloudPass 11.3s ease-in-out infinite;
  animation-delay: -7s;
}

.dust {
  position: absolute;
  inset: 0;
}

.mote {
  position: absolute;
  width: var(--mote-size);
  height: var(--mote-size);
  border-radius: 50%;
  background: rgba(255, 232, 200, 0.85);
  box-shadow: 0 0 4px rgba(255, 210, 160, 0.8);
  opacity: 0;
  animation: dayMoteDrift var(--mote-dur) ease-in-out infinite;
  animation-delay: var(--mote-delay);
}

@keyframes dayWindowBreath {
  0%,
  100% {
    opacity: 0.85;
  }
  22% {
    opacity: 0.4;
  }
  38% {
    opacity: 0.55;
  }
  55% {
    opacity: 1;
  }
  72% {
    opacity: 0.6;
  }
  86% {
    opacity: 0.95;
  }
}

/* nuvem passando: o feixe quase some e volta; desliza de lado e afina/alarga */
@keyframes dayCloudPass {
  0%,
  100% {
    opacity: 0.95;
    transform: translateY(0) scaleY(1);
  }
  25% {
    opacity: 0.3;
    transform: translateY(12%) scaleY(0.85);
  }
  45% {
    opacity: 0.12;
    transform: translateY(20%) scaleY(0.8);
  }
  65% {
    opacity: 1;
    transform: translateY(4%) scaleY(1.1);
  }
  82% {
    opacity: 0.6;
    transform: translateY(-8%) scaleY(0.95);
  }
}

@keyframes dayMoteDrift {
  0% {
    opacity: 0;
    transform: translate(0, 0);
  }
  20% {
    opacity: 0.8;
  }
  80% {
    opacity: 0.6;
  }
  100% {
    opacity: 0;
    transform: translate(var(--mote-dx), var(--mote-dy));
  }
}

/* sem trava de prefers-reduced-motion, como o resto da sala */
</style>
