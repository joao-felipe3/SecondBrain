import type { DialogueLine, Random, RegionId } from '../adventure.types';

/**
 * AV13, as decisões implícitas: a constância e a retomada só acrescentam falas. Nada é tirado, nada é contado na tela.
 */
export interface Vigil {
  /** dias seguidos com foco */
  days: number;
  /** o último dia contado */
  day: string;
}

/** chance de um companheiro aparecer quando a tarefa interrompida é retomada */
export const RESUME_CHANCE = 1 / 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export function keepVigil(vigil: Vigil | null | undefined, now: Date): Vigil {
  const day = now.toDateString();
  if (vigil?.day === day) return vigil;
  const yesterday = new Date(now.getTime() - DAY_MS).toDateString();
  return { day, days: vigil?.day === yesterday ? vigil.days + 1 : 1 };
}

const tell = (text: string): DialogueLine => ({ who: 'narrador', text });

const VIGIL_LINES: Record<number, DialogueLine> = {
  3: tell('A lareira do Saguão estava acesa quando você chegou. Alguém a está esperando acesa.'),
  7: tell('Mestra Agda deixou uma caneca quente no seu lugar, sem perguntar nada.'),
  14: tell('Brasa já sabe a hora em que você vem, e espera na porta.'),
  30: tell('Há uma marca nova na mesa, no seu lugar. Ninguém diz quem a talhou.'),
};

/** A fala de reconhecimento do dia, uma vez só. */
export function vigilLine(vigil: Vigil, told: string | undefined): DialogueLine | null {
  return told === vigil.day ? null : (VIGIL_LINES[vigil.days] ?? null);
}

export function resumeLines(region: RegionId, random: Random): DialogueLine[] {
  if (random() >= RESUME_CHANCE) return [];
  if (region === 'forest')
    return [tell('Brasa volta com o graveto que tinha largado no caminho, e o termina de roer.')];
  return [
    tell('Bram senta ao seu lado e retoma um nó que tinha deixado pela metade.'),
    { who: 'bram', text: 'Voltar ao que ficou é o mais difícil. O resto é só fazer.' },
  ];
}
