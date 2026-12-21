// Quem fala no acampamento: o nome e o retrato de cada um.
import type { Speaker } from '~/features/adventure/composables/useAdventure';

// o arquivo do retrato; o narrador e a irmã de Tomé falam sem um
const portraitOf = (name: string) => `/sprites/adventure/portraits/${name}.webp`;
const person = (name: string) => `/sprites/people/${name}/portrait.webp`;
export const SPEAKERS: Record<Speaker, { name: string; portrait?: string }> = {
  narrador: { name: '' },
  agda: { name: 'Mestra Agda', portrait: portraitOf('agda') },
  brasa: { name: 'Brasa', portrait: portraitOf('brasa') },
  rapaz: { name: 'Rapaz da vila', portrait: portraitOf('rapaz') },
  tome: { name: 'Tomé', portrait: portraitOf('rapaz') },
  irma: { name: 'A irmã de Tomé' },
  goblin: { name: 'Goblin magro', portrait: portraitOf('goblin') },
  bram: { name: 'Bram', portrait: portraitOf('bram') },
  nara: { name: 'Nara', portrait: portraitOf('nara') },
  grolm: { name: 'Grolm', portrait: portraitOf('grolm') },
  gloin: { name: 'Gloin', portrait: person('gloin') },
  mineira: { name: 'Mineira', portrait: person('mineira') },
  fiapo: { name: 'Fiapo', portrait: person('fiapo') },
  dorn: { name: 'Dorn' },
  mineiro: { name: 'Mineiro' },
  kobold: { name: 'Kobold' },
  voz: { name: 'Uma voz' },
  korga: { name: 'Korga', portrait: person('korga') },
  pip: { name: 'Pip', portrait: person('pip') },
  barqueiro: { name: 'O Barqueiro', portrait: person('barqueiro') },
  sapo: { name: 'Bartô, o sapo' },
  morga: { name: 'Morga' },
  fogo: { name: 'Fogo-fátuo' },
  arquivista: { name: 'O arquivista', portrait: person('arquivista') },
  ivo: { name: 'Ivo', portrait: person('ivo') },
  portico: { name: 'O pórtico' },
  escriba: { name: 'O Escriba' },
  aldren: { name: 'Aldren', portrait: person('aldren') },
  lio: { name: 'Lio', portrait: person('lio') },
};
