<template>
  <!--
    Engrenagens da parede esquerda em 3D (WebGL, sem biblioteca): a roda grande é o relógio (ponteiros com a hora
    real), as outras giram encaixadas nela e o pêndulo balança. Clicar abre o editor da Rotina Invisível. Sem WebGL,
    a parede fica lisa e o editor se abre pelos outros botões da sala.
  -->
  <div v-if="available" class="gears" :style="boxStyle">
    <canvas ref="canvas" class="gears-canvas" :class="{ 'is-on': visible, 'is-hot': hot }" />
    <button
      v-if="visible"
      type="button"
      class="gears-hit"
      aria-label="Editar a rotina invisível"
      title="Editar a rotina invisível"
      @click="$emit('open')"
      @pointerenter="setHot(true)"
      @pointerleave="setHot(false)"
      @focus="setHot(true)"
      @blur="setHot(false)"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { restedFrame } from '~/composables/scene/restedFrame';
import { dayBoxStyle } from '~/features/day/composables/useDayScene';
import {
  GEARS_BOX,
  HOVER_BOOST,
  WHEEL_SPEED,
  buildGears,
  cameraMatrix,
  EYE,
  handAngles,
  identity,
  multiply,
  partMatrix,
  swingAngle,
  type GearPart,
  type Mat4,
} from '~/features/day/composables/useGears';
import { FRAGMENT, VERTEX } from '~/features/day/composables/gearShaders';

defineEmits<{ (e: 'open'): void }>();

const boxStyle = dayBoxStyle(GEARS_BOX);

/** espessura do contorno escuro, em px da arte (a pintura tem ~4) */
const OUTLINE = 4;
const OUTLINE_STEPS = 12;
const OUTLINE_BIAS = 14 / 600;

interface GpuPart {
  part: GearPart;
  position: WebGLBuffer;
  normal: WebGLBuffer;
  count: number;
}

const canvas = ref<HTMLCanvasElement | null>(null);
const available = ref(true);
const visible = ref(false);
const hot = ref(false);

let gl: WebGLRenderingContext | null = null;
let program: WebGLProgram | null = null;
let gpu: GpuPart[] = [];
let uniforms: Record<string, WebGLUniformLocation | null> = {};
let attribs = { pos: 0, normal: 0 };
let camera: Mat4 = identity();
/** cancela o próximo quadro; vazio quando está parado */
let cancel: (() => void) | null = null;
let observer: ResizeObserver | undefined;
let lastFrame = 0;
let wheel = 0;
let boost = 1;

function compile(type: number, source: string): WebGLShader {
  const shader = gl!.createShader(type)!;
  gl!.shaderSource(shader, source);
  gl!.compileShader(shader);
  if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS))
    throw new Error(gl!.getShaderInfoLog(shader) ?? 'shader');
  return shader;
}

function init(): boolean {
  const el = canvas.value;
  if (!el) return false;
  try {
    gl = el.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true });
    if (!gl) return false;
    program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    uniforms = Object.fromEntries(
      ['uMV', 'uCenter', 'uBox', 'uShift', 'uBias', 'uOutline', 'uSeed', 'uEye', 'uDist'].map((name) => [
        name,
        gl!.getUniformLocation(program!, name),
      ]),
    );
    attribs = {
      pos: gl.getAttribLocation(program, 'aPos'),
      normal: gl.getAttribLocation(program, 'aNormal'),
    };
    gpu = buildGears().map((part) => {
      const position = gl!.createBuffer()!;
      gl!.bindBuffer(gl!.ARRAY_BUFFER, position);
      gl!.bufferData(gl!.ARRAY_BUFFER, part.mesh.positions, gl!.STATIC_DRAW);
      const normal = gl!.createBuffer()!;
      gl!.bindBuffer(gl!.ARRAY_BUFFER, normal);
      gl!.bufferData(gl!.ARRAY_BUFFER, part.mesh.normals, gl!.STATIC_DRAW);
      return { part, position, normal, count: part.mesh.positions.length / 3 };
    });
    camera = cameraMatrix();
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    gl.enableVertexAttribArray(attribs.pos);
    gl.enableVertexAttribArray(attribs.normal);
    el.addEventListener('webglcontextlost', onLost);
    resize();
    return true;
  } catch {
    return false;
  }
}

function onLost(event: Event) {
  event.preventDefault();
  stop();
  gl = null;
  visible.value = false;
  available.value = false;
}

function stop() {
  cancel?.();
  cancel = null;
}

/** O tamanho em pixels acompanha o do palco (com um pouco de supersampling para suavizar as bordas) */
function resize() {
  const el = canvas.value;
  if (!el || !gl) return;
  const scale = Math.min(2, (window.devicePixelRatio || 1) * 1.5);
  const width = Math.max(1, Math.round(el.clientWidth * scale));
  const height = Math.max(1, Math.round(el.clientHeight * scale));
  if (el.width !== width || el.height !== height) {
    el.width = width;
    el.height = height;
    draw(performance.now());
  }
}

function drawPart(item: GpuPart, model: Mat4) {
  const g = gl!;
  g.uniformMatrix4fv(uniforms.uMV!, false, multiply(camera, model));
  g.bindBuffer(g.ARRAY_BUFFER, item.position);
  g.vertexAttribPointer(attribs.pos, 3, g.FLOAT, false, 0, 0);
  g.bindBuffer(g.ARRAY_BUFFER, item.normal);
  g.vertexAttribPointer(attribs.normal, 3, g.FLOAT, false, 0, 0);

  // contorno escuro: a peça repetida deslocada em volta, por baixo dela mesma
  g.uniform1f(uniforms.uOutline!, 1);
  g.uniform1f(uniforms.uBias!, OUTLINE_BIAS);
  for (let k = 0; k < OUTLINE_STEPS; k++) {
    const a = (k / OUTLINE_STEPS) * Math.PI * 2;
    g.uniform2f(uniforms.uShift!, Math.cos(a) * OUTLINE, Math.sin(a) * OUTLINE);
    g.drawArrays(g.TRIANGLES, 0, item.count);
  }
  g.uniform1f(uniforms.uOutline!, 0);
  g.uniform1f(uniforms.uSeed!, (item.part.id.length * 7.3) % 17);
  g.uniform1f(uniforms.uBias!, 0);
  g.uniform2f(uniforms.uShift!, 0, 0);
  g.drawArrays(g.TRIANGLES, 0, item.count);
}

function draw(now: number) {
  if (!gl) return;
  const g = gl;
  const el = canvas.value!;
  g.viewport(0, 0, el.width, el.height);
  g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
  g.uniform2f(uniforms.uBox!, GEARS_BOX.w, GEARS_BOX.h);
  // o modelo está em px da arte (origem no canto da imagem): o canto do canvas desloca tudo
  g.uniform2f(uniforms.uCenter!, -GEARS_BOX.x, -GEARS_BOX.y);
  g.uniform2f(uniforms.uEye!, EYE.x - GEARS_BOX.x, EYE.y - GEARS_BOX.y);
  g.uniform1f(uniforms.uDist!, EYE.distance);
  const hands = handAngles(new Date());
  const pose = { wheel, swing: swingAngle(now / 1000), hour: hands.hour, minute: hands.minute };
  for (const item of gpu) drawPart(item, partMatrix(item.part, pose));
}

function frame(now: number) {
  // ~30 quadros por segundo bastam para um giro lento e poupam a placa de vídeo
  cancel = restedFrame(frame);
  const dt = Math.min(0.1, (now - (lastFrame || now)) / 1000);
  lastFrame = now;
  // o mouse em cima acelera as rodas aos poucos, e ao sair elas voltam ao ritmo
  boost += ((hot.value ? HOVER_BOOST : 1) - boost) * (1 - Math.exp(-dt / 0.4));
  wheel = (wheel + WHEEL_SPEED * boost * dt) % 36000;
  draw(now);
}

function setHot(on: boolean) {
  hot.value = on;
}

onMounted(() => {
  if (!init()) {
    available.value = false;
    return;
  }
  draw(performance.now());
  visible.value = true;
  cancel = restedFrame(frame);
  if (typeof ResizeObserver !== 'undefined' && canvas.value) {
    observer = new ResizeObserver(resize);
    observer.observe(canvas.value);
  }
});

onBeforeUnmount(() => {
  stop();
  observer?.disconnect();
  canvas.value?.removeEventListener('webglcontextlost', onLost);
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  gl = null;
});
</script>

<style scoped>
.gears {
  position: absolute;
}

.gears-canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
  opacity: 0;
  transition:
    opacity 0.25s linear,
    filter 0.2s ease;
  /* leve suavização para igualar a nitidez da pintura, e a sombra que a luz da tocha (à direita) joga na parede */
  filter: blur(0.04cqw) drop-shadow(-0.4cqw 0.35cqw 0.1cqw rgba(30, 10, 24, 0.6))
    drop-shadow(-1cqw 0.9cqw 0.8cqw rgba(30, 10, 24, 0.34));
}

.gears-canvas.is-on {
  opacity: 1;
}

/* o realce existe porque há clique de verdade: abre o editor da rotina */
.gears-canvas.is-hot {
  filter: blur(0.04cqw) drop-shadow(-0.4cqw 0.35cqw 0.1cqw rgba(30, 10, 24, 0.6))
    drop-shadow(-1cqw 0.9cqw 0.8cqw rgba(30, 10, 24, 0.34)) brightness(1.14);
}

.gears-hit {
  position: absolute;
  inset: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.gears-hit:focus-visible {
  outline: 2px solid #fde68a;
  outline-offset: -4px;
  border-radius: 12px;
}
</style>
