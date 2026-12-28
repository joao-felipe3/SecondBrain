<template>
  <!-- O Bardo e o Mestre da sala, animados em tempo real pela marionete do pipeline do Saguão (scripts/hall-life,
       HALL_LIFE_ROOM=chronicles), com o mesmo player e o mesmo perfil do Saguão: anima mesmo com a redução de
       movimento do sistema (decisão A1) e cai no desenho parado em aparelho fraco. Ficam sobre a pintura e sob o
       texto das folhas; só no palco do computador. -->
  <div class="chronicles-life" aria-hidden="true">
    <div
      v-for="npc in npcs"
      :key="npc.id"
      class="chronicles-npc"
      :class="`is-${npc.id}`"
      :style="npc.style"
    >
      <!-- sombra de contato: o Gemini pinta a sombra, mas o recorte (máscara da Adobe) leva só o personagem -->
      <div v-if="npc.shadow" class="npc-shadow" :style="npc.shadow"></div>
      <img
        v-if="!(ready[npc.id] && !failed[npc.id])"
        class="npc-still"
        :src="npc.still"
        alt=""
        decoding="async"
        draggable="false"
      />
      <GuildPuppetCanvas
        v-if="!failed[npc.id]"
        :ref="(c) => (canvases[npc.id] = c as PuppetHandle | null)"
        :src="npc.puppet"
        :params="npc.id === 'bard' ? { boca: mouth ?? 0, intensidade: singing ? 1 : 0 } : undefined"
        @ready="ready[npc.id] = true"
        @cue="npc.id === 'bard' && !silent && music.play($event)"
        @failed="failed[npc.id] = true"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, watch } from 'vue';
import { useHallMusic } from '~/features/hall/composables/useHallMusic';
import GuildPuppetCanvas from '~/features/hall/components/GuildPuppetCanvas.vue';
import life from '~/features/chronicles/data/chronicles-life.json';

/** a sala pintada em px (chronicles_scene.py exporta 2560×1440): os retângulos do JSON são nela */
const SCENE = { width: 2560, height: 1440 };

interface LifeEntry {
  rect: number[];
  frames: { src: string }[];
  puppet?: { src: string };
}

const props = defineProps<{
  /** abertura da boca do Bardo cantando, 0..1 (useBardSong) */
  mouth?: number;
  /** o Bardo está cantando: dedilha com vontade (parado, de leve: `intensidade` na marionete) */
  singing?: boolean;
  /** No celular o alaúde de fundo não toca: ninguém pediu som ao abrir a tela. */
  silent?: boolean;
}>();

interface PuppetHandle {
  play: (name: string) => void;
}
const canvases: Record<string, PuppetHandle | null> = {};
// o alaúde do Bardo soa sempre ao fundo (as notas vêm da própria marionete, como no Saguão); quando ele canta,
// o alaúde some devagar e volta no fim, para o canto não entrar do nada
const music = useHallMusic();
onMounted(() => {
  if (!props.silent) music.arm({ ambient: false });
});
onBeforeUnmount(() => music.duck(false));
watch(
  () => props.singing,
  (on) => {
    music.duck(Boolean(on));
    if (on) canvases.bard?.play('tocar');
  },
);

const ready = reactive<Record<string, boolean>>({});
const failed = reactive<Record<string, boolean>>({});

/** elipse sob os pés (e as pernas do banco), em frações do recorte; medida no quadro A de cada um */
const SHADOWS: Record<string, { left: number; top: number; width: number; height: number }> = {
  bard: { left: 0.04, top: 0.93, width: 0.75, height: 0.07 },
  mentor: { left: 0.07, top: 0.935, width: 0.75, height: 0.06 },
};
/**
 * O Gemini não respeita a altura pedida: escala sobre o recorte, ancorada nos pés. O Bardo veio grande;
 * com 0,82 o Mestre de pé fica ~1,25× o Bardo sentado (o barril, ~0,85 m, dá ~1,8 m ao Mestre).
 */
const SCALE: Record<string, number> = { bard: 0.82 };
/** Quanto cada um se afasta do quadro, em larguras do recorte: foram pintados na frente das folhas de antes. */
const ASIDE: Record<string, number> = { bard: -0.26, mentor: 0.24 };
const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

const npcs = Object.entries(life as unknown as Record<string, LifeEntry>)
  .filter(([, v]) => v.puppet && v.frames[0])
  .map(([id, v]) => {
    // pintados dentro da sala nova (generate.py com a cena como placa): o retângulo já é o lugar
    const key = id.replace('chronicles-', '');
    const [x0, y0, w0, h0] = v.rect as [number, number, number, number];
    const k = SCALE[key] ?? 1;
    const [w, h] = [w0 * k, h0 * k];
    const [x, y] = [x0 + (w0 - w) / 2 + w * (ASIDE[key] ?? 0), y0 + h0 - h];
    const s = SHADOWS[key];
    return {
      id: key,
      shadow: s && { left: pct(s.left), top: pct(s.top), width: pct(s.width), height: pct(s.height) },
      still: v.frames[0]!.src,
      puppet: v.puppet!.src,
      style: {
        left: `${(x / SCENE.width) * 100}%`,
        top: `${(y / SCENE.height) * 100}%`,
        width: `${(w / SCENE.width) * 100}%`,
        height: `${(h / SCENE.height) * 100}%`,
      },
    };
  });
</script>

<style scoped>
.chronicles-life {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.chronicles-npc {
  position: absolute;
}
.npc-shadow {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgba(30, 10, 2, 0.8),
    rgba(30, 10, 2, 0.45) 55%,
    transparent
  );
  mix-blend-mode: multiply;
}
.npc-still {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
</style>
