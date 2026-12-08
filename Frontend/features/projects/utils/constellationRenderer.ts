import { multiply, rotX, rotY, translate, type Mat4 } from '../../../composables/scene/meshMath';
import {
  buildClusters,
  scatter,
  SKY_RUNES,
  skyMood,
  type SkyMood,
  type SkyState,
} from './constellationScene';
import { LINE_FRAGMENT, LINE_VERTEX, POINT_FRAGMENT, POINT_VERTEX } from './constellationShaders';

export interface SkyRenderer {
  setState(state: SkyState): void;
  /** posição do mouse sobre o diálogo, de -1 a 1 */
  setPointer(x: number, y: number): void;
  /** parada: um quadro fixo, redesenhado só quando o estado muda */
  setStill(still: boolean): void;
  resize(): void;
  destroy(): void;
}

export interface SkyOptions {
  still?: boolean;
  onLost?: () => void;
}

const DISTANCE = 10;
const TAN_HALF = Math.tan((50 * Math.PI) / 360);
const FRAME_MS = 1000 / 30;
const BURST_SECONDS = 1.8;

interface Program {
  program: WebGLProgram;
  at: (name: string) => WebGLUniformLocation | null;
}

function perspective(aspect: number): Mat4 {
  const near = 1;
  const far = 40;
  const f = 1 / TAN_HALF;
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

function link(gl: WebGLRenderingContext, vertex: string, fragment: string): Program {
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'aPos');
  gl.bindAttribLocation(program, 1, 'aData');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link');
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    at: (name) => {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
      return cache.get(name)!;
    },
  };
}

/** Os 16 glifos desenhados num canvas 2D, em grade 4x4, para virarem textura. */
function runeAtlas(): HTMLCanvasElement {
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 512;
  const ctx = atlas.getContext('2d');
  if (!ctx) return atlas;
  ctx.font = '84px "Segoe UI Historic", "Noto Sans Runic", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = '#fff';
  ctx.shadowBlur = 14;
  Array.from(SKY_RUNES).forEach((glyph, i) => {
    ctx.fillText(glyph, (i % 4) * 128 + 64, Math.floor(i / 4) * 128 + 64);
  });
  return atlas;
}

/** Devolve null quando não há WebGL: quem chama fica só com o fundo em CSS. */
export function createSkyRenderer(
  canvas: HTMLCanvasElement,
  options: SkyOptions = {},
): SkyRenderer | null {
  let gl: WebGLRenderingContext | null = null;
  let points: Program;
  let lines: Program;
  if (typeof WebGLRenderingContext === 'undefined') return null;
  try {
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) return null;
    points = link(gl, POINT_VERTEX, POINT_FRAGMENT);
    lines = link(gl, LINE_VERTEX, LINE_FRAGMENT);
  } catch {
    return null;
  }
  const g = gl;
  let still = !!options.still;
  const narrow = (canvas.clientWidth || 800) < 600;
  const buffers: WebGLBuffer[] = [];
  const buffer = (data: Float32Array | null) => {
    const b = g.createBuffer()!;
    buffers.push(b);
    if (data) {
      g.bindBuffer(g.ARRAY_BUFFER, b);
      g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW);
    }
    return b;
  };

  const counts = narrow
    ? { stars: 160, motes: 90, runes: 18, burst: 90 }
    : { stars: 320, motes: 180, runes: 34, burst: 160 };
  const stars = buffer(scatter(counts.stars, 11, [1.5, 4], [-8, -2]));
  const motes = buffer(scatter(counts.motes, 23, [3, 9], [-4, 2]));
  const runes = buffer(scatter(counts.runes, 37, [16, 38], [-7, 0]));
  const burstPoints = buffer(scatter(counts.burst, 41, [6, 18], [-1, 1]));

  const clusters = buildClusters();
  const clusterBuffers = clusters.map((cluster) => {
    const dots: number[] = [];
    for (let i = 0; i < cluster.nodes.length; i += 3) {
      dots.push(cluster.nodes[i]!, cluster.nodes[i + 1]!, cluster.nodes[i + 2]!, 13, i, 0);
    }
    const segments = cluster.edges.flatMap(([a, b]) => [
      ...cluster.nodes.slice(a * 3, a * 3 + 3),
      ...cluster.nodes.slice(b * 3, b * 3 + 3),
    ]);
    return {
      dots: buffer(new Float32Array(dots)),
      dotCount: dots.length / 6,
      rune: buffer(new Float32Array([...cluster.center, 46, 0, cluster.glyph])),
      lines: buffer(new Float32Array(segments)),
      lineCount: segments.length / 3,
    };
  });
  const pulses = buffer(null);
  const links = buffer(null);

  const texture = g.createTexture();
  g.bindTexture(g.TEXTURE_2D, texture);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, runeAtlas());
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);

  g.enable(g.BLEND);
  // brilho somado na cor, sem estourar a opacidade do canvas sobre o fundo em CSS
  g.blendFuncSeparate(g.SRC_ALPHA, g.ONE, g.ONE, g.ONE_MINUS_SRC_ALPHA);
  g.clearColor(0, 0, 0, 0);

  let mood: SkyMood = skyMood({ status: 'idle', steps: [] });
  let status = 'idle';
  let time = 4;
  let burstAge = Infinity;
  let pointer = { x: 0, y: 0 };
  let eased = { x: 0, y: 0 };
  let frameId = 0;
  let last = 0;
  let alive = true;

  function use(p: Program, camera: Mat4, aspect: number) {
    g.useProgram(p.program);
    g.uniformMatrix4fv(p.at('uCamera'), false, camera);
    g.uniform1f(p.at('uAspect'), aspect);
    g.uniform1f(p.at('uTanHalf'), TAN_HALF);
    g.uniform1f(p.at('uDistance'), DISTANCE);
  }

  interface PointStyle {
    color: number[];
    alpha: number;
    glyphs?: boolean;
    rise?: number;
    burst?: number;
    twinkle?: number;
    scale?: number;
    pull?: [number, number];
  }

  function drawPoints(b: WebGLBuffer, count: number, style: PointStyle) {
    g.bindBuffer(g.ARRAY_BUFFER, b);
    g.enableVertexAttribArray(0);
    g.enableVertexAttribArray(1);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 24, 0);
    g.vertexAttribPointer(1, 3, g.FLOAT, false, 24, 12);
    const density = canvas.width / Math.max(1, canvas.clientWidth);
    g.uniform3fv(points.at('uColor'), style.color);
    g.uniform1f(points.at('uAlpha'), style.alpha);
    g.uniform1f(points.at('uGlyphs'), style.glyphs ? 1 : 0);
    g.uniform1f(points.at('uRise'), style.rise ?? 0);
    g.uniform1f(points.at('uBurst'), style.burst ?? 0);
    g.uniform1f(points.at('uTwinkle'), style.twinkle ?? 0);
    g.uniform1f(points.at('uScale'), (style.scale ?? 1) * density);
    g.uniform2fv(points.at('uTarget'), style.pull ?? [0, 0]);
    g.uniform1f(points.at('uPull'), style.pull ? 0.9 : 0);
    g.drawArrays(g.POINTS, 0, count);
  }

  function drawLines(b: WebGLBuffer, count: number, color: number[], alpha: number) {
    g.bindBuffer(g.ARRAY_BUFFER, b);
    g.enableVertexAttribArray(0);
    g.disableVertexAttribArray(1);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 12, 0);
    g.uniform3fv(lines.at('uColor'), color);
    g.uniform1f(lines.at('uAlpha'), alpha);
    g.drawArrays(g.LINES, 0, count);
  }

  function draw() {
    const aspect = canvas.width / Math.max(1, canvas.height);
    // a câmera deriva sozinha e acompanha um pouco o mouse
    const yaw = Math.sin(time * 0.11) * 3 + eased.x * 5;
    const pitch = Math.cos(time * 0.09) * 2 + eased.y * 4;
    const camera = multiply(
      perspective(aspect),
      multiply(translate(0, 0, -DISTANCE), multiply(rotX(pitch), rotY(yaw))),
    );
    g.viewport(0, 0, canvas.width, canvas.height);
    g.clear(g.COLOR_BUFFER_BIT);

    use(lines, camera, aspect);
    clusters.forEach((_, i) => {
      const m = mood.clusters[i]!;
      const b = clusterBuffers[i]!;
      const breath = m.active ? 0.75 + 0.25 * Math.sin(time * 3) : 1;
      if (m.visible) drawLines(b.lines, b.lineCount, m.color, m.alpha * 0.5 * breath);
    });
    if (mood.linked) {
      const lit = clusters.filter((_, i) => mood.clusters[i]!.visible);
      const segments = lit.flatMap((c, i) => [...c.center, ...lit[(i + 1) % lit.length]!.center]);
      g.bindBuffer(g.ARRAY_BUFFER, links);
      g.bufferData(g.ARRAY_BUFFER, new Float32Array(segments), g.DYNAMIC_DRAW);
      drawLines(links, segments.length / 3, mood.dust, 0.22 + 0.08 * Math.sin(time * 2));
    }

    use(points, camera, aspect);
    drawPoints(stars, counts.stars, { color: [0.85, 0.82, 1], alpha: 0.7, twinkle: 0.8 });
    drawPoints(runes, counts.runes, { color: mood.dust, alpha: 0.4, glyphs: true, twinkle: 0.7 });

    const busy = mood.clusters.findIndex((m) => m.active);
    drawPoints(motes, counts.motes, {
      color: mood.dust,
      alpha: 0.65,
      rise: 0.045,
      twinkle: 0.5,
      pull: busy >= 0 ? [clusters[busy]!.center[0], clusters[busy]!.center[1]] : undefined,
    });

    const sparks: number[] = [];
    clusters.forEach((cluster, i) => {
      const m = mood.clusters[i]!;
      const b = clusterBuffers[i]!;
      if (!m.visible) return;
      const breath = m.active ? 1 + 0.25 * Math.sin(time * 3) : 1;
      drawPoints(b.dots, b.dotCount, { color: m.color, alpha: m.alpha, scale: breath });
      drawPoints(b.rune, 1, { color: m.color, alpha: m.alpha, glyphs: true, scale: breath });
      if (!m.active) return;
      // pulsos de luz correndo pelas linhas da etapa em andamento
      cluster.edges.forEach(([a, z], e) => {
        const t = (time * 0.7 + e * 0.31) % 1;
        const from = cluster.nodes.slice(a * 3, a * 3 + 3);
        const to = cluster.nodes.slice(z * 3, z * 3 + 3);
        sparks.push(...from.map((v, k) => v + (to[k]! - v) * t), 18, 0, 0);
      });
    });
    if (sparks.length) {
      g.bindBuffer(g.ARRAY_BUFFER, pulses);
      g.bufferData(g.ARRAY_BUFFER, new Float32Array(sparks), g.DYNAMIC_DRAW);
      drawPoints(pulses, sparks.length / 6, { color: [0.85, 1, 1], alpha: 0.9 });
    }
    if (burstAge < BURST_SECONDS) {
      const t = burstAge / BURST_SECONDS;
      drawPoints(burstPoints, counts.burst, {
        color: [1, 0.9, 0.55],
        alpha: (1 - t) * (1 - t),
        burst: 0.05 + 1 - (1 - t) ** 3,
        scale: 1.6,
      });
    }
  }

  function frame(now: number) {
    frameId = requestAnimationFrame(frame);
    if (now - last < FRAME_MS - 1) return;
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
    last = now;
    time += dt * mood.speed;
    burstAge += dt;
    eased = {
      x: eased.x + (pointer.x - eased.x) * 0.06,
      y: eased.y + (pointer.y - eased.y) * 0.06,
    };
    draw();
  }

  function play() {
    if (!alive || still || frameId || document.hidden) return;
    last = 0;
    frameId = requestAnimationFrame(frame);
  }
  function pause() {
    if (frameId) cancelAnimationFrame(frameId);
    frameId = 0;
  }
  const onVisibility = () => (document.hidden ? pause() : play());
  const onLost = (event: Event) => {
    event.preventDefault();
    alive = false;
    pause();
    options.onLost?.();
  };

  function resize() {
    if (!alive) return;
    const density = Math.min(1.5, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(canvas.clientWidth * density));
    const height = Math.max(1, Math.round(canvas.clientHeight * density));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    draw();
  }

  document.addEventListener('visibilitychange', onVisibility);
  canvas.addEventListener('webglcontextlost', onLost);
  resize();
  play();

  return {
    setState(state) {
      mood = skyMood(state);
      if (state.status === 'ready' && status !== 'ready' && !still) burstAge = 0;
      status = state.status;
      if (alive && !frameId) draw();
    },
    setPointer(x, y) {
      if (!still) pointer = { x, y };
    },
    resize,
    setStill(value) {
      still = value;
      if (still) {
        pause();
        burstAge = Infinity;
        if (alive) draw();
      } else play();
    },
    destroy() {
      alive = false;
      pause();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      buffers.forEach((b) => g.deleteBuffer(b));
      g.deleteTexture(texture);
      g.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
