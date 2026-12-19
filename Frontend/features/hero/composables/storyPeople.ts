/**
 * Quem o herói encontra na campanha e quem anda com ele, só na bancada do /hero-lab por enquanto
 * (Project/FASE-10-PIXELLAB-PLANO.md). As falas são exemplos: o roteiro de cada região ainda vai ser escrito.
 */
export interface StoryPerson {
  name: string;
  role: string;
  /** a cena da região em que a pessoa aparece */
  scene: string;
  line: string;
  /** vira para a trilha enquanto faz o gesto, em vez de gesticular para o herói */
  turns?: boolean;
}

export const STORY_PEOPLE = {
  agda: {
    name: 'Mestra Agda',
    role: 'Guardiã do Saguão',
    scene: 'pausa-px',
    line: 'A sopa está no fogo e o livro está aberto. Qual tarefa começa hoje?',
  },
  brasa: {
    name: 'Brasa',
    role: 'Guia na névoa',
    scene: 'estrada-px',
    line: '(Brasa ergue a lamparina, e a névoa recua um passo.)',
    turns: true,
  },
  nara: {
    name: 'Nara',
    role: 'Batedora',
    scene: 'trilha-px',
    line: 'Os goblins passaram por ali. Se formos agora, pegamos o acampamento dormindo.',
    turns: true,
  },
  bram: {
    name: 'Bram',
    role: 'Guerreiro',
    scene: 'trilha-px',
    line: 'Um golpe de cada vez. A pressa é o que eles querem.',
  },
  gloin: {
    name: 'Gloin',
    role: 'Ferreiro das Minas',
    scene: 'minas-px',
    line: 'Serviço bem-feito também tem hora de acabar. Largue essa lima.',
  },
  korga: {
    name: 'Korga',
    role: 'Contratos do Pântano',
    scene: 'pantano-px',
    line: 'Prometi ajuda a meio pântano. Hoje cumpro uma promessa só.',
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
    line: 'Você já fez mais do que lembra. Está tudo anotado aqui.',
  },
  ivo: {
    name: 'Ivo',
    role: 'Bardo',
    scene: 'pausa-px',
    line: 'Pausa também tem música. Sente, que esta é curta.',
  },
  aldren: {
    name: 'Aldren',
    role: 'Antigo cavaleiro',
    scene: 'salao-px',
    line: 'Contei cada hora de trabalho. As pausas, nunca.',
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
