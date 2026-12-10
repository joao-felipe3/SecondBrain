// Sombreamento das engrenagens: o mesmo latão pintado da esfera armilar da Sala de Campanhas (cores amostradas dos
// anéis originais), para a parede do /day ter a mesma pincelada. Luz de cima à direita, onde fica a tocha.

export const VERTEX = `
attribute vec3 aPos;
attribute vec3 aNormal;
uniform mat4 uMV;
uniform vec2 uCenter;
uniform vec2 uBox;
uniform vec2 uShift;
uniform float uBias;
uniform vec2 uEye;
uniform float uDist;
varying vec3 vN;
varying vec3 vNL;
varying vec3 vObj;
varying float vBoxX;
void main() {
  vec4 v = uMV * vec4(aPos, 1.0);
  vN = (uMV * vec4(aNormal, 0.0)).xyz;
  vNL = aNormal;
  vObj = aPos;
  vBoxX = uCenter.x + v.x;
  // perspectiva: o que está mais perto (z maior) cresce e o que está mais longe encolhe. A escala parte do centro do
  // conjunto na horizontal (ele fica onde a pintura o pôs) e da altura do horizonte na vertical (de onde as linhas
  // convergem). Com a parede girada, o lado de lá fica menor, como as pedras pintadas.
  vec2 flatPos = vec2(uCenter.x + v.x, uCenter.y - v.y);
  float f = uDist / (uDist - v.z);
  vec2 p = uEye + (flatPos - uEye) * f;
  float x = (p.x + uShift.x) / uBox.x * 2.0 - 1.0;
  float y = 1.0 - (p.y + uShift.y) / uBox.y * 2.0;
  gl_Position = vec4(x, y, -v.z / 600.0 + uBias, 1.0);
}`;

export const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vN;
varying vec3 vNL;
varying vec3 vObj;
varying float vBoxX;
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
    gl_FragColor = vec4(0.13, 0.055, 0.05, 1.0);
    return;
  }
  vec3 p = vObj + uSeed;
  vec3 n = normalize(vN);
  if (n.z < 0.0) n = -n;

  vec3 L = normalize(vec3(0.8, 0.5, 0.42));
  float diffuse = smoothstep(0.0, 0.9, max(dot(n, L), 0.0));
  // ambiente: claro em cima, escuro embaixo; volta quente do chão do lado oposto à luz
  float env = smoothstep(-0.7, 0.85, n.y);
  float bounce = max(dot(n, normalize(vec3(-0.7, -0.45, 0.5))), 0.0);
  float t = 0.05 + 0.6 * diffuse + 0.2 * env + 0.1 * bounce;
  // pincelada: borda das faixas ondulada
  t += (vnoise(p * 0.12) - 0.5) * 0.08;
  // metal velho: manchas largas de tom e um grão médio, para a peça não parecer uma cor chapada
  t += (vnoise(p * 0.03 + 3.0) - 0.5) * 0.18;
  t += (vnoise(p * 0.45) - 0.5) * 0.07;

  // as sombras puxam o roxo-avermelhado da parede e da tocha em volta
  vec3 c0 = vec3(0.32, 0.1, 0.065);
  vec3 c1 = vec3(0.53, 0.2, 0.09);
  vec3 c2 = vec3(0.72, 0.38, 0.16);
  vec3 c3 = vec3(0.9, 0.55, 0.26);
  vec3 c4 = vec3(0.99, 0.79, 0.42);
  float w = 0.13;
  vec3 color = c0;
  color = mix(color, c1, smoothstep(0.30 - w, 0.30 + w, t));
  color = mix(color, c2, smoothstep(0.52 - w, 0.52 + w, t));
  color = mix(color, c3, smoothstep(0.76 - w, 0.76 + w, t));
  color = mix(color, c4, smoothstep(0.93 - w, 0.93 + w, t));

  // azinhavre nas partes de sombra, como o metal da sala
  float patina = smoothstep(0.6, 0.8, vnoise(p * 0.05 + 7.0)) * (1.0 - smoothstep(0.35, 0.75, t));
  color = mix(color, vec3(0.34, 0.26, 0.12), patina * 0.1);
  // menos saturado: a pintura da sala é de cores baixas
  color = mix(vec3(dot(color, vec3(0.3, 0.59, 0.11))), color, 1.0);

  // a tocha fica à direita: a parede da esquerda recebe menos luz, e a sombra puxa o roxo da pedra
  float falloff = smoothstep(0.0, 560.0, vBoxX);
  color *= mix(0.94, 1.08, falloff);
  color = mix(color, color * vec3(0.9, 0.78, 0.9), (1.0 - falloff) * 0.15);

  // pincelada: faixas de tinta alongadas (o ruído é esticado em uma direção) e pontilhado nas sombras, como as peças
  // de latão pintadas da sala; o realce das bordas claras é mais quente
  float stroke = vnoise(vec3(p.x * 0.55 + p.y * 0.12, p.y * 0.05, p.z * 0.1) + 11.0);
  color *= 0.92 + stroke * 0.16;
  float dots = hash(vec3(floor(gl_FragCoord.xy / 3.0), 2.0));
  color *= 1.0 - smoothstep(0.62, 0.9, dots) * 0.16 * (1.0 - smoothstep(0.2, 0.7, t));
  color *= vec3(1.03, 0.97, 0.9);

  // granulado fino, como a textura da tela pintada
  color += (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) * 0.04;
  gl_FragColor = vec4(color, 1.0);
}`;
