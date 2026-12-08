/** Shaders da constelação arcana: um para pontos (estrelas, partículas, runas) e um para linhas de luz. */
const PROJECT = `
uniform mat4 uCamera;
uniform float uAspect;
uniform float uTanHalf;
uniform float uDistance;
vec4 project(vec3 p) {
  float halfHeight = (uDistance - p.z) * uTanHalf;
  return uCamera * vec4(p.x * halfHeight * uAspect, p.y * halfHeight, p.z, 1.0);
}
`;

export const POINT_VERTEX = `
attribute vec3 aPos;
attribute vec3 aData;
uniform float uTime;
uniform float uScale;
uniform float uRise;
uniform float uBurst;
uniform float uTwinkle;
uniform vec2 uTarget;
uniform float uPull;
varying float vGlow;
varying float vGlyph;
${PROJECT}
void main() {
  vec3 p = aPos;
  float phase = aData.y;
  // partículas sobem e voltam por baixo, balançando
  if (uRise > 0.0) {
    p.y = mod(p.y + 1.2 + uTime * uRise * (0.6 + 0.4 * sin(phase)), 2.4) - 1.2;
    p.x += sin(uTime * 0.4 + phase) * 0.03;
    // são puxadas, em ciclos, para a constelação da etapa em andamento
    float cycle = fract(uTime * 0.12 + phase / 6.2832);
    float pull = uPull * step(0.55, fract(phase * 3.7)) * cycle * cycle;
    p.xy = mix(p.xy, uTarget, pull);
  }
  // clarão: do centro para fora
  if (uBurst > 0.0) {
    p.xy *= uBurst * 1.3;
  }
  gl_Position = project(p);
  float near = uDistance / max(1.0, gl_Position.w);
  gl_PointSize = aData.x * uScale * near;
  vGlow = 1.0 - uTwinkle + uTwinkle * (0.5 + 0.5 * sin(uTime * 1.7 + phase * 3.0));
  vGlyph = aData.z;
}
`;

export const POINT_FRAGMENT = `
precision mediump float;
uniform vec3 uColor;
uniform float uAlpha;
uniform float uGlyphs;
uniform sampler2D uAtlas;
varying float vGlow;
varying float vGlyph;
void main() {
  float alpha;
  if (uGlyphs > 0.5) {
    vec2 cell = vec2(mod(vGlyph, 4.0), floor(vGlyph / 4.0));
    alpha = texture2D(uAtlas, (cell + gl_PointCoord) / 4.0).a;
  } else {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    alpha = smoothstep(1.0, 0.0, d);
    alpha = alpha * alpha + smoothstep(0.35, 0.0, d) * 0.6;
  }
  gl_FragColor = vec4(uColor, clamp(alpha * uAlpha * vGlow, 0.0, 1.0));
}
`;

export const LINE_VERTEX = `
attribute vec3 aPos;
${PROJECT}
void main() {
  gl_Position = project(aPos);
}
`;

export const LINE_FRAGMENT = `
precision mediump float;
uniform vec3 uColor;
uniform float uAlpha;
void main() {
  gl_FragColor = vec4(uColor, uAlpha);
}
`;
