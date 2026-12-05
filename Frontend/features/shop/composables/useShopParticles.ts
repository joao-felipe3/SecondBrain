// Poeira e fagulhas da Taverna: cada partícula é uma função do tempo (laços sem fim, sem estado por quadro), com
// parâmetros sorteados de semente fixa. Unidades em px da arte de 3840, Y para baixo.
import { seeded } from '~/features/shop/composables/useLootBurst';

/** Onde há luz para a poeira aparecer: os cones das duas lâmpadas e a luz da tocha ao lado das garrafas. */
export const DUST_ZONES = [
  { x: 560, y: 520, w: 380, h: 520 },
  { x: 2670, y: 520, w: 380, h: 520 },
  { x: 1150, y: 520, w: 260, h: 360 },
] as const;

export interface DustMote {
  zone: number;
  x0: number;
  y0: number;
  /** px/s para cima (a poeira sobe no ar quente, devagar) */
  rise: number;
  sway: number;
  freq: number;
  phase: number;
  size: number;
}

export interface Ember {
  x0: number;
  /** quanto sobe numa vida (px) e quanto dura a vida (s) */
  rise: number;
  life: number;
  offset: number;
  sway: number;
  size: number;
}

export interface ParticleDraw {
  x: number;
  y: number;
  alpha: number;
}

export function makeAmbientParticles(seed = 11) {
  const rand = seeded(seed);
  const dust: DustMote[] = [];
  DUST_ZONES.forEach((zone, z) => {
    const count = z === 2 ? 8 : 14;
    for (let i = 0; i < count; i += 1) {
      dust.push({
        zone: z,
        x0: zone.x + rand() * zone.w,
        y0: rand() * zone.h,
        rise: 6 + rand() * 10,
        sway: 6 + rand() * 14,
        freq: 0.05 + rand() * 0.12,
        phase: rand() * Math.PI * 2,
        size: 1.6 + rand() * 1.8,
      });
    }
  });
  const embers: Ember[] = [];
  for (let i = 0; i < 16; i += 1) {
    embers.push({
      x0: 0.1 + rand() * 0.8,
      rise: 140 + rand() * 200,
      life: 1.4 + rand() * 1.6,
      offset: rand() * 4,
      sway: 5 + rand() * 12,
      size: 2 + rand() * 2.4,
    });
  }
  return { dust, embers };
}

/** Poeira: sobe devagar dando a volta na zona, balança de lado e brilha mais no meio do cone de luz. */
export function dustAt(p: DustMote, t: number): ParticleDraw {
  const zone = DUST_ZONES[p.zone]!;
  const climbed = (p.y0 + zone.h - ((p.rise * t) % zone.h)) % zone.h;
  const y = zone.y + climbed;
  const x = p.x0 + p.sway * Math.sin(2 * Math.PI * p.freq * t + p.phase);
  // some perto das bordas da zona (entra e sai da luz)
  const v = climbed / zone.h;
  const u = (x - zone.x) / zone.w;
  const edge = Math.min(1, v * 5, (1 - v) * 5) * Math.max(0, Math.min(1, u * 4, (1 - u) * 4));
  const twinkle = 0.55 + 0.45 * Math.sin(2 * Math.PI * 0.4 * t + p.phase * 3);
  return { x, y, alpha: 0.5 * edge * twinkle };
}

/** Fagulha: nasce nas toras, sobe balançando, esfria (amarelo → laranja) e apaga. */
export function emberAt(
  p: Ember,
  t: number,
  hearth: { x: number; w: number; base: number },
): ParticleDraw & { hot: boolean } {
  const u = ((t + p.offset) % p.life) / p.life;
  const x = hearth.x + p.x0 * hearth.w + p.sway * Math.sin(u * 9 + p.offset * 5);
  const y = hearth.base - 30 - p.rise * u;
  const alpha = u < 0.1 ? u * 10 : 1 - Math.pow((u - 0.1) / 0.9, 1.6);
  return { x, y, alpha: Math.max(0, alpha) * 0.95, hot: u < 0.35 };
}
