<template>
  <!--
    Esfera armilar em 3D (WebGL, sem biblioteca): substitui a pintura dos anéis. Fica parada na pose de repouso
    e, ao clicar, gira com inércia e pousa de novo nela. Sem WebGL, avisa o pai (`unavailable`) e a pintura vale.
  -->
  <canvas ref="canvas" class="sphere-canvas" :class="{ 'is-on': visible }" :style="boxStyle" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { artBoxStyle } from '~/features/calendar/composables/useCalendarScene';
import {
  ARMILLARY,
  buildArmillary,
  cameraMatrix,
  identity,
  multiply,
  rotY,
  spinAngle,
  spinFinished,
  type ArmillaryPart,
  type Mat4,
  REST_ANGLE,
} from '~/features/calendar/composables/useArmillary';
import sprites from '~/features/calendar/data/calendar-sprites.json';

const emit = defineEmits<{ (e: 'ready'): void; (e: 'unavailable'): void; (e: 'end'): void }>();

const box = sprites.sphereCanvas;
const boxStyle = artBoxStyle(box);

/** espessura do contorno escuro, em px da arte (a pintura tem ~4) */
const OUTLINE = 5.5;
const OUTLINE_STEPS = 12;
const OUTLINE_BIAS = 14 / 600;

const VERTEX = `
attribute vec3 aPos;
attribute vec3 aNormal;
uniform mat4 uMV;
uniform vec2 uCenter;
uniform vec2 uBox;
uniform vec2 uShift;
uniform float uBias;
varying vec3 vN;
varying vec3 vNL;
varying vec3 vObj;
void main() {
  vec4 v = uMV * vec4(aPos, 1.0);
  vN = (uMV * vec4(aNormal, 0.0)).xyz;
  vNL = aNormal;
  vObj = aPos;
  float x = (uCenter.x + v.x + uShift.x) / uBox.x * 2.0 - 1.0;
  float y = 1.0 - (uCenter.y - v.y + uShift.y) / uBox.y * 2.0;
  gl_Position = vec4(x, y, -v.z / 600.0 + uBias, 1.0);
}`;

// Latão pintado: a luz vira uma escala de 0 a 1 que é cortada em 5 faixas com as cores do latão da própria
// pintura (amostradas dos anéis originais): sombra marrom-avermelhada, meios-tons laranja e um realce amarelo
// estreito. Luz de cima à direita, onde fica a tocha. O ruído só entorta a borda das faixas, como pincelada.
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vN;
varying vec3 vNL;
varying vec3 vObj;
uniform float uOutline;
uniform float uSeed;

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

void main() {
  if (uOutline > 0.5) {
    gl_FragColor = vec4(0.15, 0.045, 0.03, 1.0);
    return;
  }
  vec3 p = vObj + uSeed;
  vec3 n = normalize(vN);
  if (n.z < 0.0) n = -n;

  vec3 L = normalize(vec3(0.55, 0.62, 0.6));
  float diffuse = smoothstep(0.0, 0.9, max(dot(n, L), 0.0));
  // ambiente: claro em cima, escuro embaixo; volta quente do chão do lado oposto à luz
  float env = smoothstep(-0.7, 0.85, n.y);
  float bounce = max(dot(n, normalize(vec3(-0.7, -0.45, 0.5))), 0.0);
  float t = 0.09 + 0.6 * diffuse + 0.2 * env + 0.1 * bounce;
  // pincelada: borda das faixas ondulada
  t += (vnoise(p * 0.12) - 0.5) * 0.08;

  // as sombras puxam o roxo-avermelhado da parede e da tocha em volta
  vec3 c0 = vec3(0.36, 0.115, 0.06);
  vec3 c1 = vec3(0.55, 0.22, 0.09);
  vec3 c2 = vec3(0.83, 0.4, 0.116);
  vec3 c3 = vec3(0.97, 0.6, 0.1);
  vec3 c4 = vec3(0.99, 0.79, 0.25);
  float w = 0.1;
  vec3 color = c0;
  color = mix(color, c1, smoothstep(0.30 - w, 0.30 + w, t));
  color = mix(color, c2, smoothstep(0.52 - w, 0.52 + w, t));
  color = mix(color, c3, smoothstep(0.76 - w, 0.76 + w, t));
  color = mix(color, c4, smoothstep(0.93 - w, 0.93 + w, t));

  // granulado fino, como a textura da tela pintada
  color += (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) * 0.04;
  gl_FragColor = vec4(color, 1.0);
}`;

interface GpuPart {
  part: ArmillaryPart;
  position: WebGLBuffer;
  normal: WebGLBuffer;
  count: number;
}

const canvas = ref<HTMLCanvasElement | null>(null);
const visible = ref(false);

let gl: WebGLRenderingContext | null = null;
let program: WebGLProgram | null = null;
let gpu: GpuPart[] = [];
let uniforms: Record<string, WebGLUniformLocation | null> = {};
let attribs = { pos: 0, normal: 0 };
let camera: Mat4 = identity();
let raf = 0;
let observer: ResizeObserver | undefined;
let running = false;
/** pose atual (graus em torno da haste): o giro e a deriva do mouse partem dela e voltam a ela */
let angle = REST_ANGLE;
let velocity = 0;
let hovered = false;
let drifting = false;
let lastDrift = 0;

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
      ['uMV', 'uCenter', 'uBox', 'uShift', 'uBias', 'uOutline', 'uSeed'].map((name) => [
        name,
        gl!.getUniformLocation(program!, name),
      ]),
    );
    attribs = {
      pos: gl.getAttribLocation(program, 'aPos'),
      normal: gl.getAttribLocation(program, 'aNormal'),
    };
    gpu = buildArmillary().map((part) => {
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
  gl = null;
  cancelAnimationFrame(raf);
  running = false;
  visible.value = false;
  emit('unavailable');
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
    // redimensionar apaga o quadro: redesenha o repouso (parado) ou deixa o giro continuar
    if (!running) draw(angle);
  }
}

function drawPart(item: GpuPart, spin: Mat4) {
  const g = gl!;
  const model = item.part.spins ? multiply(spin, item.part.local) : item.part.local;
  g.uniformMatrix4fv(uniforms.uMV!, false, multiply(camera, model));
  g.bindBuffer(g.ARRAY_BUFFER, item.position);
  g.vertexAttribPointer(attribs.pos, 3, g.FLOAT, false, 0, 0);
  g.bindBuffer(g.ARRAY_BUFFER, item.normal);
  g.vertexAttribPointer(attribs.normal, 3, g.FLOAT, false, 0, 0);

  // contorno escuro: a peça repetida deslocada em volta, por baixo dela mesma
  // o contorno vai um pouco para trás: em superfícies inclinadas o deslocamento o traria à frente do corpo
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

function draw(angle: number) {
  if (!gl) return;
  const g = gl;
  const el = canvas.value!;
  g.viewport(0, 0, el.width, el.height);
  g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
  g.uniform2f(uniforms.uBox!, box.w, box.h);
  g.uniform2f(uniforms.uCenter!, ARMILLARY.center.x - box.x, ARMILLARY.center.y - box.y);
  const spin = rotY(angle);
  for (const item of gpu) drawPart(item, spin);
}

/** Inicia o giro. Devolve false se já está girando ou se não há WebGL (o pai usa o plano B). */
function spin(): boolean {
  if (running) return false;
  if (!gl && !init()) {
    emit('unavailable');
    return false;
  }
  resize();
  running = true;
  cancelAnimationFrame(raf);
  drifting = false;
  velocity = 0;
  const base = angle;
  const start = performance.now();
  const frame = (now: number) => {
    const t = (now - start) / 1000;
    draw(base + spinAngle(t));
    if (!spinFinished(t)) {
      raf = requestAnimationFrame(frame);
      return;
    }
    running = false;
    // um número inteiro de voltas: pousa na mesma pose em que estava
    draw(angle);
    emit('end');
    if (hovered) startDrift();
  };
  raf = requestAnimationFrame(frame);
  return true;
}

/** Com o mouse em cima, a esfera começa a girar devagar; ao sair, o giro perde velocidade e para. */
const DRIFT_SPEED = 26;
const DRIFT_EASE = 0.45;

function drift(now: number) {
  const dt = Math.min(0.05, (now - lastDrift) / 1000);
  lastDrift = now;
  velocity += ((hovered ? DRIFT_SPEED : 0) - velocity) * (1 - Math.exp(-dt / DRIFT_EASE));
  angle = (angle + velocity * dt) % 360;
  draw(angle);
  if (!running && (hovered || velocity > 0.4)) {
    raf = requestAnimationFrame(drift);
  } else {
    drifting = false;
    velocity = 0;
  }
}

function startDrift() {
  if (drifting || running || !gl) return;
  drifting = true;
  lastDrift = performance.now();
  raf = requestAnimationFrame(drift);
}

function hover(on: boolean) {
  hovered = on;
  if (on) startDrift();
}

onMounted(() => {
  // prepara o contexto já na entrada da página, para o primeiro clique não engasgar
  if (!init()) {
    emit('unavailable');
    return;
  }
  draw(angle);
  visible.value = true;
  emit('ready');
  if (typeof ResizeObserver !== 'undefined' && canvas.value) {
    observer = new ResizeObserver(resize);
    observer.observe(canvas.value);
  }
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  observer?.disconnect();
  canvas.value?.removeEventListener('webglcontextlost', onLost);
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  gl = null;
});

/** Mostra o modelo parado em `angle` (para conferir a pose de repouso contra a pintura). */
function preview(pose = 0) {
  if (!gl && !init()) return;
  resize();
  draw(pose);
  visible.value = true;
}

defineExpose({ spin, preview, hover });
</script>

<style scoped>
.sphere-canvas {
  position: absolute;
  display: block;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s linear;
  /* leve suavização para igualar a nitidez da pintura, e a sombra que a luz da tocha (à direita) joga na parede */
  filter: blur(0.035cqw) drop-shadow(-0.55cqw 0.45cqw 0.45cqw rgba(28, 8, 6, 0.5));
}

.sphere-canvas.is-on {
  opacity: 1;
}
</style>
