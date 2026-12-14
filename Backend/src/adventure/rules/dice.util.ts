import type { Random } from '../adventure.types';

export function rollD20(random: Random): number {
  return Math.min(20, Math.floor(random() * 20) + 1);
}
