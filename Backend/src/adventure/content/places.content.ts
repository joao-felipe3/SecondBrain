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
  {
    id: 'coro',
    region: 'ruins',
    key: 'salao',
    title: 'O coro de cadeiras',
    locked: 'Uma sala de cadeiras em arco, todas voltadas para o centro. Falta o fim do Salão Vazio.',
    steps: [
      {
        lines: [
          tell('Com o Salão terminado, o arco de cadeiras já não parece abandonado, e sim à espera.'),
          tell('No centro, no chão, há uma partitura em branco.'),
          say('ivo', 'Ninguém escreveu a última parte. Estava esperando.'),
        ],
        decision: 'place-coro',
      },
      {
        lines: [tell('O arco de cadeiras está igual, mas já não parece vazio.')],
        also: [
          {
            when: 'coro-cantado',
            lines: [say('ivo', 'Fica uma nota no ar mesmo depois que a gente sai.')],
          },
          {
            when: 'coro-calado',
            lines: [say('arquivista', 'Há coisas que o silêncio também registra.')],
          },
        ],
      },
    ],
  },
  {
    id: 'lareira',
    region: 'salao',
    key: 'swamp',
    title: 'A lareira sem fogo',
    locked: 'Uma lareira que nunca teve fogo. Falta a Fita de Pip, do Pântano.',
    steps: [
      {
        lines: [
          tell('A Fita de Pip se enrola num graveto da bolsa dele, e a lareira parece menos fria.'),
          say('pip', 'Eu trouxe isto desde o Pântano. Achei que um dia serviria.'),
        ],
        decision: 'place-lareira',
      },
      {
        lines: [tell('A lareira continua como a deixaram, e você sabe quem passou por ela.')],
        also: [
          { when: 'lareira-acesa', lines: [say('pip', 'Ainda tem brasa lá dentro. Eu olhei.')] },
          { when: 'lareira-apagada', lines: [say('pip', 'Guardei o graveto. Fica para outro dia.')] },
        ],
      },
    ],
  },
];

export const PLACE_DECISIONS: Partial<Record<DecisionId, Decision>> = {
  'place-coro': {
    id: 'place-coro',
    options: [
      {
        id: 'sing',
        label: 'Escrever e cantar a última parte',
        mark: 'coro-cantado',
        bonds: { ivo: 1 },
        text: 'Ivo canta a nota que faltava, e as cadeiras parecem se ajeitar.',
      },
      {
        id: 'hush',
        label: 'Deixar a partitura em branco',
        mark: 'coro-calado',
        bonds: { arquivista: 1 },
        text: 'O arquivista cobre a partitura com um pano.',
      },
    ],
    skip: {
      decider: 'ivo',
      mark: 'coro-cantado',
      text: 'Ivo canta baixinho, sozinho, e depois se senta.',
    },
  },
  'place-lareira': {
    id: 'place-lareira',
    options: [
      {
        id: 'light',
        label: 'Acender a lareira',
        mark: 'lareira-acesa',
        bonds: { pip: 1 },
        text: 'O graveto pega, e a lareira ganha uma luz pequena.',
      },
      {
        id: 'keep',
        label: 'Guardar o graveto',
        mark: 'lareira-apagada',
        bonds: { korga: 1 },
        text: 'Korga dobra os ombros sobre o fogo que não houve.',
      },
    ],
    skip: { decider: 'pip', mark: 'lareira-acesa', text: 'Pip acende a lareira e não diz nada.' },
  },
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
