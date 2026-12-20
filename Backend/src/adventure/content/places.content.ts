import type { Decision, DecisionId, DialogueLine, Place, Speaker } from '../adventure.types';

const tell = (text: string): DialogueLine => ({ who: 'narrador', text });
const say = (who: Speaker, text: string): DialogueLine => ({ who, text });

export const PLACES: Place[] = [
  {
    id: 'fenda',
    region: 'forest',
    key: 'mines',
    title: 'A fenda lacrada',
    locked: 'Uma placa de ferro fecha a fenda. Falta o Rebite, das Minas.',
    steps: [
      {
        lines: [
          tell('O Rebite encaixa no furo da placa, e o ferro cede sem barulho.'),
          tell('Lá dentro, numa raiz seca, há uma única semente que ainda está morna.'),
          say('bram', 'Alguém fechou isto para guardar, não para esconder.'),
        ],
        decision: 'place-fenda',
      },
      {
        lines: [tell('Na volta, a fenda está como você a deixou, e entra um fio de sol.')],
        also: [
          {
            when: 'semente-plantada',
            lines: [tell('Onde a semente foi plantada há um broto, pequeno e teimoso.')],
          },
          {
            when: 'semente-guardada',
            lines: [say('bram', 'Ela continua morna no seu bolso. Não esqueci dela.')],
          },
        ],
      },
    ],
  },
  {
    id: 'forja',
    region: 'mines',
    key: 'swamp',
    title: 'A forja submersa',
    locked: 'A escada acaba em água preta. Falta a Fita de Pip, do Pântano.',
    steps: [
      {
        lines: [
          tell('A Fita de Pip estica sozinha e aponta os degraus firmes debaixo da água.'),
          tell('No fim deles há uma forja pequena, fria, com um nome riscado na bigorna.'),
          say('gloin', 'Foi a primeira do meu mestre. Achei que tinha afundado.'),
        ],
        decision: 'place-forja',
      },
      {
        lines: [tell('A água baixou um palmo desde a última visita.')],
        also: [
          { when: 'forja-acesa', lines: [say('gloin', 'Escuta. Ainda estala.')] },
          { when: 'forja-em-paz', lines: [say('gloin', 'Deixar quieto também é cuidar.')] },
        ],
      },
    ],
  },
  {
    id: 'sino',
    region: 'swamp',
    key: 'ruins',
    title: 'O sino sem corda',
    locked: 'Há um sino coberto de nomes que ninguém sabe ler. Falta a Pena do Coro, das Ruínas.',
    steps: [
      {
        lines: [
          tell('Onde a Pena do Coro toca o bronze, as letras voltam a fazer sentido.'),
          tell('São nomes de quem atravessou o pântano e não mandou notícia.'),
          say('korga', 'Um é do meu irmão.'),
        ],
        decision: 'place-sino',
      },
      {
        lines: [tell('O sino está seco, e alguém deixou flores de junco ao pé dele.')],
        also: [
          { when: 'nomes-lidos', lines: [say('pip', 'Anotei todos, um por um.')] },
          { when: 'nomes-guardados', lines: [say('korga', 'Obrigado por não ler em voz alta.')] },
        ],
      },
    ],
  },
];

export const PLACE_DECISIONS: Partial<Record<DecisionId, Decision>> = {
  'place-fenda': {
    id: 'place-fenda',
    options: [
      {
        id: 'plant',
        label: 'Plantar aqui',
        mark: 'semente-plantada',
        text: 'Você cobre a semente com a terra da própria fenda.',
      },
      {
        id: 'keep',
        label: 'Levar consigo',
        mark: 'semente-guardada',
        bonds: { bram: 1 },
        text: 'Bram faz um saquinho de pano para ela.',
      },
    ],
    skip: { decider: 'bram', mark: 'semente-plantada', text: 'Bram planta a semente e não diz nada.' },
  },
  'place-forja': {
    id: 'place-forja',
    options: [
      {
        id: 'light',
        label: 'Acender a forja',
        mark: 'forja-acesa',
        bonds: { gloin: 1 },
        text: 'O fogo pega na terceira tentativa, e Gloin ri sozinho.',
      },
      {
        id: 'rest',
        label: 'Deixar em paz',
        mark: 'forja-em-paz',
        text: 'Gloin limpa o nome com o polegar e sobe primeiro.',
      },
    ],
    skip: { decider: 'gloin', mark: 'forja-em-paz', text: 'Gloin decide deixar a forja como está.' },
  },
  'place-sino': {
    id: 'place-sino',
    options: [
      {
        id: 'read',
        label: 'Ler os nomes',
        mark: 'nomes-lidos',
        bonds: { pip: 1 },
        text: 'A leitura é longa, e ninguém interrompe.',
      },
      {
        id: 'quiet',
        label: 'Ficar em silêncio',
        mark: 'nomes-guardados',
        bonds: { korga: 1 },
        text: 'Vocês ficam um tempo ao lado do sino.',
      },
    ],
    skip: {
      decider: 'korga',
      mark: 'nomes-guardados',
      text: 'Korga encosta a testa no bronze e se levanta.',
    },
  },
};
