<template>
  <!--
    Baú de loot em 3D (WebGL, sem biblioteca), como a esfera armilar do Calendário: um canvas só, que vai para cima
    do baú sob o mouse. Parado, vale a pintura. No hover o modelo assume na pose de repouso, chacoalha e fica com a
    tampa entreaberta, a luz do ouro escapando; no clique, parte dessa pose: treme, a fechadura salta, a tampa abre e
    o ouro brilha. Sem WebGL, avisa o pai (`unavailable`) e o plano B em 2D assume.
  -->
  <canvas
    ref="canvas"
    class="chest-canvas"
    :class="{ 'is-on': visible }"
    :style="active ? shopBoxStyle(chestCanvasBox(chests[active]!)) : undefined"
  />
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { shopBoxStyle } from '~/features/shop/composables/useShopScene';
import {
  CHEST_CLOSE,
  CHEST_OPEN,
  CHEST_REST,
  blendPose,
  buildChest,
  cameraFor,
  chestCanvasBox,
  chestClosePose,
  chestGeometry,
  chestHoverPose,
  chestOpenPose,
  partMatrices,
  type ChestGeometry,
  type ChestPart,
  type ChestPose,
  type ChestSpec,
} from '~/features/shop/composables/useChest';
import { multiply, type Mat4 } from '~/composables/scene/meshMath';

const props = defineProps<{ chests: Record<string, ChestSpec> }>();
const emit = defineEmits<{
  (e: 'unavailable'): void;
  (e: 'opened', name: string): void;
  (e: 'slam', name: string): void;
  (e: 'closed', name: string): void;
}>();

/** espessura do contorno escuro, em px da arte (a pintura dos baús tem ~3) */
const OUTLINE = 3.4;
const OUTLINE_STEPS = 10;
const OUTLINE_BIAS = 10 / 600;

const VERTEX = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute float aMat;
attribute float aGrain;
attribute vec4 aSurf;
uniform mat4 uMV;
uniform vec2 uCenter;
uniform vec2 uBox;
uniform vec2 uShift;
uniform float uBias;
varying vec3 vN;
varying vec3 vObj;
varying float vMat;
varying float vGrain;
varying vec4 vSurf;
void main() {
  vec4 v = uMV * vec4(aPos, 1.0);
  vN = (uMV * vec4(aNormal, 0.0)).xyz;
  vObj = aPos;
  vMat = aMat;
  vGrain = aGrain;
  vSurf = aSurf;
  float x = (uCenter.x + v.x + uShift.x) / uBox.x * 2.0 - 1.0;
  float y = 1.0 - (uCenter.y - v.y + uShift.y) / uBox.y * 2.0;
  gl_Position = vec4(x, y, -v.z / 600.0 + uBias, 1.0);
}`;

// Madeira e ferro pintados: a luz vira uma escala de 0 a 1 cortada em 3 faixas com as cores amostradas do próprio
// baú pintado (escura, média, clara), com juntas de tábua e veio. O ouro tem 4 faixas, brilha com a luz de dentro e
// solta faíscas; o forro escuro esquenta com essa luz.
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vN;
varying vec3 vObj;
varying float vMat;
varying float vGrain;
varying vec4 vSurf;
uniform float uOutline;
uniform float uSeed;
uniform vec3 uPal[7];
uniform float uGlow;
uniform float uTime;
uniform float uWidth;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

vec3 bands3(float t, vec3 a, vec3 b, vec3 c) {
  float w = 0.09;
  vec3 color = a;
  color = mix(color, b, smoothstep(0.36 - w, 0.36 + w, t));
  color = mix(color, c, smoothstep(0.72 - w, 0.72 + w, t));
  return color;
}

void main() {
  if (uOutline > 0.5) {
    gl_FragColor = vec4(uPal[6], 1.0);
    return;
  }
  vec3 n = normalize(vN);
  if (n.z < 0.0) n = -n;
  vec3 L = normalize(vec3(-0.35, 0.72, 0.62));
  float diffuse = smoothstep(0.0, 0.95, max(dot(n, L), 0.0));
  float env = smoothstep(-0.6, 0.9, n.y);
  float t = 0.12 + 0.6 * diffuse + 0.22 * env;
  vec3 p = vObj + uSeed;
  t += (vnoise(p * 0.15) - 0.5) * 0.08;
  int mat = int(vMat + 0.5);
  vec3 color;
  if (mat == 0) {
    // madeira: veio ao comprido e juntas escuras entre as tábuas
    t += (vnoise(vec3(p.x * 0.03, p.y * 0.5, p.z * 0.5)) - 0.5) * 0.12;
    color = bands3(t, uPal[0], uPal[1], uPal[2]);
    float f = fract(vGrain);
    float groove = 1.0 - smoothstep(0.0, 0.07, min(f, 1.0 - f));
    color = mix(color, uPal[6], groove * 0.8);
  } else if (mat == 1) {
    color = bands3(t, uPal[3], uPal[4], uPal[5]);
  } else if (mat == 2) {
    // forro: escuro, aquecido pela luz do ouro
    color = mix(uPal[6], uPal[0], 0.5) * (0.75 + 0.35 * t);
    color += uGlow * vec3(0.26, 0.12, 0.02) * (0.35 + 0.65 * env);
  } else if (mat == 3) {
    vec3 g0 = vec3(0.48, 0.22, 0.05);
    vec3 g1 = vec3(0.8, 0.45, 0.1);
    vec3 g2 = vec3(0.96, 0.7, 0.2);
    vec3 g3 = vec3(1.0, 0.9, 0.55);
    // moedas: o monte é pintado em escamas redondas
    float coin = vnoise(p * 0.22);
    float k = t * 0.85 + (coin - 0.5) * 0.55;
    color = g0;
    color = mix(color, g1, smoothstep(0.25, 0.35, k));
    color = mix(color, g2, smoothstep(0.5, 0.6, k));
    color = mix(color, g3, smoothstep(0.8, 0.88, k));
    color = mix(color, vec3(1.0, 0.8, 0.35), uGlow * 0.12);
    float sparkle = step(0.985, hash(floor(p * 0.4) + floor(uTime * 5.0)));
    color = mix(color, vec3(1.0, 0.98, 0.85), sparkle * uGlow);
  } else if (mat == 4) {
    vec3 gem = vObj.x < -0.12 * uWidth ? vec3(0.85, 0.12, 0.18) : (vObj.x > 0.12 * uWidth ? vec3(0.1, 0.7, 0.35) : vec3(0.2, 0.4, 0.95));
    color = mix(gem * 0.45, gem, smoothstep(0.3, 0.7, t));
    color = mix(color, vec3(1.0), smoothstep(0.86, 0.9, t) * 0.8);
    color += uGlow * gem * 0.25;
  } else {
    color = uPal[6];
  }
  // o traço escuro da pintura na borda de cada face (tábua, cinta, espelho), mais fino nas faces curvas
  if (mat <= 2) {
    float e = min(min(vSurf.x, vSurf.z - vSurf.x), min(vSurf.y, vSurf.w - vSurf.y));
    float line = 1.0 - smoothstep(1.1, 2.3, e);
    color = mix(color, uPal[6], line * 0.92);
  }
  // granulado fino, como a textura da tela pintada
  color += (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) * 0.035;
  gl_FragColor = vec4(color, 1.0);
}`;

interface GpuPart {
  part: ChestPart;
  buffers: WebGLBuffer[];
  count: number;
}

interface GpuChest {
  geometry: ChestGeometry;
  parts: GpuPart[];
  palette: number[];
}

const canvas = ref<HTMLCanvasElement | null>(null);
const visible = ref(false);
const active = ref<string | null>(null);

let gl: WebGLRenderingContext | null = null;
let program: WebGLProgram | null = null;
let uniforms: Record<string, WebGLUniformLocation | null> = {};
let attribs = { pos: 0, normal: 0, mat: 0, grain: 0, surf: 0 };
const cache = new Map<string, GpuChest>();
let raf = 0;
let failed = false;
let phase: 'idle' | 'hover' | 'opening' | 'open' | 'closing' = 'idle';
/** hover: o mouse está em cima, quanto da pose de hover vale (cai a 0 ao sair) e a última pose desenhada */
let hoverOn = false;
let hoverAmount = 0;
let lastPose: ChestPose = CHEST_REST;
let hideTimer: ReturnType<typeof setTimeout> | undefined;
/** a passagem do hover para a abertura (s) */
const HOVER_TO_OPEN = 0.18;

const hex = (color: string): number[] => {
  const v = parseInt(color.replace('#', ''), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};

function compile(type: number, source: string): WebGLShader {
  const shader = gl!.createShader(type)!;
  gl!.shaderSource(shader, source);
  gl!.compileShader(shader);
  if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS))
    throw new Error(gl!.getShaderInfoLog(shader) ?? 'shader');
  return shader;
}

/** Cria o contexto e o programa (uma vez). Devolve false sem WebGL. */
function prepare(): boolean {
  if (gl) return true;
  if (failed) return false;
  const el = canvas.value;
  if (!el) return false;
  try {
    gl = el.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true });
    if (!gl) throw new Error('webgl');
    program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(program);
    uniforms = Object.fromEntries(
      [
        'uMV',
        'uCenter',
        'uBox',
        'uShift',
        'uBias',
        'uOutline',
        'uSeed',
        'uPal',
        'uGlow',
        'uTime',
        'uWidth',
      ].map((name) => [name, gl!.getUniformLocation(program!, name)]),
    );
    attribs = {
      pos: gl.getAttribLocation(program, 'aPos'),
      normal: gl.getAttribLocation(program, 'aNormal'),
      mat: gl.getAttribLocation(program, 'aMat'),
      grain: gl.getAttribLocation(program, 'aGrain'),
      surf: gl.getAttribLocation(program, 'aSurf'),
    };
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    for (const a of Object.values(attribs)) gl.enableVertexAttribArray(a);
    el.addEventListener('webglcontextlost', onLost);
    return true;
  } catch {
    gl = null;
    failed = true;
    return false;
  }
}

function onLost(event: Event) {
  event.preventDefault();
  gl = null;
  failed = true;
  cache.clear();
  cancelAnimationFrame(raf);
  visible.value = false;
  emit('unavailable');
}

function upload(name: string): GpuChest {
  const hit = cache.get(name);
  if (hit) return hit;
  const spec = props.chests[name]!;
  const geometry = chestGeometry(spec);
  const g = gl!;
  const parts = buildChest(geometry).map((part) => {
    const buffers = [
      part.mesh.positions,
      part.mesh.normals,
      part.mesh.mats,
      part.mesh.grains,
      part.mesh.surfs,
    ].map((data) => {
      const buffer = g.createBuffer()!;
      g.bindBuffer(g.ARRAY_BUFFER, buffer);
      g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW);
      return buffer;
    });
    return { part, buffers, count: part.mesh.positions.length / 3 };
  });
  const chest = { geometry, parts, palette: spec.palette.flatMap(hex) };
  cache.set(name, chest);
  return chest;
}

/** O tamanho em pixels acompanha o do palco (com supersampling leve para as bordas). */
function resize() {
  const el = canvas.value;
  if (!el) return;
  const scale = Math.min(2, (window.devicePixelRatio || 1) * 1.5);
  const width = Math.max(1, Math.round(el.clientWidth * scale));
  const height = Math.max(1, Math.round(el.clientHeight * scale));
  if (el.width !== width || el.height !== height) {
    el.width = width;
    el.height = height;
  }
}

function drawPart(item: GpuPart, mv: Mat4, seed: number) {
  const g = gl!;
  g.uniformMatrix4fv(uniforms.uMV!, false, mv);
  const sizes = [3, 3, 1, 1, 4];
  const slots = [attribs.pos, attribs.normal, attribs.mat, attribs.grain, attribs.surf];
  item.buffers.forEach((buffer, i) => {
    g.bindBuffer(g.ARRAY_BUFFER, buffer);
    g.vertexAttribPointer(slots[i]!, sizes[i]!, g.FLOAT, false, 0, 0);
  });
  // contorno escuro: a peça repetida deslocada em volta, um pouco para trás
  g.uniform1f(uniforms.uOutline!, 1);
  g.uniform1f(uniforms.uBias!, OUTLINE_BIAS);
  for (let k = 0; k < OUTLINE_STEPS; k++) {
    const a = (k / OUTLINE_STEPS) * Math.PI * 2;
    g.uniform2f(uniforms.uShift!, Math.cos(a) * OUTLINE, Math.sin(a) * OUTLINE);
    g.drawArrays(g.TRIANGLES, 0, item.count);
  }
  g.uniform1f(uniforms.uOutline!, 0);
  g.uniform1f(uniforms.uBias!, 0);
  g.uniform2f(uniforms.uShift!, 0, 0);
  g.uniform1f(uniforms.uSeed!, seed);
  g.drawArrays(g.TRIANGLES, 0, item.count);
}

function draw(name: string, pose: ChestPose, time: number) {
  if (!gl) return;
  const g = gl;
  const el = canvas.value!;
  const chest = upload(name);
  const box = chestCanvasBox(props.chests[name]!);
  resize();
  g.viewport(0, 0, el.width, el.height);
  g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
  g.uniform2f(uniforms.uBox!, box.w, box.h);
  g.uniform2f(uniforms.uCenter!, chest.geometry.origin.x - box.x, chest.geometry.origin.y - box.y);
  g.uniform3fv(uniforms.uPal!, chest.palette);
  g.uniform1f(uniforms.uGlow!, pose.glow);
  g.uniform1f(uniforms.uTime!, time);
  g.uniform1f(uniforms.uWidth!, chest.geometry.width);
  const camera = cameraFor(chest.geometry);
  const matrices = partMatrices(chest.geometry, pose);
  chest.parts.forEach((item, i) => {
    drawPart(item, multiply(camera, matrices[item.part.role]), i * 3.7 + name.length);
  });
}

/** Abre o baú `name`. Devolve false se não há WebGL ou se já há um baú aberto (o pai usa o plano B). */
function open(name: string): boolean {
  if ((phase !== 'idle' && phase !== 'hover') || !props.chests[name]) return false;
  if (!prepare()) {
    emit('unavailable');
    return false;
  }
  // vindo do hover deste baú, a abertura parte da tampa entreaberta, sem salto
  const from = phase === 'hover' && active.value === name ? lastPose : null;
  clearTimeout(hideTimer);
  active.value = name;
  phase = 'opening';
  cancelAnimationFrame(raf);
  const start = performance.now();
  let announced = false;
  // o modelo aparece no primeiro quadro desenhado (no lugar certo e já com a pose de repouso)
  const frame = (now: number) => {
    const t = Math.max(0, (now - start) / 1000);
    let pose = chestOpenPose(t);
    if (from) {
      // a tampa segue entreaberta e a luz acesa enquanto o baú treme, até abrir de vez
      pose = { ...pose, lid: Math.max(pose.lid, from.lid), glow: Math.max(pose.glow, from.glow) };
      if (t < HOVER_TO_OPEN) pose = blendPose(from, pose, smoothstep(t / HOVER_TO_OPEN));
    }
    draw(name, pose, t);
    visible.value = true;
    if (!announced && t >= CHEST_OPEN.libraryAt) {
      announced = true;
      phase = 'open';
      emit('opened', name);
    }
    // aberto, a luz pulsa e o ouro faísca até alguém fechar
    if (phase === 'opening' || phase === 'open') raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return true;
}

/** Fecha o baú aberto: a tampa cai, bate e o modelo devolve o lugar à pintura. */
function close() {
  const name = active.value;
  if (!name || phase === 'idle' || phase === 'hover' || phase === 'closing') return;
  phase = 'closing';
  cancelAnimationFrame(raf);
  const start = performance.now();
  let slammed = false;
  const frame = (now: number) => {
    const t = (now - start) / 1000;
    draw(name, chestClosePose(t), t);
    if (!slammed && t >= CHEST_CLOSE.seconds * 0.72) {
      slammed = true;
      emit('slam', name);
    }
    if (t < CHEST_CLOSE.seconds + 0.05) {
      raf = requestAnimationFrame(frame);
      return;
    }
    phase = 'idle';
    hide();
    emit('closed', name);
  };
  raf = requestAnimationFrame(frame);
}

const smoothstep = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};

/** Devolve o lugar à pintura: o canvas some (0,12 s) e só depois larga o baú, para não pular de lugar no fade. */
function hide() {
  visible.value = false;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (phase === 'idle' && !visible.value) active.value = null;
  }, 160);
}

/**
 * Mouse sobre o baú `name` (on) ou saindo dele. Devolve false se não há WebGL ou se um baú está abrindo/aberto
 * (o pai usa o plano B). Ao sair, a pose volta ao repouso e o canvas devolve o lugar à pintura.
 */
function hover(name: string, on: boolean): boolean {
  if (phase !== 'idle' && phase !== 'hover') return false;
  if (!on) {
    if (phase === 'hover' && active.value === name) hoverOn = false;
    return true;
  }
  if (!props.chests[name]) return false;
  if (!prepare()) {
    emit('unavailable');
    return false;
  }
  clearTimeout(hideTimer);
  hoverOn = true;
  // de volta ao mesmo baú antes de ele assentar: segue de onde está, sem novo chacoalho
  if (phase === 'hover' && active.value === name) return true;
  active.value = name;
  phase = 'hover';
  hoverAmount = 1;
  cancelAnimationFrame(raf);
  const start = performance.now();
  let last = 0;
  const frame = (now: number) => {
    if (phase !== 'hover') return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    hoverAmount += ((hoverOn ? 1 : 0) - hoverAmount) * Math.min(1, dt * 7);
    const t = Math.max(0, (now - start) / 1000);
    if (!hoverOn && hoverAmount < 0.02) {
      // assentou: o último quadro coincide com a pintura
      lastPose = CHEST_REST;
      draw(name, CHEST_REST, t);
      phase = 'idle';
      hide();
      return;
    }
    lastPose = blendPose(CHEST_REST, chestHoverPose(t), hoverAmount);
    draw(name, lastPose, t);
    visible.value = true;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return true;
}

/** Mostra o baú parado numa pose (para conferir o modelo contra a pintura com `?chestDebug=1`). */
function preview(name: string, t = 0) {
  if (!prepare() || !props.chests[name]) return;
  active.value = name;
  requestAnimationFrame(() => {
    draw(name, chestOpenPose(t), t);
    visible.value = true;
  });
}

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  clearTimeout(hideTimer);
  canvas.value?.removeEventListener('webglcontextlost', onLost);
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  gl = null;
});

defineExpose({ prepare, open, close, hover, preview, active, visible });
</script>

<style scoped>
.chest-canvas {
  position: absolute;
  display: block;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.12s linear;
  /* a nitidez da pintura e a sombra no fundo da prateleira */
  filter: blur(0.03cqw) drop-shadow(0.3cqw 0.25cqw 0.3cqw rgba(28, 8, 6, 0.45));
}

.chest-canvas.is-on {
  opacity: 1;
}
</style>
