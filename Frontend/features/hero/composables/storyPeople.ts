/**
 * Quem o herói encontra na campanha e quem anda com ele, só na bancada do /hero-lab por enquanto
 * (Project/adr/020-phase-10-pixel-art-direction.md). As falas vêm do roteiro da Floresta e do arco da campanha
 * (Project/FASE-10-AVENTURA-*.md); as das outras regiões são amostras até o roteiro de cada uma.
 */
export interface StoryPerson {
  name: string;
  role: string;
  /** a cena da região em que a pessoa aparece */
  scene: string;
  line: string;
  /** vira para a trilha enquanto faz o gesto, em vez de gesticular para o herói */
  turns?: boolean;
  /** pendurado numa corda que some no alto da cena */
  hangs?: boolean;
}

export const STORY_PEOPLE = {
  agda: {
    name: 'Mestra Agda',
    role: 'Guardiã do Saguão',
    scene: 'pausa-px',
    line: 'Três anos guardada. Traga-os de volta, ou traga notícia.',
  },
  brasa: {
    name: 'Brasa',
    role: 'Guia na névoa',
    scene: 'estrada-px',
    line: '(Brasa acorda, se espreguiça e sai na sua frente.)',
    turns: true,
  },
  nara: {
    name: 'Nara',
    role: 'Batedora',
    scene: 'trilha-px',
    line: 'Ele esteve aqui. Perguntou se alguém ainda procurava por nós.',
    turns: true,
  },
  bram: {
    name: 'Bram',
    role: 'Guerreiro',
    scene: 'trilha-px',
    line: 'Ela riscava as árvores para eu achar o caminho. Eu nunca vim.',
  },
  gloin: {
    name: 'Gloin',
    role: 'Ferreiro das Minas',
    scene: 'minas-px',
    line: 'Aldren pediu uma armadura que não deixasse sentir nada. Eu forjei.',
  },
  korga: {
    name: 'Korga',
    role: 'Contratos do Pântano',
    scene: 'pantano-px',
    line: 'Ninguém fica para trás. Essa era a promessa, e fui eu que a quebrei.',
  },
  pip: {
    name: 'Pip',
    role: 'Contratos do Pântano',
    scene: 'pantano-px',
    line: 'Achei este bilhete no lodo. A letra parece a sua.',
  },
  arquivista: {
    name: 'O arquivista',
    role: 'Crônicas das Ruínas',
    scene: 'biblioteca-px',
    line: 'A crônica da missão termina numa página arrancada. Fui eu que a arranquei.',
  },
  ivo: {
    name: 'Ivo',
    role: 'Bardo',
    scene: 'pausa-px',
    line: 'Parei de cantar porque não sabia como a canção terminava.',
  },
  aldren: {
    name: 'Aldren',
    role: 'Antigo cavaleiro',
    scene: 'salao-px',
    line: 'Lio não morreu. Ficou preso na névoa, esperando, e é a névoa que o mantém.',
  },
  'tome-caido': {
    name: 'Tomé ferido',
    role: 'Batedor de Orvalho',
    scene: 'trilha-px',
    line: 'Duas ervas e eu ando. Tenho uma irmã esperando lá na vila.',
  },
  tome: {
    name: 'Tomé',
    role: 'Batedor de Orvalho',
    scene: 'trilha-px',
    line: 'Minha irmã toca o sino aos domingos. Tocava.',
  },
  irma: {
    name: 'A irmã de Tomé',
    role: 'Sino de Orvalho',
    scene: 'orvalho-px',
    line: 'O sino voltou. Vou tocar até as mãos doerem.',
  },
  barqueiro: {
    name: 'O Barqueiro',
    role: 'Travessia do Pântano',
    scene: 'pantano-px',
    line: 'Levo promessas para o outro lado. Uma delas é de Nara.',
  },
  lio: {
    name: 'Lio',
    role: 'Aprendiz da guilda',
    scene: 'estrada-px',
    line: 'Fui na frente marcar a trilha. Não ouvi ninguém chamar.',
  },
  'bram-ponte': {
    name: 'Bram na ponte',
    role: 'Guerreiro',
    scene: 'ponte-px',
    line: 'Nara foi na frente. Disse que voltava. Faz quanto tempo?',
  },
  armadilha: {
    name: 'Fiapo na armadilha',
    role: 'Goblin',
    scene: 'trilha-px',
    line: 'Moça do lenço vermelho foi com o homem de armadura. Grolm obedece ao homem.',
    hangs: true,
  },
  fiapo: {
    name: 'Fiapo',
    role: 'Goblin',
    scene: 'trilha-px',
    line: '(Ele aponta para o leste e some no mato.)',
    turns: true,
  },
  'grolm-rendido': {
    name: 'Grolm rendido',
    role: 'Líder goblin',
    scene: 'acampamento-px',
    line: 'Não durmo há dias. Desde que o homem de armadura veio.',
  },
  mineira: {
    name: 'A mineira',
    role: 'Minas',
    scene: 'minas-px',
    line: 'Nove dias. Dorn devolve toda tarde. Diz que falta um pouco.',
  },
  barto: {
    name: 'Bartô',
    role: 'Porteiro do Pântano',
    scene: 'pantano-px',
    line: 'Ninguém passa sem prometer.',
  },
  'nara-sentada': {
    name: 'Nara na lama',
    role: 'Batedora',
    scene: 'pantano-px',
    line: 'Ele pediu que eu esperasse. Prometi.',
  },
} as const satisfies Record<string, StoryPerson>;

export type StoryPersonId = keyof typeof STORY_PEOPLE;

export const FAMILIARS = {
  gato: 'Gato',
  foguinho: 'Foguinho',
  sapinho: 'Sapinho',
  livrinho: 'Livrinho',
};
export type FamiliarId = keyof typeof FAMILIARS;

export const HATS = {
  'chapeu-explorador': 'Chapéu de explorador',
  'chapeu-pena': 'Chapéu com pena',
};
export type HatId = keyof typeof HATS;
