// Moedas e faíscas que saltam do baú aberto: posições como funções puras do tempo (sem estado por quadro), com
// sorteio de semente fixa, para o teste e a tela verem o mesmo. Unidades em px da arte, Y para baixo.

export interface LootParticle {
  kind: 'coin' | 'spark';
  /** velocidade inicial (px/s) e quando sai (s depois da abertura) */
  vx: number;
  vy: number;
  delay: number;
  /** diâmetro (moeda) ou raio do brilho (faísca), em px da arte */
  size: number;
  /** voltas por segundo da moeda girando no ar */
  spin: number;
  /** fase do cintilar das faíscas */
  phase: number;
}

export interface ParticleState {
  x: number;
  y: number;
  /** 0 a 1 */
  alpha: number;
  /** largura aparente da moeda (cos do giro), 0 a 1 */
  turn: number;
  alive: boolean;
}

/** Gravidade em px da arte por s² (um palco de 3840 px "parece" ter ~6 m de largura). */
export const GRAVITY = 1500;
const BOUNCE = 0.32;
export const LOOT_BURST = { coins: 16, sparks: 22, seconds: 2.4 } as const;

/** Gerador determinístico (mulberry32): mesma semente, mesmas partículas. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** As partículas de um baú de `width` px: moedas num leque para cima, faíscas mais lentas que sobem e somem. */
export function makeLootBurst(width: number, seed = 7): LootParticle[] {
  const rand = seeded(seed);
  const out: LootParticle[] = [];
  for (let i = 0; i < LOOT_BURST.coins; i += 1) {
    const angle = (-90 + (rand() - 0.5) * 110) * (Math.PI / 180);
    const speed = 520 + rand() * 420;
    out.push({
      kind: 'coin',
      vx: Math.cos(angle) * speed * 0.75,
      vy: Math.sin(angle) * speed,
      delay: rand() * 0.25,
      size: width * (0.075 + rand() * 0.04),
      spin: 1.5 + rand() * 2.5,
      phase: rand() * Math.PI * 2,
    });
  }
  for (let i = 0; i < LOOT_BURST.sparks; i += 1) {
    const angle = (-90 + (rand() - 0.5) * 70) * (Math.PI / 180);
    const speed = 90 + rand() * 200;
    out.push({
      kind: 'spark',
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      delay: rand() * 0.6,
      size: width * (0.02 + rand() * 0.025),
      spin: 0,
      phase: rand() * Math.PI * 2,
    });
  }
  return out;
}

/**
 * Onde a partícula está `t` s depois da abertura. Moedas caem e quicam uma vez no chão `floor` (px abaixo da boca
 * do baú) e somem deitadas; faíscas sobem devagar (quase sem peso), cintilam e se apagam.
 */
export function particleAt(p: LootParticle, t: number, floor: number): ParticleState {
  const s = t - p.delay;
  if (s <= 0) return { x: 0, y: 0, alpha: 0, turn: 1, alive: s > -1 && t < LOOT_BURST.seconds };
  if (p.kind === 'spark') {
    const life = 1.4;
    const u = s / life;
    if (u >= 1) return { x: 0, y: 0, alpha: 0, turn: 1, alive: false };
    const x = p.vx * s + 6 * Math.sin(3 * s + p.phase);
    const y = p.vy * s + 40 * s * s;
    const twinkle = 0.65 + 0.35 * Math.sin(18 * s + p.phase);
    return { x, y, alpha: (1 - u) * twinkle, turn: 1, alive: true };
  }
  // tempo até tocar o chão: y(s) = vy·s + g·s²/2 = floor
  const land = (-p.vy + Math.sqrt(p.vy * p.vy + 2 * GRAVITY * floor)) / GRAVITY;
  let x: number;
  let y: number;
  if (s < land) {
    x = p.vx * s;
    y = p.vy * s + (GRAVITY * s * s) / 2;
  } else {
    const vyUp = -(p.vy + GRAVITY * land) * BOUNCE;
    const r = s - land;
    const hop = Math.max(0, -(vyUp * r + (GRAVITY * r * r) / 2));
    x = p.vx * land + p.vx * 0.3 * Math.min(r, (-2 * vyUp) / GRAVITY);
    y = floor - hop;
  }
  const end = LOOT_BURST.seconds;
  const alpha = s > end - 0.6 ? Math.max(0, (end - s) / 0.6) : 1;
  const turn = s < land ? Math.abs(Math.cos(2 * Math.PI * p.spin * s + p.phase)) : 0.35;
  return { x, y, alpha, turn: Math.max(0.12, turn), alive: s < end };
}
