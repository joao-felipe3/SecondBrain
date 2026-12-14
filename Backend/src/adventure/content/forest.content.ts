import type { Decision, DecisionId, Ending, EndingId, FocusScene } from '../adventure.types';

// Região 1, a Floresta do Sino Calado. O roteiro aprovado está em Project/FASE-10-AVENTURA-ROTEIRO-FLORESTA.md.

export const FOREST_TUNING = {
  /** focos que fecham a região */
  length: 8,
  /** Mestra Agda entrega com a carta, para a primeira escolha ser sempre possível */
  startingHerbs: 2,
  potionCost: 3,
  lampCost: 3,
  potionSanity: 20,
} as const;

export const FOREST_DECISIONS: Record<DecisionId, Decision> = {
  scout: {
    id: 'scout',
    options: [
      {
        id: 'help',
        label: 'Ajudar',
        herbs: -2,
        mark: 'atalho',
        text: 'O rapaz se apoia em você e volta a andar.',
      },
      {
        id: 'keep',
        label: 'Guardar as ervas',
        mark: 'pressa',
        text: 'Você segue em frente. Ele não chama de novo.',
      },
    ],
    skip: { text: 'Você avisa a vila e segue caminho.' },
  },
  trap: {
    id: 'trap',
    options: [
      {
        id: 'free',
        label: 'Soltar',
        mark: 'clemencia',
        check: { target: 8, onFail: { herbs: -1, text: 'Ele foge levando parte do seu saque.' } },
        text: 'O goblin encara você por um instante e some no mato.',
      },
      {
        id: 'leave',
        label: 'Deixar preso',
        herbs: 1,
        mark: 'frieza',
        text: 'Você recolhe o que estava no chão.',
      },
    ],
    skip: { text: 'A corda arrebenta sozinha.' },
  },
  voice: {
    id: 'voice',
    options: [
      {
        id: 'light',
        label: 'Procurar com luz',
        herbs: -3,
        mark: 'nara',
        text: 'A lamparina abre um túnel na névoa. Ela está lá.',
      },
      {
        id: 'dark',
        label: 'Procurar no escuro',
        mark: 'nara',
        markNeedsSuccess: true,
        check: { target: 11, onFail: { text: 'A voz some antes que vocês a alcancem.' } },
        text: 'Você a encontra pelo som.',
      },
      {
        id: 'bell',
        label: 'Ir direto ao sino',
        mark: 'sino',
        text: 'Vocês chegam antes de os tambores começarem.',
      },
    ],
    skip: { text: 'Bram procura sozinho.', check: { target: 11 }, mark: 'nara' },
  },
};

export const FOREST_SCENES: FocusScene[] = [
  {
    focus: 1,
    act: 'call',
    title: 'A porta do Saguão',
    variants: [
      {
        text: 'Agda empurra a carta pelo balcão. "Três anos guardada. Traga-os de volta, ou traga notícia."',
      },
    ],
  },
  {
    focus: 2,
    act: 'crisis',
    title: 'O batedor ferido',
    decision: 'scout',
    variants: [
      {
        text: 'Um rapaz da vila está caído junto à trilha, a perna presa sob um galho. "Duas ervas e eu ando."',
      },
    ],
  },
  {
    focus: 3,
    act: 'crisis',
    title: 'A trilha',
    variants: [
      { when: 'atalho', text: 'O rapaz manca ao seu lado e aponta uma vala seca. Ninguém vigia.' },
      {
        when: 'pressa',
        text: 'Os goblins conhecem a trilha melhor que você. A primeira flecha passa rente.',
        herbs: -1,
      },
      { text: 'A trilha segue quieta. Quieta demais.' },
    ],
  },
  {
    focus: 4,
    act: 'crisis',
    title: 'O goblin na armadilha',
    decision: 'trap',
    variants: [
      {
        text: 'Um goblin magro está pendurado pelo pé numa armadilha da própria tribo. Ele não pede nada. Só olha.',
      },
    ],
  },
  {
    focus: 5,
    act: 'crisis',
    title: 'Bram',
    variants: [
      {
        text: 'Um homem enorme segura meia ponte nos ombros. "Nara foi na frente. Disse que voltava."',
      },
    ],
  },
  {
    focus: 6,
    act: 'transformation',
    title: 'A luz ou o caminho',
    decision: 'voice',
    variants: [
      {
        text: 'Bram ouve a voz de Nara para o lado errado. O acampamento goblin, e o sino, ficam para o outro.',
      },
    ],
  },
  {
    focus: 7,
    act: 'transformation',
    title: 'Grolm, o líder goblin',
    boss: true,
    variants: [
      {
        when: 'clemencia',
        text: 'O goblin que você soltou abre o portão. "Ele não dorme há dias. Desde que o homem de armadura veio."',
      },
      { when: 'atalho', text: 'Você chega pela vala, e Grolm está de costas.' },
      { when: 'sino', text: 'O acampamento ainda está desarmado, e o saque de Grolm, à vista.' },
      { text: 'Os tambores já estão tocando quando você aparece.' },
    ],
  },
  {
    focus: 8,
    act: 'results',
    title: 'O sino',
    variants: [{ text: 'O sino toca, e a névoa recua até os pinheiros.' }],
  },
];

export const FOREST_ENDINGS: Record<EndingId, Ending> = {
  'two-chairs': {
    id: 'two-chairs',
    companions: ['nara', 'bram'],
    relic: 'O Mapa Inteiro',
    text: 'Nara junta as duas metades do mapa sobre um toco. "Ele esteve aqui. Perguntou se alguém ainda procurava por nós."',
  },
  'empty-chair': {
    id: 'empty-chair',
    companions: ['bram'],
    relic: 'A Meia Carta',
    text: 'Bram olha a névoa que sobrou até escurecer. Depois dobra a metade do mapa e a guarda no seu bolso, não no dele.',
  },
};
