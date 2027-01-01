// Quem aparece em volta do fogo na pausa: quem fala na cena e, se sobrar lugar, os companheiros mais próximos.
import type { Speaker } from '~/features/adventure/composables/useAdventure';
import { STORY_PEOPLE, type StoryPersonId } from '~/features/hero/composables/storyPeople';

/** mais que isso, os bonecos se amontoam */
export const CAMP_SEATS = 5;

/** o boneco de cada companheiro, pelo nome do laço */
const BOND_PERSON: Record<string, StoryPersonId> = {
  Bram: 'bram',
  Nara: 'nara',
  Gloin: 'gloin',
  Korga: 'korga',
  Pip: 'pip',
  Arquivista: 'arquivista',
  Ivo: 'ivo',
};

/** quem fala e tem boneco (o narrador, Dorn e outros são só voz) */
export function personOf(who?: Speaker): StoryPersonId | null {
  if (who === 'sapo') return 'barto';
  return who && who in STORY_PEOPLE ? (who as StoryPersonId) : null;
}

/** os lugares não mudam a cada fala; quem está falando nunca fica de fora */
export function campCast(
  speakers: Speaker[],
  bonds: { name: string; level: number }[],
  current?: Speaker,
  seats = CAMP_SEATS,
): StoryPersonId[] {
  const close = [...bonds].sort((a, b) => b.level - a.level).map((bond) => BOND_PERSON[bond.name]);
  const all = [...new Set([...speakers.map(personOf), ...close])].filter(
    (id): id is StoryPersonId => !!id,
  );
  const cast = all.slice(0, seats);
  const talking = personOf(current);
  if (talking && !cast.includes(talking)) cast[seats - 1] = talking;
  return cast;
}
